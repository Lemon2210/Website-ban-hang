const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const Category = require('../models/Category');
const Order = require('../models/Order');
const { protect } = require('../middleware/authMiddleware');
const { subscribeStockAlert } = require('../controllers/stockAlertController');
const { buildSearchRegex } = require('../utils/search');

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

const resolveCategoryIds = async (value, regex = null) => {
  if (!value) return [];
  if (OBJECT_ID.test(String(value))) {
    return [new mongoose.Types.ObjectId(value)];
  }
  const query = regex ? { name: regex } : { name: value };
  const categories = await Category.find(query)
    .collation({ locale: 'vi', strength: 1 })
    .select('_id')
    .lean();
  return categories.map((category) => category._id);
};

const productCardStages = (match) => [
  { $match: match },
  { $lookup: { from: 'inventories', localField: '_id', foreignField: 'product', as: 'inventories' } },
  {
    $addFields: {
      defaultVariant: { $arrayElemAt: ['$inventories', 0] },
      totalStock: {
        $sum: {
          $map: {
            input: { $ifNull: ['$inventories', []] },
            as: 'inv',
            in: { $sum: { $ifNull: ['$$inv.stock.quantity', []] } },
          },
        },
      },
    },
  },
  { $addFields: { price: { $ifNull: ['$defaultVariant.price', '$price'] }, imageUrl: { $ifNull: ['$defaultVariant.imageUrl', '$image'] }, defaultInventoryId: '$defaultVariant._id' } },
  { $project: { inventories: 0, defaultVariant: 0 } },
];

/*
 * @route   GET /api/products
 * @desc    Danh sách sản phẩm: lọc, sắp xếp, phân trang bắt buộc, tìm kiếm không dấu
 * @access  Public
 * Luôn trả về { products, total, page, totalPages }.
 */
router.get('/', async (req, res) => {
  try {
    const {
      gender, category, subCategory, brand, q, sale,
      size, color, minPrice, maxPrice, sort,
    } = req.query;

    const match = {};
    if (gender) match.gender = { $in: [gender, 'Unisex'] };

    if (category) match.category = { $in: await resolveCategoryIds(category) };
    if (subCategory) match.subCategory = { $in: await resolveCategoryIds(subCategory) };
    if (brand) match.brand = { $in: await resolveCategoryIds(brand) };

    if (sale === 'true') match.discount = { $gt: 0 };

    if (q && q.trim()) {
      const regex = buildSearchRegex(q.trim());
      if (regex) {
        const or = [
          { name: regex },
          { description: regex },
          { 'variants.sku': regex },
        ];
        const matchedCategories = await Category.find({ name: regex })
          .collation({ locale: 'vi', strength: 1 })
          .select('_id')
          .lean();
        if (matchedCategories.length > 0) {
          const ids = matchedCategories.map((item) => item._id);
          or.push({ category: { $in: ids } }, { subCategory: { $in: ids } }, { brand: { $in: ids } });
        }
        match.$or = or;
      }
    }

    // Lọc theo thuộc tính/giá của biến thể: tìm trước ID sản phẩm khớp để không lookup toàn bộ trước khi phân trang.
    const inventoryMatch = {};
    if (size) inventoryMatch['attributes.size'] = { $in: String(size).split(',') };
    if (color) inventoryMatch['attributes.color'] = { $in: String(color).split(',') };
    const priceMatch = {};
    if (minPrice !== undefined && minPrice !== '' && !Number.isNaN(Number(minPrice))) {
      priceMatch.$gte = Number(minPrice);
    }
    if (maxPrice !== undefined && maxPrice !== '' && !Number.isNaN(Number(maxPrice))) {
      priceMatch.$lte = Number(maxPrice);
    }
    if (Object.keys(priceMatch).length > 0) inventoryMatch.price = priceMatch;

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(48, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const skip = (page - 1) * limit;

    if (Object.keys(inventoryMatch).length > 0) {
      const matchedIds = await Inventory.distinct('product', inventoryMatch);
      if (matchedIds.length === 0) {
        return res.status(200).json({ products: [], total: 0, page, totalPages: 1 });
      }
      match._id = { $in: matchedIds };
    }

    const sortOptions = {
      newest: { createdAt: -1 },
      'price-asc': { price: 1, _id: 1 },
      'price-desc': { price: -1, _id: 1 },
      'name-asc': { name: 1 },
      'discount-desc': { discount: -1, createdAt: -1 },
      popular: { rating: -1, numReviews: -1, createdAt: -1 },
    };
    const sortStage = sortOptions[sort] || sortOptions.newest;

    const dataStages = [
      { $sort: sortStage },
      { $skip: skip },
      { $limit: limit },
      {
        $lookup: {
          from: 'inventories',
          localField: '_id',
          foreignField: 'product',
          as: 'inventories',
        },
      },
      {
        $addFields: {
          defaultVariant: { $arrayElemAt: ['$inventories', 0] },
          totalStock: {
            $sum: {
              $map: {
                input: { $ifNull: ['$inventories', []] },
                as: 'inv',
                in: { $sum: { $ifNull: ['$$inv.stock.quantity', []] } },
              },
            },
          },
          availableSizes: {
            $setUnion: [
              {
                $map: {
                  input: { $ifNull: ['$inventories', []] },
                  as: 'inv',
                  in: '$$inv.attributes.size',
                },
              },
              [],
            ],
          },
          availableColors: {
            $setUnion: [
              {
                $map: {
                  input: { $ifNull: ['$inventories', []] },
                  as: 'inv',
                  in: '$$inv.attributes.color',
                },
              },
              [],
            ],
          },
        },
      },
      {
        $addFields: {
          price: { $ifNull: ['$defaultVariant.price', '$price'] },
          imageUrl: { $ifNull: ['$defaultVariant.imageUrl', '$image'] },
          defaultInventoryId: '$defaultVariant._id',
        },
      },
      { $project: { inventories: 0, defaultVariant: 0 } },
    ];

    const [result] = await Product.aggregate([
      { $match: match },
      {
        $facet: {
          data: dataStages,
          meta: [{ $count: 'total' }],
        },
      },
    ]).collation({ locale: 'vi', strength: 1 });
    const products = result?.data || [];
    const total = result?.meta?.[0]?.total || 0;

    return res.status(200).json({
      products,
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (error) {
    console.error('Lỗi khi lấy sản phẩm:', error.message);
    return res.status(500).json({ message: 'Lỗi máy chủ' });
  }
});

// Gợi ý từ khóa tìm kiếm (không dấu)
router.get('/suggestions', async (req, res) => {
  try {
    const regex = buildSearchRegex(String(req.query.q || '').trim());
    if (!regex) return res.status(200).json([]);

    const [products, categories] = await Promise.all([
      Product.find({ $or: [{ name: regex }, { 'variants.sku': regex }] })
        .select('name')
        .limit(10)
        .lean(),
      Category.find({ name: regex }).select('name').limit(5).lean(),
    ]);
    const labels = [...categories.map((item) => item.name), ...products.map((item) => item.name)]
      .filter(Boolean)
      .filter((label, index, array) => array.findIndex((v) => v.toLowerCase() === label.toLowerCase()) === index)
      .slice(0, 8);

    res.status(200).json(labels);
  } catch (error) {
    console.error('Lỗi gợi ý tìm kiếm:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
});

// Sản phẩm bán chạy (theo đơn đã xử lý/giao, giới hạn số lượng)
router.get('/bestsellers', async (req, res) => {
  try {
    const limit = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 8));
    const sold = await Order.aggregate([
      { $match: { status: { $in: ['Processing', 'Shipping', 'Delivered'] } } },
      { $unwind: '$orderItems' },
      { $group: { _id: '$orderItems.inventory', sold: { $sum: '$orderItems.quantity' } } },
      { $sort: { sold: -1 } },
      { $limit: 100 },
      { $lookup: { from: 'inventories', localField: '_id', foreignField: '_id', as: 'inv' } },
      { $unwind: '$inv' },
      { $group: { _id: '$inv.product', sold: { $sum: '$sold' } } },
      { $sort: { sold: -1 } },
      { $limit: limit },
    ]);

    const ids = sold.map((item) => item._id).filter(Boolean);
    if (ids.length === 0) return res.status(200).json([]);

    const cards = await Product.aggregate(productCardStages({ _id: { $in: ids } }));
    const byId = new Map(cards.map((item) => [String(item._id), item]));
    const ordered = ids.map((id) => byId.get(String(id))).filter(Boolean);

    res.status(200).json(ordered);
  } catch (error) {
    console.error('Lỗi lấy sản phẩm bán chạy:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
});

// Sản phẩm liên quan (cùng danh mục/thương hiệu, giới hạn)
router.get('/related/:id', async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã sản phẩm không hợp lệ.' });
    }
    const limit = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 8));
    const product = await Product.findById(req.params.id)
      .select('category subCategory brand')
      .lean();
    if (!product) return res.status(404).json({ message: 'Không tìm thấy sản phẩm' });

    const or = [];
    if (product.category) or.push({ category: product.category });
    if (product.subCategory) or.push({ subCategory: product.subCategory });
    if (product.brand) or.push({ brand: product.brand });
    const match = { _id: { $ne: product._id } };
    if (or.length > 0) match.$or = or;

    let cards = await Product.aggregate([
      ...productCardStages(match),
      { $sort: { createdAt: -1 } },
      { $limit: limit },
    ]);

    if (cards.length < limit) {
      const existingIds = [product._id, ...cards.map((item) => item._id)];
      const fallback = await Product.aggregate([
        ...productCardStages({ _id: { $nin: existingIds } }),
        { $sort: { createdAt: -1 } },
        { $limit: limit - cards.length },
      ]);
      cards = [...cards, ...fallback];
    }

    res.status(200).json(cards);
  } catch (error) {
    console.error('Lỗi lấy sản phẩm liên quan:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
});

// Đăng ký nhận thông báo khi biến thể hết hàng có hàng trở lại
router.post('/stock-alerts', protect, subscribeStockAlert);

/*
 * @route   GET /api/products/:id
 * @access  Public
 */
router.get('/style-catalog', async (req, res) => {
  try {
    const { productId } = req.query;
    if (productId !== undefined && (typeof productId !== 'string' || !OBJECT_ID.test(productId))) {
      return res.status(400).json({ message: 'Mã sản phẩm không hợp lệ.' });
    }
    const filter = { 'stock.quantity': { $gt: 0 } };
    if (productId) filter.product = productId;
    const variants = await Inventory.find(filter)
      .select('product price attributes imageUrl stock.quantity')
      .sort({ createdAt: -1, _id: -1 })
      .limit(100)
      .populate({
        path: 'product',
        select: 'name image discount category subCategory',
        populate: [{ path: 'category', select: 'name' }, { path: 'subCategory', select: 'name' }],
      })
      .lean();
    return res.json({ products: variants.filter((variant) => variant.product).map((variant) => ({
      ...variant,
      stock: variant.stock.map(({ quantity }) => ({ quantity })),
    })) });
  } catch (error) {
    console.error('Lỗi tải danh mục phối đồ:', error.message);
    return res.status(500).json({ message: 'Không thể tải danh mục phối đồ.' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã sản phẩm không hợp lệ.' });
    }
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Không tìm thấy sản phẩm' });
    }
    const variants = await Inventory.find({ product: req.params.id }).populate('stock.store');
    res.status(200).json({ product, variants });
  } catch (error) {
    console.error('Lỗi khi lấy chi tiết sản phẩm:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
});

module.exports = router;
