const mongoose = require('mongoose');
const Order = require('../models/Order');
const Inventory = require('../models/Inventory');
const Product = require('../models/Product');
const Store = require('../models/Store');
const User = require('../models/User');
const Review = require('../models/Review');
const ReturnRequest = require('../models/ReturnRequest');
const AuditLog = require('../models/AuditLog');
const { ORDER_STATUSES, restoreOrderStock } = require('../utils/order');
const { releaseCouponForOrder } = require('../utils/coupon');
const { recalculateProductRating } = require('../utils/reviews');
const { getTotalStock } = require('../utils/pricing');
const { notifyUser } = require('../utils/notifications');
const { notifyBackInStock } = require('../utils/stockAlerts');
const { sendOrderUpdateEmail } = require('../utils/orderMail');
const { buildSearchRegex, escapeRegex } = require('../utils/search');
const { streamCsv } = require('../utils/csv');
const { logAdmin } = require('../utils/audit');
const { writeLog } = require('../utils/inventory');
const upload = require('../middleware/uploadMiddleware');

const { deleteUploadedFiles } = upload;

const ORDER_STATUS_LABELS = {
  Pending: 'Chờ xử lý',
  Processing: 'Đang chuẩn bị',
  Shipping: 'Đang giao',
  Delivered: 'Đã giao',
  Cancelled: 'Đã hủy',
};

const PAYMENT_STATUS_LABELS = {
  Unpaid: 'Chưa thanh toán',
  Paid: 'Đã thanh toán',
  Refunded: 'Đã hoàn tiền',
  Failed: 'Thanh toán lỗi',
};

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;
const GENDERS = ['Men', 'Women', 'Unisex', 'Kids'];

const parsePagination = (query = {}, defaultLimit = 10, maxLimit = 100) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
};

const paginated = (items, total, page, limit) => ({
  items,
  total,
  page,
  limit,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});

const buildOrderFilter = async (query) => {
  const filter = {};
  if (ORDER_STATUSES.includes(query.status)) filter.status = query.status;
  if (['COD', 'MOMO'].includes(query.paymentMethod)) filter.paymentMethod = query.paymentMethod;
  if (['Unpaid', 'Paid', 'Refunded', 'Failed'].includes(query.paymentStatus)) {
    filter.paymentStatus = query.paymentStatus;
  }

  const from = query.from ? new Date(query.from) : null;
  const to = query.to ? new Date(query.to) : null;
  if (from && !Number.isNaN(from.getTime())) {
    filter.createdAt = { ...(filter.createdAt || {}), $gte: from };
  }
  if (to && !Number.isNaN(to.getTime())) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(query.to))) {
      to.setHours(23, 59, 59, 999);
    }
    filter.createdAt = { ...(filter.createdAt || {}), $lte: to };
  }

  const search = String(query.search || '').trim();
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    const matchedUsers = await User.find({ $or: [{ name: regex }, { email: regex }] })
      .select('_id')
      .limit(200);
    const conditions = [
      { 'shippingAddress.fullName': regex },
      { 'shippingAddress.phone': regex },
      { $expr: { $regexMatch: { input: { $toString: '$_id' }, regex: escapeRegex(search), options: 'i' } } },
    ];
    if (matchedUsers.length > 0) conditions.push({ user: { $in: matchedUsers.map((user) => user._id) } });
    if (OBJECT_ID.test(search)) conditions.push({ _id: search });
    filter.$or = conditions;
  }
  return filter;
};

const getAllOrders = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10, 100);
    const filter = await buildOrderFilter(req.query);
    const [orders, total] = await Promise.all([
      Order.find(filter)
        .populate('user', 'id name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Order.countDocuments(filter),
    ]);
    res.status(200).json({ orders, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) });
  } catch (error) {
    console.error('Lỗi khi Admin lấy đơn hàng:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const exportOrders = async (req, res) => {
  try {
    const filter = await buildOrderFilter(req.query);
    const orders = Order.find(filter)
      .select('shippingAddress user orderItems.name orderItems.quantity paymentMethod paymentStatus status itemsPrice shippingPrice discountAmount totalPrice createdAt')
      .populate('user', 'email')
      .sort({ createdAt: -1 })
      .limit(5000)
      .lean()
      .cursor();
    const rows = (async function* rowsGenerator() {
      for await (const order of orders) {
        yield [
          `#${String(order._id).slice(-6).toUpperCase()}`,
          new Date(order.createdAt).toLocaleString('vi-VN'),
          order.shippingAddress?.fullName || '',
          order.user?.email || '',
          order.shippingAddress?.phone || '',
          `${order.shippingAddress?.address || ''}, ${order.shippingAddress?.city || ''}`,
          (order.orderItems || []).map((item) => `${item.name} x${item.quantity}`).join('; '),
          order.paymentMethod,
          PAYMENT_STATUS_LABELS[order.paymentStatus] || order.paymentStatus,
          ORDER_STATUS_LABELS[order.status] || order.status,
          order.itemsPrice,
          order.shippingPrice,
          order.discountAmount,
          order.totalPrice,
        ];
      }
    })();
    await streamCsv(
      res,
      `don-hang-${Date.now()}.csv`,
      ['Mã đơn', 'Ngày đặt', 'Khách hàng', 'Email', 'Số điện thoại', 'Địa chỉ', 'Sản phẩm', 'Thanh toán', 'Trạng thái thanh toán', 'Trạng thái', 'Tạm tính', 'Phí ship', 'Giảm giá', 'Tổng tiền'],
      rows
    );
  } catch (error) {
    console.error('Lỗi khi Admin xuất đơn hàng:', error.message);
    if (res.headersSent) return res.end();
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const resolveReportRange = (query = {}) => {
  const selectedDate = new Date(query.date || Date.now());
  const validDate = Number.isNaN(selectedDate.getTime()) ? new Date() : selectedDate;
  const year = validDate.getFullYear();
  const month = validDate.getMonth();
  if (query.type === 'year') {
    return {
      type: 'year',
      year,
      month,
      startDate: new Date(year, 0, 1),
      endDate: new Date(year, 11, 31, 23, 59, 59, 999),
      period: `Năm ${year}`,
    };
  }
  return {
    type: 'month',
    year,
    month,
    startDate: new Date(year, month, 1),
    endDate: new Date(year, month + 1, 0, 23, 59, 59, 999),
    period: `Tháng ${month + 1}/${year}`,
  };
};

const exportRevenue = async (req, res) => {
  try {
    const range = resolveReportRange(req.query);
    const cursor = Order.aggregate([
      {
        $match: {
          createdAt: { $gte: range.startDate, $lte: range.endDate },
          status: { $ne: 'Cancelled' },
        },
      },
      { $sort: { createdAt: 1 } },
      { $limit: 10000 },
      { $unwind: '$orderItems' },
      {
        $lookup: {
          from: 'inventories',
          localField: 'orderItems.inventory',
          foreignField: '_id',
          as: 'inventory',
        },
      },
      {
        $project: {
          createdAt: 1,
          name: '$orderItems.name',
          quantity: '$orderItems.quantity',
          price: '$orderItems.price',
          sku: { $ifNull: [{ $arrayElemAt: ['$inventory.sku', 0] }, 'N/A'] },
        },
      },
    ]).cursor({ batchSize: 500 });

    let index = 1;
    let totalAmount = 0;
    const rows = (async function* rowsGenerator() {
      for await (const item of cursor) {
        const orderDate = new Date(item.createdAt).toLocaleDateString('vi-VN');
        const lineTotal = Number(item.price) * Number(item.quantity);
        totalAmount += lineTotal;
        yield [
          index++,
          orderDate,
          `#${String(item._id).slice(-6).toUpperCase()}`,
          item.sku || 'N/A',
          item.name,
          item.quantity,
          item.price,
          lineTotal,
        ];
      }
      yield ['', '', '', '', 'TỔNG CỘNG', '', '', totalAmount];
    })();

    await streamCsv(
      res,
      `doanh-thu-${range.year}-${range.type === 'year' ? 'nam' : String(range.month + 1).padStart(2, '0')}.csv`,
      ['STT', 'Ngày', 'Mã đơn', 'SKU', 'Sản phẩm', 'Số lượng', 'Đơn giá', 'Thành tiền'],
      rows
    );
  } catch (error) {
    console.error('Lỗi xuất báo cáo doanh thu:', error.message);
    if (res.headersSent) return res.end();
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const inventoryReportRows = async function* inventoryReportRows(threshold = null) {
  const inventories = Inventory.find({})
    .populate('product', 'name')
    .populate('stock.store', 'name')
    .select('sku price attributes stock product')
    .lean()
    .cursor();
  for await (const item of inventories) {
    if (!item.product) continue;
    const totalStock = getTotalStock(item);
    if (threshold !== null && totalStock > threshold) continue;
    const stores = item.stock || [];
    if (stores.length === 0) {
      yield [item.product.name, item.sku, item.attributes?.color || '', item.attributes?.size || '', '', 0, item.price];
    } else {
      for (const entry of stores) {
        yield [
          item.product.name,
          item.sku,
          item.attributes?.color || '',
          item.attributes?.size || '',
          entry.store?.name || 'Khác',
          Number(entry.quantity) || 0,
          item.price,
        ];
      }
    }
  }
};

const exportInventory = async (req, res) => {
  try {
    await streamCsv(
      res,
      `ton-kho-${Date.now()}.csv`,
      ['Sản phẩm', 'SKU', 'Màu', 'Size', 'Cửa hàng', 'Tồn kho', 'Giá'],
      inventoryReportRows()
    );
  } catch (error) {
    console.error('Lỗi xuất tồn kho:', error.message);
    if (res.headersSent) return res.end();
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const exportLowStock = async (req, res) => {
  try {
    const parsedThreshold = parseInt(req.query.threshold, 10);
    const threshold = Number.isInteger(parsedThreshold) ? Math.min(1000, Math.max(0, parsedThreshold)) : 5;
    await streamCsv(
      res,
      `ton-kho-thap-${Date.now()}.csv`,
      ['Sản phẩm', 'SKU', 'Màu', 'Size', 'Cửa hàng', 'Tồn kho', 'Giá'],
      inventoryReportRows(threshold)
    );
  } catch (error) {
    console.error('Lỗi xuất tồn kho thấp:', error.message);
    if (res.headersSent) return res.end();
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const getLowStock = async (req, res) => {
  try {
    const parsedThreshold = parseInt(req.query.threshold, 10);
    const threshold = Number.isInteger(parsedThreshold) ? Math.min(1000, Math.max(0, parsedThreshold)) : 5;
    const inventories = await Inventory.find({})
      .populate('product', 'name')
      .populate('stock.store', 'name')
      .select('sku price imageUrl attributes stock product');
    const lowStock = inventories
      .filter((item) => item.product)
      .map((item) => {
        const totalStock = getTotalStock(item);
        return {
          _id: item._id,
          sku: item.sku,
          price: item.price,
          imageUrl: item.imageUrl,
          attributes: item.attributes,
          product: item.product,
          totalStock,
          isOut: totalStock === 0,
        };
      })
      .filter((item) => item.totalStock <= threshold)
      .sort((a, b) => a.totalStock - b.totalStock || String(a.sku).localeCompare(String(b.sku)));
    res.status(200).json(lowStock);
  } catch (error) {
    console.error('Lỗi khi lấy cảnh báo tồn kho:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const getAllProductsAdmin = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 20, 100);
    const filter = { product: { $ne: null } };

    const search = String(req.query.search || '').trim();
    if (search) {
      const regex = buildSearchRegex(search);
      const matchedProducts = await Product.find({ name: regex }).select('_id').limit(1000).lean();
      const productIds = matchedProducts.map((item) => item._id);
      filter.$or = [{ sku: regex }, { product: { $in: productIds } }];
    }
    const storeId = String(req.query.store || '').trim();
    if (OBJECT_ID.test(storeId)) filter['stock.store'] = new mongoose.Types.ObjectId(storeId);

    // Lọc sản phẩm còn tồn tại trong cùng pipeline để total khớp danh sách trả về.
    const [result] = await Inventory.aggregate([
      { $match: filter },
      {
        $lookup: {
          from: 'products',
          localField: 'product',
          foreignField: '_id',
          as: 'existingProduct',
          pipeline: [{ $project: { _id: 1 } }],
        },
      },
      { $match: { 'existingProduct.0': { $exists: true } } },
      { $sort: { createdAt: -1 } },
      {
        $facet: {
          items: [{ $skip: skip }, { $limit: limit }],
          meta: [{ $count: 'total' }],
        },
      },
    ]);
    const total = result?.meta?.[0]?.total || 0;
    const products = await Inventory.populate(result?.items || [], [
      {
        path: 'product',
        populate: [
          { path: 'category', select: 'name' },
          { path: 'subCategory', select: 'name' },
          { path: 'brand', select: 'name' },
        ],
      },
      { path: 'stock.store' },
    ]);
    res.status(200).json({
      products,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (error) {
    console.error('Lỗi khi Admin lấy sản phẩm:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const loadStoreMap = async () => {
  const stores = await Store.find({}).select('_id name').lean();
  return new Map(stores.map((store) => [String(store._id), store]));
};

const validateProductMeta = (body = {}) => {
  const name = String(body.name || '').trim();
  const description = String(body.description || '').trim();
  const gender = String(body.gender || '').trim();
  const discount = body.discount === undefined || body.discount === '' ? 0 : Number(body.discount);
  const category = String(body.category || '').trim();
  const subCategory = String(body.subCategory || '').trim();
  const brand = String(body.brand || '').trim();

  if (!name) return { error: 'Vui lòng nhập tên sản phẩm.' };
  if (!description) return { error: 'Vui lòng nhập mô tả sản phẩm.' };
  if (!GENDERS.includes(gender)) return { error: 'Giới tính không hợp lệ.' };
  if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
    return { error: 'Giảm giá phải từ 0 đến 100%.' };
  }
  if (!OBJECT_ID.test(category)) return { error: 'Danh mục không hợp lệ.' };
  if (subCategory && !OBJECT_ID.test(subCategory)) return { error: 'Danh mục phụ không hợp lệ.' };
  if (brand && !OBJECT_ID.test(brand)) return { error: 'Thương hiệu không hợp lệ.' };

  return {
    data: {
      name,
      description,
      gender,
      discount: Math.round(discount),
      category,
      subCategory: subCategory || null,
      brand: brand || null,
    },
  };
};

const validateVariants = (parsedVariants, storeMap) => {
  if (!Array.isArray(parsedVariants) || parsedVariants.length === 0) {
    return { error: 'Cần ít nhất một biến thể sản phẩm.' };
  }
  if (parsedVariants.length > 200) return { error: 'Quá nhiều biến thể.' };

  const result = [];
  const seenSkus = new Set();
  for (const variant of parsedVariants) {
    const sku = String(variant?.sku || '').trim().toUpperCase();
    if (!sku || sku.length > 60) return { error: 'Mã SKU không hợp lệ.' };
    if (seenSkus.has(sku)) return { error: `Mã SKU bị trùng: ${sku}` };
    seenSkus.add(sku);

    const price = Number(variant.price);
    if (!Number.isFinite(price) || price < 0 || price > 1000000000) {
      return { error: `Giá của SKU ${sku} không hợp lệ.` };
    }
    const color = String(variant.color || '').trim().slice(0, 50);
    const size = String(variant.size || '').trim().slice(0, 20);
    if (!color || !size) return { error: `SKU ${sku} thiếu màu sắc hoặc kích cỡ.` };

    let stock;
    if (Array.isArray(variant.stock) && variant.stock.length > 0) {
      const merged = new Map();
      for (const entry of variant.stock) {
        const storeId = String(entry?.store?._id || entry?.store || '');
        if (!storeMap.has(storeId)) return { error: `Cửa hàng của SKU ${sku} không tồn tại.` };
        const quantity = Number(entry.quantity);
        if (!Number.isInteger(quantity) || quantity < 0) {
          return { error: `Tồn kho của SKU ${sku} không hợp lệ.` };
        }
        merged.set(storeId, (merged.get(storeId) || 0) + quantity);
      }
      stock = [...merged.entries()].map(([store, quantity]) => ({ store, quantity }));
    } else {
      const quantity = Number(variant.quantity);
      if (!Number.isInteger(quantity) || quantity < 0) {
        return { error: `Tồn kho của SKU ${sku} không hợp lệ.` };
      }
      const storeId = String(variant.store || [...storeMap.keys()][0] || '');
      if (!storeMap.has(storeId)) return { error: 'Chưa có cửa hàng hợp lệ để lưu tồn kho.' };
      stock = [{ store: storeId, quantity }];
    }

    result.push({
      existingId: variant._id || variant.inventoryId || null,
      sku,
      price: Math.round(price),
      color,
      size,
      stock,
      quantity: stock.reduce((sum, entry) => sum + entry.quantity, 0),
      imageUrl: typeof variant.imageUrl === 'string' ? variant.imageUrl : '',
    });
  }
  return { variants: result };
};

const parseVariantBody = (raw) => {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch (error) {
    return null;
  }
};

// Ảnh biến thể gửi dạng mảng 'images' + 'imageColors' JSON (hỗ trợ thêm field image_<màu> cũ).
const mapColorFiles = (body, files) => {
  const map = new Map();
  try {
    const colors = JSON.parse(String(body.imageColors || '[]'));
    if (Array.isArray(colors)) {
      colors.forEach((color, index) => {
        if (files[index]) map.set(String(color), files[index]);
      });
    }
  } catch (error) {
    // Bỏ qua JSON lỗi; controller sẽ báo thiếu ảnh nếu cần.
  }
  for (const file of files) {
    if (typeof file.fieldname === 'string' && file.fieldname.startsWith('image_')) {
      map.set(file.fieldname.slice(6), file);
    }
  }
  return map;
};

// Cập nhật tồn kho theo delta từng cửa hàng (không ghi đè stock) và gom log để ghi sau khi cả vòng lặp thành công.
const normalizeStoreId = (value) => {
  const raw = value?._id || value;
  if (!raw) return null;
  return mongoose.Types.ObjectId.isValid(String(raw))
    ? new mongoose.Types.ObjectId(String(raw))
    : raw;
};

const applyVariantStockDeltas = async (inventory, desiredStock, actor, pendingLogs) => {
  const existingByStore = new Map();
  for (const entry of inventory.stock || []) {
    const storeId = normalizeStoreId(entry.store);
    if (!storeId) continue;
    const key = String(storeId);
    const current = existingByStore.get(key);
    existingByStore.set(key, {
      store: current?.store || storeId,
      quantity: (current?.quantity || 0) + (Number(entry.quantity) || 0),
    });
  }
  const desiredByStore = new Map();
  for (const entry of desiredStock || []) {
    const storeId = normalizeStoreId(entry.store);
    if (!storeId) continue;
    const key = String(storeId);
    const current = desiredByStore.get(key);
    desiredByStore.set(key, {
      store: current?.store || existingByStore.get(key)?.store || storeId,
      quantity: (current?.quantity || 0) + (Number(entry.quantity) || 0),
    });
  }
  const storeKeys = new Set([...existingByStore.keys(), ...desiredByStore.keys()]);
  for (const key of storeKeys) {
    const current = existingByStore.get(key)?.quantity || 0;
    const desired = desiredByStore.get(key)?.quantity || 0;
    const delta = desired - current;
    if (delta === 0) continue;
    const storeId = existingByStore.get(key)?.store || desiredByStore.get(key)?.store;

    let result;
    if (existingByStore.has(key)) {
      const guard = delta < 0
        ? { stock: { $elemMatch: { store: storeId, quantity: { $gte: -delta } } } }
        : { 'stock.store': storeId };
      result = await Inventory.updateOne(
        { _id: inventory._id, ...guard },
        { $inc: { 'stock.$.quantity': delta } }
      );
    } else if (delta > 0) {
      result = await Inventory.updateOne(
        { _id: inventory._id, 'stock.store': { $ne: storeId } },
        { $push: { stock: { store: storeId, quantity: delta } } }
      );
    } else {
      result = { matchedCount: 0 };
    }
    if (!result.matchedCount) {
      throw new Error('Tồn kho vừa thay đổi, vui lòng thử lại.');
    }
    pendingLogs.push({
      inventory: { _id: inventory._id, product: inventory.product, sku: inventory.sku },
      store: storeId,
      delta,
      reason: 'admin_update',
      actor,
      note: 'Cập nhật tồn kho biến thể',
    });
  }
};

// --- TẠO SẢN PHẨM ---
const createProduct = async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];
  try {
    const { name, description, gender, category, subCategory, brand, variants, discount } = req.body;
    if (files.length === 0) {
      return res.status(400).json({ message: 'Vui lòng upload ít nhất một ảnh.' });
    }

    const meta = validateProductMeta({ name, description, gender, category, subCategory, brand, discount });
    if (meta.error) {
      await deleteUploadedFiles(files);
      return res.status(400).json({ message: meta.error });
    }

    const parsedVariants = parseVariantBody(variants);
    if (!parsedVariants) {
      await deleteUploadedFiles(files);
      return res.status(400).json({ message: 'Dữ liệu biến thể không hợp lệ.' });
    }

    const storeMap = await loadStoreMap();
    if (storeMap.size === 0) {
      await deleteUploadedFiles(files);
      return res.status(400).json({ message: 'Chưa có cửa hàng nào. Vui lòng tạo cửa hàng trước.' });
    }
    const validated = validateVariants(parsedVariants, storeMap);
    if (validated.error) {
      await deleteUploadedFiles(files);
      return res.status(400).json({ message: validated.error });
    }

    const colorFiles = mapColorFiles(req.body, files);
    const variantDocs = validated.variants.map((variant) => {
      const colorFile = colorFiles.get(String(variant.color));
      return {
        ...variant,
        finalImageUrl: colorFile ? colorFile.path : files[0].path,
      };
    });

    const newProduct = new Product({
      ...meta.data,
      user: req.user._id,
      image: files[0].path,
      price: variantDocs[0].price,
      variants: variantDocs.map((variant) => ({
        sku: variant.sku,
        price: variant.price,
        quantity: variant.quantity,
        attributes: { color: variant.color, size: variant.size },
        imageUrl: variant.finalImageUrl,
      })),
    });
    const savedProduct = await newProduct.save();

    const createdInventories = [];
    try {
      for (const variant of variantDocs) {
        const inventory = await Inventory.create({
          product: savedProduct._id,
          sku: variant.sku,
          price: variant.price,
          imageUrl: variant.finalImageUrl,
          attributes: { color: variant.color, size: variant.size },
          stock: variant.stock,
        });
        createdInventories.push(inventory);
      }
    } catch (error) {
      await Inventory.deleteMany({ _id: { $in: createdInventories.map((item) => item._id) } });
      await Product.deleteOne({ _id: savedProduct._id });
      if (error?.code === 11000) {
        await deleteUploadedFiles(files);
        return res.status(400).json({ message: 'Mã SKU đã tồn tại.' });
      }
      throw error;
    }

    const initialLogs = [];
    createdInventories.forEach((inventory) => {
      for (const entry of inventory.stock || []) {
        if (entry.quantity > 0) {
          initialLogs.push({
            inventory,
            store: entry.store,
            delta: entry.quantity,
            reason: 'admin_create',
            actor: req.user._id,
            note: 'Tạo biến thể sản phẩm',
          });
        }
      }
    });
    await Promise.all(initialLogs.map((log) => writeLog(log)));

    logAdmin(req, 'create_product', 'Product', savedProduct._id, `Tạo sản phẩm "${savedProduct.name}"`);
    res.status(201).json({ message: 'Tạo sản phẩm thành công!', product: savedProduct });
  } catch (error) {
    await deleteUploadedFiles(files);
    console.error('Lỗi tạo sản phẩm:', error);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const checkSku = async (req, res) => {
  try {
    const { sku } = req.body;
    if (!sku) return res.status(200).json({ exists: false });
    const exists = await Inventory.findOne({
      sku: { $regex: new RegExp(`^${escapeRegex(String(sku).trim())}`, 'i') },
    });
    res.status(200).json({ exists: Boolean(exists) });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server' });
  }
};

const deleteInventory = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã sản phẩm không hợp lệ.' });
    }
    const referenced = await Order.exists({ 'orderItems.inventory': req.params.id });
    if (referenced) {
      return res.status(400).json({ message: 'Không thể xóa biến thể đã có trong đơn hàng.' });
    }
    const deletedItem = await Inventory.findByIdAndDelete(req.params.id);
    if (!deletedItem) {
      return res.status(404).json({ message: 'Không tìm thấy sản phẩm để xóa.' });
    }
    await Promise.all((deletedItem.stock || []).filter((entry) => entry.quantity > 0).map((entry) => (
      writeLog({
        inventory: deletedItem,
        store: entry.store,
        delta: -entry.quantity,
        reason: 'admin_delete',
        actor: req.user._id,
        note: 'Xóa biến thể sản phẩm',
      })
    )));

    const remainingVariants = await Inventory.find({ product: deletedItem.product }).select('_id').lean();
    if (remainingVariants.length === 0) {
      await Product.findByIdAndDelete(deletedItem.product);
    }
    logAdmin(req, 'delete_inventory', 'Inventory', deletedItem._id, `Xóa biến thể ${deletedItem.sku}`);
    res.status(200).json({ message: 'Đã xóa sản phẩm thành công.' });
  } catch (error) {
    console.error('Lỗi xóa biến thể:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// --- CẬP NHẬT SẢN PHẨM (giữ nguyên _id Inventory để không gãy đơn cũ) ---
const updateProduct = async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      await deleteUploadedFiles(files);
      return res.status(400).json({ message: 'Mã sản phẩm không hợp lệ.' });
    }
    const product = await Product.findById(req.params.id);
    if (!product) {
      await deleteUploadedFiles(files);
      return res.status(404).json({ message: 'Không tìm thấy sản phẩm.' });
    }

    const meta = validateProductMeta(req.body);
    if (meta.error) {
      await deleteUploadedFiles(files);
      return res.status(400).json({ message: meta.error });
    }

    const parsedVariants = parseVariantBody(req.body.variants);
    if (!parsedVariants) {
      await deleteUploadedFiles(files);
      return res.status(400).json({ message: 'Dữ liệu biến thể không hợp lệ.' });
    }

    const storeMap = await loadStoreMap();
    if (storeMap.size === 0) {
      await deleteUploadedFiles(files);
      return res.status(400).json({ message: 'Chưa có cửa hàng nào. Vui lòng tạo cửa hàng trước.' });
    }
    const validated = validateVariants(parsedVariants, storeMap);
    if (validated.error) {
      await deleteUploadedFiles(files);
      return res.status(400).json({ message: validated.error });
    }

    const existingInventories = await Inventory.find({ product: product._id });
    const byId = new Map(existingInventories.map((item) => [String(item._id), item]));
    const bySku = new Map(existingInventories.map((item) => [String(item.sku).toUpperCase(), item]));

    // Xác định trước biến thể nào sẽ bị xóa để chặn nếu đã có trong đơn hàng.
    const plannedUsedIds = new Set();
    for (const variant of validated.variants) {
      let inventory = null;
      if (variant.existingId && OBJECT_ID.test(String(variant.existingId)) && byId.has(String(variant.existingId))) {
        inventory = byId.get(String(variant.existingId));
      } else if (bySku.has(variant.sku)) {
        inventory = bySku.get(variant.sku);
      }
      if (inventory && plannedUsedIds.has(String(inventory._id))) inventory = null;
      if (inventory) plannedUsedIds.add(String(inventory._id));
    }
    const removedIds = existingInventories
      .filter((item) => !plannedUsedIds.has(String(item._id)))
      .map((item) => item._id);
    if (removedIds.length > 0) {
      const referenced = await Order.exists({ 'orderItems.inventory': { $in: removedIds } });
      if (referenced) {
        await deleteUploadedFiles(files);
        return res.status(400).json({ message: 'Không thể xóa biến thể đã có trong đơn hàng.' });
      }
    }

    const colorFiles = mapColorFiles(req.body, files);
    const snapshots = existingInventories.map((item) => item.toObject());
    const createdIds = [];
    const pendingLogs = [];
    const usedIds = new Set();
    const variantSnapshots = [];
    for (const inventory of existingInventories) {
      if (!removedIds.some((id) => String(id) === String(inventory._id))) continue;
      for (const entry of inventory.stock || []) {
        if (entry.quantity > 0) {
          pendingLogs.push({
            inventory,
            store: entry.store,
            delta: -entry.quantity,
            reason: 'admin_delete',
            actor: req.user._id,
            note: 'Xóa biến thể sản phẩm',
          });
        }
      }
    }

    try {
      for (const variant of validated.variants) {
        let inventory = null;
        if (variant.existingId && OBJECT_ID.test(String(variant.existingId)) && byId.has(String(variant.existingId))) {
          inventory = byId.get(String(variant.existingId));
        } else if (bySku.has(variant.sku)) {
          inventory = bySku.get(variant.sku);
        }
        if (inventory && usedIds.has(String(inventory._id))) inventory = null;

        const colorFile = colorFiles.get(String(variant.color));
        const imageUrl = colorFile
          ? colorFile.path
          : inventory?.imageUrl || variant.imageUrl || product.image || '';

        if (inventory) {
          await Inventory.updateOne(
            { _id: inventory._id },
            {
              $set: {
                sku: variant.sku,
                price: variant.price,
                imageUrl,
                attributes: { color: variant.color, size: variant.size },
              },
            }
          );
          await applyVariantStockDeltas(inventory, variant.stock, req.user._id, pendingLogs);
          usedIds.add(String(inventory._id));
        } else {
          try {
            inventory = await Inventory.create({
              product: product._id,
              sku: variant.sku,
              price: variant.price,
              imageUrl,
              attributes: { color: variant.color, size: variant.size },
              stock: variant.stock,
            });
          } catch (error) {
            if (error?.code === 11000) throw error;
            throw error;
          }
          createdIds.push(inventory._id);
          usedIds.add(String(inventory._id));
          for (const entry of inventory.stock || []) {
            if (entry.quantity > 0) {
              pendingLogs.push({
                inventory,
                store: entry.store,
                delta: entry.quantity,
                reason: 'admin_update',
                actor: req.user._id,
                note: 'Tạo biến thể sản phẩm',
              });
            }
          }
        }
        variantSnapshots.push({ ...variant, imageUrl });
      }

      if (removedIds.length > 0) {
        await Inventory.deleteMany({ _id: { $in: removedIds } });
      }

      product.name = meta.data.name;
      product.description = meta.data.description;
      product.gender = meta.data.gender;
      product.discount = meta.data.discount;
      product.category = meta.data.category;
      product.subCategory = meta.data.subCategory;
      product.brand = meta.data.brand;
      if (!product.user) product.user = req.user._id;
      if (files[0]) product.image = files[0].path;
      product.price = variantSnapshots[0].price;
      product.variants = variantSnapshots.map((variant) => ({
        sku: variant.sku,
        price: variant.price,
        quantity: variant.quantity,
        attributes: { color: variant.color, size: variant.size },
        imageUrl: variant.imageUrl,
      }));
      await product.save();
    } catch (error) {
      await Promise.all(snapshots.map((snapshot) => (
        Inventory.replaceOne({ _id: snapshot._id }, snapshot, { upsert: true })
      )));
      if (createdIds.length > 0) {
        await Inventory.deleteMany({ _id: { $in: createdIds } });
      }
      if (error?.code === 11000) {
        await deleteUploadedFiles(files);
        return res.status(400).json({ message: 'Mã SKU đã tồn tại.' });
      }
      throw error;
    }

    await Promise.all(pendingLogs.map((log) => writeLog(log)));
    logAdmin(req, 'update_product', 'Product', product._id, `Cập nhật sản phẩm "${product.name}"`);
    notifyBackInStock(product._id).catch(() => {});

    res.status(200).json({ message: 'Cập nhật sản phẩm thành công!', product });
  } catch (error) {
    await deleteUploadedFiles(files);
    console.error('Lỗi khi cập nhật sản phẩm:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// --- QUẢN LÝ CỬA HÀNG ---
const validateStoreBody = (body = {}) => {
  const name = String(body.name || '').trim().slice(0, 120);
  const address = String(body.address || '').trim().slice(0, 255);
  const phone = String(body.phone || '').trim().slice(0, 30);
  if (!name) return { error: 'Vui lòng nhập tên cửa hàng.' };
  if (!address) return { error: 'Vui lòng nhập địa chỉ cửa hàng.' };
  if (phone && !/^[0-9+\s.-]{8,15}$/.test(phone)) return { error: 'Số điện thoại không hợp lệ.' };
  return { data: { name, address, phone } };
};

const getStores = async (req, res) => {
  try {
    const stores = await Store.find({}).sort({ createdAt: 1 }).lean();
    res.status(200).json(stores);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const createStore = async (req, res) => {
  try {
    const { data, error } = validateStoreBody(req.body);
    if (error) return res.status(400).json({ message: error });
    const store = await Store.create(data);
    logAdmin(req, 'create_store', 'Store', store._id, `Tạo cửa hàng "${store.name}"`);
    res.status(201).json(store);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const updateStore = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã cửa hàng không hợp lệ.' });
    }
    const { data, error } = validateStoreBody(req.body);
    if (error) return res.status(400).json({ message: error });
    const store = await Store.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true });
    if (!store) return res.status(404).json({ message: 'Không tìm thấy cửa hàng.' });
    logAdmin(req, 'update_store', 'Store', store._id, `Cập nhật cửa hàng "${store.name}"`);
    res.status(200).json(store);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const deleteStore = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã cửa hàng không hợp lệ.' });
    }
    const used = await Inventory.findOne({ 'stock.store': req.params.id }).select('_id').lean();
    if (used) {
      return res.status(400).json({ message: 'Không thể xóa cửa hàng đang còn dữ liệu tồn kho.' });
    }
    const store = await Store.findByIdAndDelete(req.params.id);
    if (!store) return res.status(404).json({ message: 'Không tìm thấy cửa hàng.' });
    logAdmin(req, 'delete_store', 'Store', store._id, `Xóa cửa hàng "${store.name}"`);
    res.status(200).json({ message: 'Đã xóa cửa hàng.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// --- QUẢN LÝ NGƯỜI DÙNG ---
const getAllUsers = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10, 100);
    const filter = { deletedAt: null };
    const search = String(req.query.search || '').trim();
    if (search) {
      const regex = buildSearchRegex(search) || new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: regex }, { email: regex }];
    }
    if (['user', 'admin'].includes(req.query.role)) filter.role = req.query.role;
    if (req.query.locked === 'true') filter.isLocked = true;
    if (req.query.locked === 'false') filter.isLocked = false;

    const [users, total] = await Promise.all([
      User.find(filter).select('-password').sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);
    res.status(200).json({
      users,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const updateUserRole = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã người dùng không hợp lệ.' });
    }
    const { role } = req.body;
    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Vai trò không hợp lệ.' });
    }
    const user = await User.findById(req.params.id);
    if (!user || user.deletedAt) return res.status(404).json({ message: 'Người dùng không tồn tại' });

    if (String(user._id) === String(req.user._id) && role !== 'admin') {
      return res.status(400).json({ message: 'Không thể tự hạ quyền quản trị của chính mình.' });
    }
    if (user.role === 'admin' && role !== 'admin') {
      const adminCount = await User.countDocuments({ role: 'admin', deletedAt: null });
      if (adminCount <= 1) {
        return res.status(400).json({ message: 'Không thể hạ quyền quản trị viên cuối cùng.' });
      }
    }

    user.role = role;
    const updatedUser = await user.save();
    logAdmin(req, 'update_user_role', 'User', updatedUser._id, `${updatedUser.email} -> ${updatedUser.role}`);

    const safeUser = updatedUser.toObject();
    delete safeUser.password;
    res.status(200).json({
      message: `Đã cập nhật quyền thành công cho ${updatedUser.name}`,
      user: safeUser,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const getOrderByIdAdmin = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã đơn hàng không hợp lệ.' });
    }
    const order = await Order.findById(req.params.id).populate('user', 'name email');
    if (!order) return res.status(404).json({ message: 'Đơn hàng không tồn tại' });
    res.status(200).json(order);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã đơn hàng không hợp lệ.' });
    }
    const { status } = req.body;
    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Trạng thái đơn hàng không hợp lệ.' });
    }
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Đơn hàng không tồn tại' });

    if (status === order.status) return res.status(200).json(order);
    if (order.status === 'Cancelled' || order.status === 'Delivered') {
      return res.status(400).json({ message: 'Không thể thay đổi trạng thái đơn hàng đã kết thúc.' });
    }

    const setFields = { status };
    if (status === 'Delivered' && order.paymentMethod !== 'MOMO') {
      setFields.paymentStatus = 'Paid';
    }
    const previousStatus = order.status;
    const changedAt = new Date();
    const updatedOrder = await Order.findOneAndUpdate(
      { _id: order._id, status: previousStatus },
      { $set: setFields, $push: { statusHistory: { status, changedAt } } },
      { new: true }
    );
    if (!updatedOrder) {
      return res.status(409).json({ message: 'Đơn hàng vừa được cập nhật, vui lòng tải lại.' });
    }

    if (status === 'Cancelled') {
      try {
        await restoreOrderStock(updatedOrder, { reason: 'cancel', actor: req.user._id });
        await releaseCouponForOrder(updatedOrder);
      } catch (error) {
        console.error('Không thể hoàn kho khi hủy đơn:', error.message);
        await Order.updateOne(
          { _id: updatedOrder._id, status: 'Cancelled' },
          {
            $set: { status: previousStatus },
            $pull: { statusHistory: { status: 'Cancelled', changedAt } },
          }
        ).catch(() => {});
        return res.status(500).json({ message: 'Không thể hoàn kho/hủy đơn hàng, vui lòng thử lại.' });
      }
    }

    notifyUser(updatedOrder.user, {
      title: 'Cập nhật đơn hàng',
      message: `Đơn hàng #${String(updatedOrder._id).slice(-6).toUpperCase()} đã chuyển sang trạng thái: ${ORDER_STATUS_LABELS[status] || status}.`,
      type: 'order',
      link: '/my-orders',
    });
    logAdmin(req, 'update_order_status', 'Order', updatedOrder._id, `${order.status} -> ${status}`);
    sendOrderUpdateEmail(updatedOrder, status);
    res.status(200).json(updatedOrder);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const cancelOrderAdmin = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã đơn hàng không hợp lệ.' });
    }
    const existing = await Order.findById(req.params.id).select('status');
    if (!existing) return res.status(404).json({ message: 'Đơn hàng không tồn tại' });
    if (existing.status === 'Cancelled') {
      return res.status(400).json({ message: 'Đơn hàng đã bị hủy trước đó.' });
    }
    if (existing.status === 'Delivered') {
      return res.status(400).json({ message: 'Không thể hủy đơn hàng đã giao.' });
    }

    const changedAt = new Date();
    const order = await Order.findOneAndUpdate(
      { _id: req.params.id, status: existing.status },
      {
        $set: { status: 'Cancelled' },
        $push: { statusHistory: { status: 'Cancelled', changedAt } },
      },
      { new: true }
    );
    if (!order) {
      return res.status(409).json({ message: 'Đơn hàng vừa được cập nhật, vui lòng tải lại.' });
    }

    try {
      await restoreOrderStock(order, { reason: 'cancel', actor: req.user._id });
      await releaseCouponForOrder(order);
    } catch (error) {
      console.error('Không thể hoàn kho khi hủy đơn:', error.message);
      await Order.updateOne(
        { _id: order._id, status: 'Cancelled' },
        {
          $set: { status: existing.status },
          $pull: { statusHistory: { status: 'Cancelled', changedAt } },
        }
      ).catch(() => {});
      return res.status(500).json({ message: 'Không thể hoàn kho/hủy đơn hàng, vui lòng thử lại.' });
    }

    notifyUser(order.user, {
      title: 'Đơn hàng đã bị hủy',
      message: `Đơn hàng #${String(order._id).slice(-6).toUpperCase()} đã bị cửa hàng hủy.`,
      type: 'order',
      link: '/my-orders',
    });
    logAdmin(req, 'cancel_order', 'Order', order._id, `Hủy đơn #${String(order._id).slice(-6).toUpperCase()}`);
    sendOrderUpdateEmail(order, 'Cancelled');
    res.status(200).json({ message: 'Đã hủy đơn hàng thành công.', order });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const toggleUserLock = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã người dùng không hợp lệ.' });
    }
    const user = await User.findById(req.params.id);
    if (!user || user.deletedAt) return res.status(404).json({ message: 'User không tồn tại' });
    if (user.role === 'admin') return res.status(400).json({ message: 'Không thể khóa tài khoản Admin' });

    user.isLocked = !user.isLocked;
    await user.save();
    logAdmin(req, user.isLocked ? 'lock_user' : 'unlock_user', 'User', user._id, user.email);
    res.status(200).json({ message: user.isLocked ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản', isLocked: user.isLocked });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server' });
  }
};

const getUserHistory = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã người dùng không hợp lệ.' });
    }
    const orders = await Order.find({ user: req.params.id }).sort({ createdAt: -1 });
    res.status(200).json(orders);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server' });
  }
};

const getAllReviews = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 10, 100);
    const filter = {};

    const search = String(req.query.search || '').trim();
    if (search) {
      const regex = buildSearchRegex(search) || new RegExp(escapeRegex(search), 'i');
      const [users, products] = await Promise.all([
        User.find({ name: regex }).select('_id').limit(200).lean(),
        Product.find({ name: regex }).select('_id').limit(200).lean(),
      ]);
      filter.$or = [
        { comment: regex },
        { name: regex },
        { user: { $in: users.map((item) => item._id) } },
        { product: { $in: products.map((item) => item._id) } },
      ];
    }
    const rating = Number(req.query.rating);
    if (Number.isInteger(rating) && rating >= 1 && rating <= 5) filter.rating = rating;
    if (req.query.hidden === 'true') filter.isHidden = true;
    if (req.query.hidden === 'false') filter.isHidden = { $ne: true };

    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .populate('user', 'name email')
        .populate('product', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Review.countDocuments(filter),
    ]);
    res.status(200).json({
      reviews,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const deleteReview = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã đánh giá không hợp lệ.' });
    }
    const review = await Review.findByIdAndDelete(req.params.id);
    if (review) {
      await recalculateProductRating(review.product);
      logAdmin(req, 'delete_review', 'Review', review._id, `Xóa đánh giá sản phẩm ${review.product}`);
    }
    res.status(200).json({ message: 'Đã xóa đánh giá' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const updateReviewVisibility = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã đánh giá không hợp lệ.' });
    }
    const review = await Review.findById(req.params.id);
    if (!review) return res.status(404).json({ message: 'Không tìm thấy đánh giá.' });
    review.isHidden = !review.isHidden;
    await review.save();
    await recalculateProductRating(review.product);
    logAdmin(
      req,
      review.isHidden ? 'hide_review' : 'show_review',
      'Review',
      review._id,
      `${review.isHidden ? 'Ẩn' : 'Hiện'} đánh giá sản phẩm ${review.product}`
    );
    res.status(200).json({ message: review.isHidden ? 'Đã ẩn đánh giá.' : 'Đã hiện lại đánh giá.', review });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const getAuditLogs = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, 20, 100);
    const [logs, total] = await Promise.all([
      AuditLog.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments({}),
    ]);
    res.status(200).json({
      logs,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const getDashboardStats = async (req, res) => {
  try {
    const range = resolveReportRange(req.query);
    const { startDate, endDate, year, month, type } = range;
    const rangeMatch = { createdAt: { $gte: startDate, $lte: endDate } };
    const validMatch = { ...rangeMatch, status: { $ne: 'Cancelled' } };
    const bucketExpr = type === 'year' ? { $month: '$createdAt' } : { $dayOfMonth: '$createdAt' };

    const [revenueAgg, chartAgg, allOrdersCount, cancelledOrders, returnRequestsCount, itemSales, ratingStats] =
      await Promise.all([
        Order.aggregate([
          { $match: validMatch },
          { $group: { _id: null, totalRevenue: { $sum: '$totalPrice' }, totalOrders: { $sum: 1 } } },
        ]),
        Order.aggregate([
          { $match: validMatch },
          { $group: { _id: bucketExpr, revenue: { $sum: '$totalPrice' } } },
        ]),
        Order.countDocuments(rangeMatch),
        Order.countDocuments({ ...rangeMatch, status: 'Cancelled' }),
        ReturnRequest.countDocuments(rangeMatch),
        Order.aggregate([
          { $match: validMatch },
          { $unwind: '$orderItems' },
          { $group: { _id: '$orderItems.name', sold: { $sum: '$orderItems.quantity' } } },
          { $sort: { sold: -1, _id: 1 } },
        ]),
        Review.aggregate([
          { $match: { isHidden: { $ne: true } } },
          { $group: { _id: '$product', average: { $avg: '$rating' }, count: { $sum: 1 } } },
          {
            $lookup: {
              from: 'products',
              localField: '_id',
              foreignField: '_id',
              as: 'product',
            },
          },
          { $unwind: '$product' },
          {
            $project: {
              name: '$product.name',
              rating: { $round: ['$average', 1] },
              count: 1,
            },
          },
          { $sort: { rating: -1, count: -1 } },
        ]),
      ]);

    const totalRevenue = revenueAgg[0]?.totalRevenue || 0;
    const totalOrders = revenueAgg[0]?.totalOrders || 0;

    const buckets = type === 'year' ? 12 : new Date(year, month + 1, 0).getDate();
    const chartValues = Array(buckets).fill(0);
    chartAgg.forEach((entry) => {
      const index = type === 'year' ? entry._id - 1 : entry._id - 1;
      if (index >= 0 && index < buckets) chartValues[index] = entry.revenue;
    });
    const revenueChartData = chartValues.map((revenue, index) => ({
      name: type === 'year' ? `Tháng ${index + 1}` : `${index + 1}`,
      revenue,
    }));

    const sortedProducts = itemSales.map((entry) => ({ name: entry._id, sold: entry.sold }));
    const ratedProducts = ratingStats.map((entry) => ({
      name: entry.name,
      rating: Number(entry.rating || 0).toFixed(1),
      count: entry.count,
    }));

    res.status(200).json({
      period: range.period,
      totalRevenue,
      totalOrders,
      cancelledOrders,
      returnRequestsCount,
      cancellationRate: allOrdersCount > 0 ? Math.round((cancelledOrders / allOrdersCount) * 1000) / 10 : 0,
      returnRate: allOrdersCount > 0 ? Math.round((returnRequestsCount / allOrdersCount) * 1000) / 10 : 0,
      revenueChartData,
      bestSellers: sortedProducts.slice(0, 5),
      slowSellers: sortedProducts.slice(-5).reverse(),
      topRated: ratedProducts.slice(0, 5),
      lowRated: ratedProducts.slice(-5).reverse(),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
};

const updateBulkDiscounts = async (req, res) => {
  try {
    const { updates } = req.body;
    if (!Array.isArray(updates) || updates.length === 0 || updates.length > 500) {
      return res.status(400).json({ message: 'Không có dữ liệu cập nhật hợp lệ.' });
    }

    const normalized = [];
    for (const item of updates) {
      if (!OBJECT_ID.test(String(item?.id || ''))) {
        return res.status(400).json({ message: 'Mã sản phẩm không hợp lệ.' });
      }
      const discount = Number(item.discount);
      if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
        return res.status(400).json({ message: 'Giảm giá phải từ 0 đến 100%.' });
      }
      normalized.push({ id: item.id, discount: Math.round(discount) });
    }

    const bulkOps = normalized.map((item) => ({
      updateOne: {
        filter: { _id: item.id },
        update: { $set: { discount: item.discount } },
      },
    }));
    await Product.bulkWrite(bulkOps);
    logAdmin(req, 'bulk_discount', 'Product', '', `Cập nhật giảm giá cho ${normalized.length} sản phẩm`);
    res.status(200).json({ message: `Đã cập nhật khuyến mãi cho ${normalized.length} sản phẩm!` });
  } catch (error) {
    console.error('Bulk Update Error:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

module.exports = {
  getAllOrders,
  exportOrders,
  exportRevenue,
  exportInventory,
  exportLowStock,
  getLowStock,
  getAllProductsAdmin,
  createProduct,
  checkSku,
  deleteInventory,
  updateProduct,
  getStores,
  createStore,
  updateStore,
  deleteStore,
  getAllUsers,
  updateUserRole,
  getOrderByIdAdmin,
  updateOrderStatus,
  cancelOrderAdmin,
  toggleUserLock,
  getUserHistory,
  getAllReviews,
  deleteReview,
  updateReviewVisibility,
  getAuditLogs,
  getDashboardStats,
  updateBulkDiscounts,
};
