const test = require('node:test');
const assert = require('node:assert/strict');

const { getDiscountedPrice, getTotalStock } = require('../utils/pricing');
const {
  getShippingFeeFor,
  getFeeByRegion,
  clearSettingsCache,
  DEFAULT_SETTINGS,
  sanitizeRates,
} = require('../utils/settings');
const {
  getCouponError,
  getCouponDiscount,
  getCouponDiscountFor,
  getEligibleSubtotal,
  validateCouponInput,
} = require('../utils/coupon');
const { isCampaignActive } = require('../utils/campaigns');
const { normalizeText, buildSearchRegex } = require('../utils/search');
const { planStockDeduction } = require('../utils/inventory');
const { escapeCsvCell, toCsv } = require('../utils/csv');
const { buildCartClaimFilter } = require('../utils/order');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const Order = require('../models/Order');
const ProductImportPreview = require('../models/ProductImportPreview');
const Category = require('../models/Category');
const Store = require('../models/Store');
const Setting = require('../models/Setting');
const ReturnRequest = require('../models/ReturnRequest');
const { getProductImportPreviews } = require('../controllers/productImportPreviewController');
const { createCategory, updateCategory, deleteCategory } = require('../controllers/categoryController');
const { handleAssistantChat } = require('../controllers/chatbotAssistantController');
const {
  detectIntent,
  parseBodyMetrics,
  calculateSize,
  extractFilters,
  extractCouponCode,
  extractOrderCode,
  extractLocation,
  extractOrderValue,
} = require('../utils/chatbotAssistant');

const makeRes = () => ({
  statusCode: 200,
  body: null,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});

test('kho chờ duyệt ẩn sản phẩm đã nhập dựa trên URL nguồn', async (t) => {
  const imported = { name: 'Tên từ nguồn', sourceUrl: 'https://www.coolmate.me/product/ao-thun-1' };
  const pending = { name: imported.name, sourceUrl: 'https://www.coolmate.me/product/ao-thun-2' };
  t.mock.method(ProductImportPreview, 'find', () => ({ sort: () => ({ lean: async () => [imported, pending] }) }));
  t.mock.method(Product, 'distinct', async () => [`${imported.sourceUrl}?color=black&size=M`]);
  const json = t.mock.fn();

  await getProductImportPreviews({}, { json });

  assert.deepEqual(json.mock.calls[0].arguments, [{ previews: [pending] }]);
});

test('createCategory kiểm tra tên, danh mục cha và giới hạn 3 cấp', async (t) => {
  const rootId = '507f1f77bcf86cd799439011';
  const subId = '507f1f77bcf86cd799439012';
  const brandId = '507f1f77bcf86cd799439013';
  let parentDoc = null;
  t.mock.method(Category, 'findById', () => ({ populate: () => ({ lean: async () => parentDoc }) }));
  const create = t.mock.method(Category, 'create', async (data) => ({ _id: 'created', ...data }));

  let res = makeRes();
  await createCategory({ body: { name: '   ' } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(create.mock.callCount(), 0);

  res = makeRes();
  await createCategory({ body: { name: 'Danh mục', parent: 'khong-hop-le' } }, res);
  assert.equal(res.statusCode, 400);

  res = makeRes();
  await createCategory({ body: { name: 'Thương hiệu', parent: subId } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /không tồn tại/);

  parentDoc = { _id: brandId, parent: { _id: subId, parent: rootId } };
  res = makeRes();
  await createCategory({ body: { name: 'Cấp 4', parent: brandId } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /tối đa 3 cấp/);
  assert.equal(create.mock.callCount(), 0);

  parentDoc = { _id: subId, parent: { _id: rootId, parent: null } };
  res = makeRes();
  await createCategory({ body: { name: '  Coolmate  ', parent: subId } }, res);
  assert.equal(res.statusCode, 201);
  assert.deepEqual(create.mock.calls[0].arguments[0], { name: 'Coolmate', parent: subId });
});

test('updateCategory đổi tên đã trim và trả 404 khi không tìm thấy', async (t) => {
  const id = '507f1f77bcf86cd799439011';
  let updated = { _id: id, name: 'Áo mới', parent: null };
  const update = t.mock.method(Category, 'findByIdAndUpdate', () => ({ select: () => ({ lean: async () => updated }) }));

  let res = makeRes();
  await updateCategory({ params: { id: 'sai' }, body: { name: 'X' } }, res);
  assert.equal(res.statusCode, 400);

  res = makeRes();
  await updateCategory({ params: { id }, body: { name: '   ' } }, res);
  assert.equal(res.statusCode, 400);

  res = makeRes();
  await updateCategory({ params: { id }, body: { name: '  Áo mới  ' } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(update.mock.calls[0].arguments, [id, { name: 'Áo mới' }, { new: true }]);
  assert.deepEqual(res.body, updated);

  updated = null;
  res = makeRes();
  await updateCategory({ params: { id }, body: { name: 'Áo khác' } }, res);
  assert.equal(res.statusCode, 404);
});

test('deleteCategory chặn xóa khi sản phẩm đang dùng và xóa cả cây khi chưa dùng', async (t) => {
  const rootId = '507f1f77bcf86cd799439011';
  const subId = '507f1f77bcf86cd799439012';
  const brandId = '507f1f77bcf86cd799439013';
  t.mock.method(Category, 'exists', async () => ({ _id: rootId }));
  t.mock.method(Category, 'find', (filter) => {
    const list = filter.parent === rootId ? [{ _id: subId }] : filter.parent?.$in ? [{ _id: brandId }] : [];
    return { select: () => ({ lean: async () => list }) };
  });
  let inUse = 2;
  const count = t.mock.method(Product, 'countDocuments', async () => inUse);
  const deleteMany = t.mock.method(Category, 'deleteMany', async () => ({ deletedCount: 3 }));

  let res = makeRes();
  await deleteCategory({ params: { id: rootId } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /2 sản phẩm/);
  assert.deepEqual(count.mock.calls[0].arguments[0], {
    $or: [
      { category: { $in: [rootId, subId, brandId] } },
      { subCategory: { $in: [rootId, subId, brandId] } },
      { brand: { $in: [rootId, subId, brandId] } },
    ],
  });
  assert.equal(deleteMany.mock.callCount(), 0);

  inUse = 0;
  res = makeRes();
  await deleteCategory({ params: { id: rootId } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.deletedIds, [rootId, subId, brandId]);
  assert.deepEqual(deleteMany.mock.calls[0].arguments, [{ _id: { $in: [rootId, subId, brandId] } }]);
});

test('getDiscountedPrice làm tròn và kẹp phần trăm giảm giá', () => {
  assert.equal(getDiscountedPrice(100000, 20), 80000);
  assert.equal(getDiscountedPrice(99999, 15), 84999);
  assert.equal(getDiscountedPrice(50000, 150), 0);
  assert.equal(getDiscountedPrice(50000, -10), 50000);
  assert.equal(getDiscountedPrice('abc', 10), 0);
});

test('getTotalStock cộng tồn kho nhiều cửa hàng', () => {
  assert.equal(getTotalStock({ stock: [{ quantity: 2 }, { quantity: 3 }] }), 5);
  assert.equal(getTotalStock({ stock: [{ quantity: '4' }, {}] }), 4);
  assert.equal(getTotalStock(null), 0);
});

test('buildCartClaimFilter khóa chính xác snapshot giỏ theo vị trí và số lượng', () => {
  const userId = 'user-1';
  const cart = [
    { _id: 'line-1', inventory: { _id: 'inventory-1' }, quantity: 2 },
    { _id: 'line-2', inventory: { _id: 'inventory-2' }, quantity: 1 },
  ];
  assert.deepEqual(buildCartClaimFilter(userId, cart), {
    _id: userId,
    cart: { $size: 2 },
    'cart.0._id': 'line-1',
    'cart.0.inventory': 'inventory-1',
    'cart.0.quantity': 2,
    'cart.1._id': 'line-2',
    'cart.1.inventory': 'inventory-2',
    'cart.1.quantity': 1,
  });
  assert.deepEqual(buildCartClaimFilter(userId, []), { _id: userId, cart: { $size: 0 } });
});

test('getShippingFeeFor áp dụng ngưỡng miễn phí ship', () => {
  assert.equal(getShippingFeeFor(100000, DEFAULT_SETTINGS), 30000);
  assert.equal(getShippingFeeFor(100000, { shippingFee: 25000, freeShippingThreshold: 0 }), 25000);
  assert.equal(getShippingFeeFor(199999, { shippingFee: 25000, freeShippingThreshold: 200000 }), 25000);
  assert.equal(getShippingFeeFor(200000, { shippingFee: 25000, freeShippingThreshold: 200000 }), 0);
  assert.equal(getShippingFeeFor(500000, { shippingFee: 0, freeShippingThreshold: 0 }), 0);
});

test('getCouponError kiểm tra tồn tại, khóa, hết hạn và giá trị tối thiểu', () => {
  const future = new Date(Date.now() + 86400000);
  const past = new Date(Date.now() - 86400000);
  assert.equal(getCouponError(null, 100000), 'Mã giảm giá không tồn tại.');
  assert.match(getCouponError({ isActive: false, expirationDate: future, minOrderValue: 0 }, 100000), /tạm khóa/);
  assert.match(getCouponError({ isActive: true, expirationDate: past, minOrderValue: 0 }, 100000), /hết hạn/);
  assert.match(getCouponError({ isActive: true, expirationDate: future, minOrderValue: 200000 }, 100000), /200\.000/);
  assert.equal(getCouponError({ isActive: true, expirationDate: future, minOrderValue: 100000 }, 100000), null);
});

test('getCouponDiscount tính đúng mã phần trăm và số tiền cố định', () => {
  assert.equal(getCouponDiscount({ type: 'percent', value: 15 }, 200000), 30000);
  assert.equal(getCouponDiscount({ type: 'fixed', value: 50000 }, 200000), 50000);
  assert.equal(getCouponDiscount({ type: 'fixed', value: 500000 }, 200000), 200000);
});

test('coupon có phạm vi chỉ giảm trên subtotal đủ điều kiện', () => {
  const coupon = {
    type: 'percent',
    value: 10,
    applicableProducts: ['111111111111111111111111'],
    applicableCategories: [],
  };
  const items = [
    { productId: '111111111111111111111111', price: 100000, quantity: 1 },
    { productId: '222222222222222222222222', price: 200000, quantity: 1 },
  ];
  assert.equal(getEligibleSubtotal(coupon, items), 100000);
  assert.equal(getCouponDiscountFor(coupon, 300000, items), 10000);
});

test('isCampaignActive xét đúng biên thời gian và cờ bật tắt', () => {
  const campaign = {
    isActive: true,
    startAt: new Date('2026-12-01T00:00:00Z'),
    endAt: new Date('2026-12-31T23:59:59Z'),
  };
  assert.equal(isCampaignActive(campaign, '2026-11-30T23:59:59Z'), false);
  assert.equal(isCampaignActive(campaign, '2026-12-01T00:00:00Z'), true);
  assert.equal(isCampaignActive(campaign, '2026-12-20T12:00:00Z'), true);
  assert.equal(isCampaignActive(campaign, '2026-12-31T23:59:59Z'), true);
  assert.equal(isCampaignActive(campaign, '2027-01-01T00:00:00Z'), false);
  assert.equal(isCampaignActive({ ...campaign, isActive: false }, '2026-12-20T12:00:00Z'), false);
  assert.equal(isCampaignActive(null), false);
});

test('normalizeText và buildSearchRegex hỗ trợ tìm kiếm không dấu', () => {
  assert.equal(normalizeText('  Áo Polo Đỏ  '), 'ao polo do');
  assert.equal(normalizeText('ĐẦM HOA'), 'dam hoa');
  assert.ok(buildSearchRegex('ao polo').test('Áo Polo Nam'));
  assert.ok(buildSearchRegex('dam').test('Đầm Hoa'));
  assert.equal(buildSearchRegex('   '), null);
});

test('phí ship theo khu vực và miễn phí ship', () => {
  const settings = {
    shippingFee: 30000,
    freeShippingThreshold: 500000,
    shippingRates: [{ region: 'Hà Nội', fee: 20000 }, { region: 'TP. Hồ Chí Minh', fee: 25000 }],
  };
  assert.equal(getFeeByRegion(settings, 'ha noi'), 20000);
  assert.equal(getFeeByRegion(settings, 'Đà Nẵng'), 30000);
  assert.equal(getShippingFeeFor(100000, settings, 'Hồ Chí Minh'), 25000);
  assert.equal(getShippingFeeFor(500000, settings, 'Hà Nội'), 0);
  assert.deepEqual(sanitizeRates([{ region: ' Huế ', fee: '15000.4' }, { region: '', fee: 1 }, { region: 'X', fee: -1 }]), [
    { region: 'Huế', fee: 15000 },
  ]);
});

test('coupon kiểm tra giới hạn lượt dùng, mỗi khách và phạm vi sản phẩm', () => {
  const future = new Date(Date.now() + 86400000);
  const base = { isActive: true, expirationDate: future, minOrderValue: 0, type: 'percent', value: 10 };
  assert.match(getCouponError({ ...base, usageLimit: 2, usedCount: 2 }, 100000), /hết lượt/);
  assert.equal(getCouponError({ ...base, usageLimit: 2, usedCount: 1 }, 100000), null);

  const perUser = { ...base, perUserLimit: 1, usedBy: [{ user: 'u1', count: 1 }] };
  assert.match(getCouponError(perUser, 100000, { userId: 'u1' }), /đủ số lần/);
  assert.equal(getCouponError(perUser, 100000, { userId: 'u2' }), null);

  const scoped = { ...base, applicableCategories: ['cat1'] };
  const items = [
    { productId: 'p1', categoryId: 'cat2', price: 100000, quantity: 1 },
    { productId: 'p2', categoryId: 'cat1', price: 50000, quantity: 2 },
  ];
  assert.equal(getEligibleSubtotal(scoped, items), 100000);
  assert.equal(getCouponError(scoped, 200000, { items }), null);
  assert.match(
    getCouponError(scoped, 200000, { items: [{ productId: 'p1', categoryId: 'cat2', price: 100000, quantity: 1 }] }),
    /không áp dụng/
  );
});

test('validateCouponInput kiểm tra dữ liệu đầu vào mã giảm giá', () => {
  assert.ok(validateCouponInput({ code: 'a', type: 'percent', value: 10, expirationDate: '2030-01-01' }).error);
  assert.ok(validateCouponInput({ code: 'SALE10', type: 'percent', value: 150, expirationDate: '2030-01-01' }).error);
  assert.ok(validateCouponInput({ code: 'SALE10', type: 'fixed', value: 0, expirationDate: '2030-01-01' }).error);
  assert.ok(validateCouponInput({ code: 'SALE10', type: 'fixed', value: 1000, expirationDate: 'not-a-date' }).error);
  assert.ok(validateCouponInput({ code: 'SALE10', type: 'fixed', value: 1000, expirationDate: '2030-01-01', usageLimit: 0 }).error);
  assert.ok(validateCouponInput({ code: 'SALE10', type: 'fixed', value: 1000, expirationDate: '2030-01-01', perUserLimit: -1 }).error);

  const ok = validateCouponInput({
    code: ' sale10 ',
    type: 'percent',
    value: 15.4,
    minOrderValue: 100000,
    expirationDate: '2030-01-01',
    usageLimit: 100,
    perUserLimit: 2,
    applicableProducts: ['507f1f77bcf86cd799439011', 'bad-id'],
  });
  assert.equal(ok.error, undefined);
  assert.equal(ok.data.code, 'SALE10');
  assert.equal(ok.data.value, 15);
  assert.equal(ok.data.usageLimit, 100);
  assert.equal(ok.data.perUserLimit, 2);
  assert.deepEqual(ok.data.applicableProducts, ['507f1f77bcf86cd799439011']);
});

test('planStockDeduction chia tồn kho theo cửa hàng và báo thiếu hàng', () => {
  const stock = [
    { store: { _id: 's1' }, quantity: 2 },
    { store: 's2', quantity: 3 },
  ];
  assert.deepEqual(planStockDeduction(stock, 4), [
    { store: 's1', quantity: 2 },
    { store: 's2', quantity: 2 },
  ]);
  assert.equal(planStockDeduction(stock, 6), null);
  assert.equal(planStockDeduction(stock, 0), null);
});

test('CSV escape dấu nháy và chặn formula injection', () => {
  assert.equal(escapeCsvCell('Xin "chào"'), '"Xin ""chào"""');
  assert.equal(escapeCsvCell('=1+1'), '"\'=1+1"');
  assert.equal(escapeCsvCell(null), '');
  const csv = toCsv(['A', 'B'], [['1', '2,3']]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"2,3"'));
});

test('chatbotAssistant nhận diện ý định, bộ lọc và số đo cơ thể', () => {
  assert.equal(detectIntent('Xin chào shop'), 'greeting');
  assert.equal(detectIntent('Cảm ơn shop nhé'), 'thanks');
  assert.equal(detectIntent('Tính size giúp mình với'), 'consult_size');
  assert.equal(detectIntent('Tôi cao 1m70 nặng 60kg'), 'consult_size');
  assert.equal(detectIntent('Áo polo còn hàng không'), 'check_stock');
  assert.equal(detectIntent('Còn size M màu đen không'), 'check_stock');
  assert.equal(detectIntent('Mã giảm giá SALE50 còn không'), 'check_coupon');
  assert.equal(detectIntent('Kiểm tra đơn hàng #ABC123'), 'check_order_status');
  assert.equal(detectIntent('Phí ship bao nhiêu'), 'policy_shipping');
  assert.equal(detectIntent('Có hỗ trợ đổi trả không'), 'policy_return');
  assert.equal(detectIntent('Thanh toán COD được không'), 'payment');
  assert.equal(detectIntent('Có gì khuyến mãi không'), 'check_promotion');
  assert.equal(detectIntent('Tìm áo polo nữ dưới 300k màu trắng size M'), 'recommend_product');
  assert.equal(detectIntent('Hôm nay trời đẹp nhỉ'), 'fallback');

  assert.deepEqual(parseBodyMetrics('cao 1m70 nặng 60kg'), { height: 170, weight: 60 });
  assert.deepEqual(parseBodyMetrics('1m7 55kg'), { height: 170, weight: 55 });
  assert.deepEqual(parseBodyMetrics('170cm, 60kg'), { height: 170, weight: 60 });
  assert.deepEqual(parseBodyMetrics('cao 170 nặng 60'), { height: 170, weight: 60 });
  assert.deepEqual(parseBodyMetrics('tìm áo size 39'), { height: null, weight: null });
  assert.equal(calculateSize(168, 60), 'M');

  assert.equal(extractCouponCode('Mã giảm giá SALE50 còn không'), 'SALE50');
  assert.equal(extractCouponCode('Mã giảm giá'), '');
  assert.equal(extractOrderCode('Kiểm tra đơn hàng #ABC123'), 'ABC123');
  assert.deepEqual(extractFilters('Tìm áo polo nữ dưới 300k màu trắng size M'), {
    minPrice: null,
    maxPrice: 300000,
    gender: 'Women',
    color: 'White',
    size: 'M',
    keyword: 'polo',
  });
});

test('trợ lý nội bộ trả lời tồn kho theo biến thể được chọn', async (t) => {
  const product = { _id: 'p1', name: 'Áo Polo Coolmate', price: 200000, discount: 10, image: 'a.jpg' };
  t.mock.method(Product, 'find', () => ({
    limit: () => ({
      select: () => ({
        lean: async () => [product],
      }),
    }),
  }));
  t.mock.method(Inventory, 'find', () => ({
    select: () => ({
      lean: async () => [
        { product: 'p1', sku: 'AT-1-BLACK-M', price: 200000, attributes: { color: 'Black', size: 'M' }, stock: [{ quantity: 5 }] },
        { product: 'p1', sku: 'AT-1-WHITE-M', price: 200000, attributes: { color: 'White', size: 'M' }, stock: [{ quantity: 2 }] },
      ],
    }),
  }));

  const res = makeRes();
  await handleAssistantChat({ body: { message: 'Áo Polo Coolmate còn size M màu đen không', sessionId: 's1' } }, res);

  assert.equal(res.statusCode, 200);
  assert.match(res.body.reply, /màu đen, size M/);
  assert.match(res.body.reply, /còn \*\*5\*\* cái/);
  assert.equal(res.body.source, 'internal');
});

test('trợ lý nội bộ gợi ý sản phẩm theo giới tính, giá, màu và size', async (t) => {
  const products = [
    { _id: 'p1', name: 'Áo Polo Nữ Trắng', price: 250000, discount: 20, image: 'p1.jpg' },
    { _id: 'p2', name: 'Áo Polo Nữ Đắt', price: 500000, discount: 0, image: 'p2.jpg' },
  ];
  let capturedQuery = null;
  t.mock.method(Product, 'find', (query) => {
    capturedQuery = query;
    return {
      sort: () => ({
        limit: () => ({
          select: () => ({
            lean: async () => products,
          }),
        }),
      }),
    };
  });
  t.mock.method(Inventory, 'find', () => ({
    select: () => ({
      lean: async () => [
        { product: 'p1', attributes: { color: 'White', size: 'M' }, price: 250000, stock: [{ quantity: 3 }] },
        { product: 'p2', attributes: { color: 'White', size: 'M' }, price: 500000, stock: [{ quantity: 3 }] },
      ],
    }),
  }));

  const res = makeRes();
  await handleAssistantChat({ body: { message: 'Tìm áo polo nữ màu trắng size M dưới 300k' } }, res);

  assert.deepEqual(capturedQuery.gender, { $in: ['Women', 'Unisex'] });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.products.length, 1);
  assert.equal(res.body.products[0]._id, 'p1');
  assert.equal(res.body.products[0].stock, 3);
  assert.match(res.body.reply, /áo polo/);
});

test('trợ lý nội bộ yêu cầu đăng nhập và chỉ tra đơn của người dùng hiện tại', async (t) => {
  let res = makeRes();
  await handleAssistantChat({ body: { message: 'Kiểm tra đơn hàng #ABC123' } }, res);
  assert.equal(res.statusCode, 200);
  assert.match(res.body.reply, /đăng nhập/);

  const order = {
    _id: '507f1f77bcf86cd799439011',
    status: 'Shipping',
    paymentStatus: 'Paid',
    totalPrice: 450000,
    orderItems: [{ quantity: 2 }],
  };
  let capturedQuery = null;
  t.mock.method(Order, 'findOne', (query) => {
    capturedQuery = query;
    return {
      sort: () => ({
        lean: async () => order,
      }),
    };
  });

  res = makeRes();
  await handleAssistantChat({ user: { _id: 'u1' }, body: { message: 'Kiểm tra đơn hàng #ABC123' } }, res);
  assert.equal(capturedQuery.user, 'u1');
  assert.equal(capturedQuery.$expr.$regexMatch.regex, 'ABC123');
  assert.match(res.body.reply, /#439011/);
  assert.match(res.body.reply, /Đang giao/);
  assert.match(res.body.reply, /Đã thanh toán/);
  assert.match(res.body.reply, /450\.000đ/);
});

test('chatbotAssistant nhận diện thêm ý định mới, địa điểm và giá trị đơn', () => {
  assert.equal(detectIntent('Có sản phẩm nào mới không?'), 'new_arrivals');
  assert.equal(detectIntent('Shop có sản phẩm gì mới không'), 'new_arrivals');
  assert.equal(detectIntent('Áo polo mới nhất'), 'new_arrivals');
  assert.equal(detectIntent('Áo nam mới'), 'new_arrivals');
  assert.equal(detectIntent('Sản phẩm bán chạy'), 'best_sellers');
  assert.equal(detectIntent('Shop bán những gì'), 'list_categories');
  assert.equal(detectIntent('Shop có địa chỉ ở đâu'), 'store_info');
  assert.equal(detectIntent('Ship về Hà Nội bao nhiêu'), 'policy_shipping');
  assert.equal(detectIntent('Đơn 500k ship về Cần Thơ bao nhiêu'), 'policy_shipping');
  assert.equal(detectIntent('Áo polo giá bao nhiêu'), 'product_detail');
  assert.equal(detectIntent('Áo polo có size nào'), 'product_detail');
  assert.equal(detectIntent('Hủy đơn hàng #ABC123'), 'cancel_order');
  assert.equal(detectIntent('Tạm biệt shop'), 'goodbye');
  assert.equal(detectIntent('Giao hàng mất mấy ngày'), 'policy_shipping');
  assert.equal(detectIntent('Áo polo giá dưới 300k'), 'recommend_product');
  assert.equal(detectIntent('Shop ơi'), 'greeting');
  assert.equal(detectIntent('Ship COD không'), 'payment');
  assert.equal(detectIntent('Đồ nam đẹp'), 'recommend_product');
  assert.equal(detectIntent('Không có gì đâu'), 'fallback');

  assert.equal(extractLocation('Ship về Hà Nội bao nhiêu'), 'Hà Nội');
  assert.equal(extractLocation('Giao đến TP.HCM mấy ngày'), 'Hồ Chí Minh');
  assert.equal(extractLocation('Ship cho khách ở Cần Thơ'), 'Cần Thơ');
  assert.equal(extractLocation('Địa chỉ khách ở điểm A thì tiền ship bao nhiêu'), 'điểm A');
  assert.equal(extractOrderValue('Đơn 500k ship về Hà Nội'), 500000);
  assert.equal(extractOrderValue('Kiểm tra đơn hàng #ABC123'), null);
  assert.equal(extractOrderCode('Giá 200000'), '');
  assert.equal(extractOrderCode('Kiểm tra đơn hàng #ABC123'), 'ABC123');
  assert.equal(extractOrderCode('Kiểm tra đơn hàng 123456'), '123456');
  assert.equal(extractOrderCode('Mã đơn ABC123'), 'ABC123');
});

test('trợ lý nội bộ báo phí ship theo khu vực, khu vực chưa cấu hình và đơn đủ freeship', async (t) => {
  t.mock.method(Setting, 'findOne', () => ({
    lean: async () => ({
      shippingFee: 30000,
      freeShippingThreshold: 200000,
      shippingRates: [
        { region: 'Hà Nội', fee: 20000 },
        { region: 'TP. Hồ Chí Minh', fee: 25000 },
      ],
    }),
  }));

  clearSettingsCache();
  let res = makeRes();
  await handleAssistantChat({ body: { message: 'Ship về Hà Nội bao nhiêu' } }, res);
  assert.match(res.body.reply, /Hà Nội/);
  assert.match(res.body.reply, /20\.000đ/);
  assert.match(res.body.reply, /200\.000đ/);

  res = makeRes();
  await handleAssistantChat({ body: { message: 'Giao đến TP.HCM bao nhiêu' } }, res);
  assert.match(res.body.reply, /Hồ Chí Minh/);
  assert.match(res.body.reply, /25\.000đ/);

  res = makeRes();
  await handleAssistantChat({ body: { message: 'Đơn 500k ship về Hà Nội bao nhiêu' } }, res);
  assert.match(res.body.reply, /miễn phí giao hàng/);
  assert.match(res.body.reply, /500\.000đ/);

  res = makeRes();
  await handleAssistantChat({ body: { message: 'Địa chỉ khách ở điểm A thì tiền ship bao nhiêu' } }, res);
  assert.match(res.body.reply, /điểm A/);
  assert.match(res.body.reply, /30\.000đ/);
  assert.match(res.body.reply, /chưa có mức phí riêng/);
  clearSettingsCache();
});

test('trợ lý nội bộ trả lời sản phẩm mới và lọc theo từ khóa', async (t) => {
  const products = [
    { _id: 'p1', name: 'Áo Polo Mới', price: 200000, discount: 10, image: 'p1.jpg' },
    { _id: 'p2', name: 'Áo Khoác Mới', price: 400000, discount: 0, image: 'p2.jpg' },
  ];
  let capturedQuery = null;
  let capturedSort = null;
  let capturedLimit = null;
  t.mock.method(Product, 'find', (query) => {
    capturedQuery = query;
    return {
      sort: (sort) => {
        capturedSort = sort;
        return {
          limit: (limit) => {
            capturedLimit = limit;
            return {
              select: () => ({
                lean: async () => products,
              }),
            };
          },
        };
      },
    };
  });
  t.mock.method(Inventory, 'find', () => ({
    select: () => ({
      lean: async () => [
        { product: 'p1', attributes: { color: 'Đen', size: 'M' }, stock: [{ quantity: 3 }] },
        { product: 'p2', attributes: { color: 'Xám', size: 'L' }, stock: [{ quantity: 2 }] },
      ],
    }),
  }));

  let res = makeRes();
  await handleAssistantChat({ body: { message: 'Có sản phẩm nào mới không?' } }, res);
  assert.deepEqual(capturedQuery, {});
  assert.deepEqual(capturedSort, { createdAt: -1 });
  assert.equal(capturedLimit, 3);
  assert.equal(res.statusCode, 200);
  assert.match(res.body.reply, /mới nhất/);
  assert.deepEqual(res.body.products.map((product) => product._id), ['p1', 'p2']);

  res = makeRes();
  await handleAssistantChat({ body: { message: 'Áo polo mới nhất' } }, res);
  assert.ok(capturedQuery.name instanceof RegExp);
  assert.match(res.body.reply, /áo polo/);
  assert.equal(res.body.products.length, 2);
});

test('trợ lý nội bộ gợi ý sản phẩm bán chạy theo thứ tự đơn hàng', async (t) => {
  t.mock.method(Order, 'aggregate', async () => [
    { _id: 'p2', sold: 8 },
    { _id: 'p1', sold: 3 },
  ]);
  t.mock.method(Product, 'find', () => ({
    select: () => ({
      lean: async () => [
        { _id: 'p1', name: 'Áo Polo', price: 200000, discount: 0, image: 'p1.jpg' },
        { _id: 'p2', name: 'Áo Khoác', price: 400000, discount: 0, image: 'p2.jpg' },
      ],
    }),
  }));
  t.mock.method(Inventory, 'find', () => ({
    select: () => ({
      lean: async () => [
        { product: 'p1', attributes: { color: 'Đen', size: 'M' }, stock: [{ quantity: 2 }] },
        { product: 'p2', attributes: { color: 'Xám', size: 'L' }, stock: [{ quantity: 1 }] },
      ],
    }),
  }));

  const res = makeRes();
  await handleAssistantChat({ body: { message: 'Sản phẩm bán chạy' } }, res);

  assert.match(res.body.reply, /bán chạy nhất/);
  assert.deepEqual(res.body.products.map((product) => product._id), ['p2', 'p1']);
});

test('trợ lý nội bộ trả lời thông tin cửa hàng và danh mục', async (t) => {
  t.mock.method(Store, 'find', () => ({
    sort: () => ({
      select: () => ({
        lean: async () => [
          { name: 'Cửa hàng Quận 1', address: '123 Nguyễn Huệ, Quận 1', phone: '0901234567' },
        ],
      }),
    }),
  }));
  t.mock.method(Category, 'find', () => ({
    sort: () => ({
      select: () => ({
        lean: async () => [{ name: 'Áo' }, { name: 'Quần' }],
      }),
    }),
  }));

  let res = makeRes();
  await handleAssistantChat({ body: { message: 'Shop có địa chỉ ở đâu?' } }, res);
  assert.match(res.body.reply, /Cửa hàng Quận 1/);
  assert.match(res.body.reply, /123 Nguyễn Huệ/);
  assert.match(res.body.reply, /0901234567/);

  res = makeRes();
  await handleAssistantChat({ body: { message: 'Shop bán những gì?' } }, res);
  assert.match(res.body.reply, /Áo/);
  assert.match(res.body.reply, /Quần/);
});

test('trợ lý nội bộ xem giá, màu size sản phẩm và trạng thái yêu cầu trả hàng', async (t) => {
  t.mock.method(Setting, 'findOne', () => ({
    lean: async () => ({ shippingFee: 30000, freeShippingThreshold: 200000, shippingRates: [] }),
  }));
  clearSettingsCache();
  t.mock.method(Product, 'find', () => ({
    limit: () => ({
      select: () => ({
        lean: async () => [
          { _id: 'p1', name: 'Áo Polo Coolmate', description: 'Áo polo cotton thoáng mát', price: 200000, discount: 10, image: 'p1.jpg' },
        ],
      }),
    }),
  }));
  t.mock.method(Inventory, 'find', () => ({
    select: () => ({
      lean: async () => [
        { product: 'p1', attributes: { color: 'Đen', size: 'M' }, stock: [{ quantity: 4 }] },
        { product: 'p1', attributes: { color: 'Trắng', size: 'L' }, stock: [{ quantity: 0 }] },
      ],
    }),
  }));
  t.mock.method(ReturnRequest, 'findOne', () => ({
    sort: () => ({
      lean: async () => ({ status: 'Approved', adminNote: 'Đã nhận hàng hoàn' }),
    }),
  }));

  let res = makeRes();
  await handleAssistantChat({ body: { message: 'Áo Polo Coolmate giá bao nhiêu' } }, res);
  assert.match(res.body.reply, /Áo Polo Coolmate/);
  assert.match(res.body.reply, /180\.000đ/);
  assert.match(res.body.reply, /giảm 10%/);
  assert.match(res.body.reply, /Màu còn hàng: Đen/);
  assert.match(res.body.reply, /Size còn hàng: M/);
  assert.match(res.body.reply, /miễn phí giao hàng/);
  assert.equal(res.body.products.length, 1);
  assert.equal(res.body.products[0].finalPrice, 180000);

  res = makeRes();
  await handleAssistantChat({ user: { _id: 'u1' }, body: { message: 'Kiểm tra yêu cầu trả hàng của tôi' } }, res);
  assert.match(res.body.reply, /đã được duyệt/);
  assert.match(res.body.reply, /Đã nhận hàng hoàn/);
  clearSettingsCache();
});

test('trợ lý nội bộ hướng dẫn hủy đơn theo trạng thái đơn hiện tại', async (t) => {
  t.mock.method(Order, 'findOne', () => ({
    sort: () => ({
      lean: async () => ({ _id: '507f1f77bcf86cd799439011', status: 'Pending' }),
    }),
  }));

  let res = makeRes();
  await handleAssistantChat({ user: { _id: 'u1' }, body: { message: 'Hủy đơn hàng #ABC123' } }, res);
  assert.match(res.body.reply, /#439011/);
  assert.match(res.body.reply, /Chờ xử lý/);
  assert.match(res.body.reply, /tự hủy/);

  res = makeRes();
  await handleAssistantChat({ body: { message: 'Hủy đơn hàng #ABC123' } }, res);
  assert.match(res.body.reply, /đăng nhập/);
});

test('chatbotAssistant nhận diện ý định cho sản phẩm chưa bán, size cụ thể, phối đồ và hỗ trợ', () => {
  assert.equal(detectIntent('Sốp còn bán vớ không'), 'recommend_product');
  assert.equal(detectIntent('sz M còn k'), 'check_stock');
  assert.equal(detectIntent('Ib giá'), 'product_detail');
  assert.equal(detectIntent('Áo sơ mi mặc với quần gì đẹp'), 'outfit_suggestion');
  assert.equal(detectIntent('Shop có set đồ công sở không'), 'combo_suggestion');
  assert.equal(detectIntent('Có đồ cho trẻ em không'), 'occasion_suggestion');
  assert.equal(detectIntent('Cần đồ đi tiệc cưới'), 'occasion_suggestion');
  assert.equal(detectIntent('Form áo này rộng không'), 'fit_advice');
  assert.equal(detectIntent('Shop có xuất hóa đơn VAT không'), 'faq_support');
  assert.equal(detectIntent('Hủy giúp mình đơn #ABC123'), 'cancel_order');
  assert.equal(detectIntent('Đổi địa chỉ đơn hàng #ABC123'), 'edit_order');
});

test('trợ lý nội bộ báo shop có danh mục nhưng chưa có sản phẩm thay vì fallback', async (t) => {
  t.mock.method(Product, 'find', () => ({
    sort: () => ({
      limit: () => ({
        select: () => ({ lean: async () => [] }),
      }),
    }),
  }));
  t.mock.method(Category, 'find', () => ({
    select: () => ({
      lean: async () => [
        { _id: 'c1', name: 'Áo' },
        { _id: 'c2', name: 'Quần' },
        { _id: 'c3', name: 'Tất/Vớ' },
      ],
    }),
  }));

  let res = makeRes();
  await handleAssistantChat({ body: { message: 'Sốp còn bán vớ không' } }, res);
  assert.equal(res.statusCode, 200);
  assert.match(res.body.reply, /Tất\/Vớ/);
  assert.match(res.body.reply, /chưa có sản phẩm/);
  assert.match(res.body.reply, /Áo/);
  assert.match(res.body.reply, /Quần/);
  assert.deepEqual(res.body.products, []);

  res = makeRes();
  await handleAssistantChat({ body: { message: 'Shop có bán kính râm không' } }, res);
  assert.match(res.body.reply, /chưa có sản phẩm/);
  assert.match(res.body.reply, /kính/i);
  assert.match(res.body.reply, /Tất\/Vớ/);
});

test('trợ lý nội bộ gợi ý size gần nhất khi hết size/màu đã chọn', async (t) => {
  t.mock.method(Product, 'find', () => ({
    limit: () => ({
      select: () => ({
        lean: async () => [
          { _id: 'p1', name: 'Áo Polo Coolmate', price: 200000, discount: 0, image: 'a.jpg' },
        ],
      }),
    }),
  }));
  t.mock.method(Inventory, 'find', () => ({
    select: () => ({
      lean: async () => [
        { product: 'p1', sku: 'P1-B-M', attributes: { color: 'Đen', size: 'M' }, stock: [{ quantity: 0 }] },
        { product: 'p1', sku: 'P1-B-L', attributes: { color: 'Đen', size: 'L' }, stock: [{ quantity: 3 }] },
        { product: 'p1', sku: 'P1-W-S', attributes: { color: 'Trắng', size: 'S' }, stock: [{ quantity: 2 }] },
      ],
    }),
  }));

  const res = makeRes();
  await handleAssistantChat({ body: { message: 'Áo Polo Coolmate còn size M màu đen không' } }, res);
  assert.match(res.body.reply, /hết hàng/);
  assert.match(res.body.reply, /size \*\*L\*\* gần nhất/);
  assert.match(res.body.reply, /Còn:/);
});

test('trợ lý nội bộ gợi ý mẫu tương tự khi sản phẩm hết hàng', async (t) => {
  const p1 = { _id: 'p1', name: 'Áo Polo Coolmate', price: 200000, discount: 0, image: 'a.jpg' };
  const p2 = { _id: 'p2', name: 'Áo Polo Basic', price: 180000, discount: 0, image: 'b.jpg' };
  let productFindCalls = 0;
  t.mock.method(Product, 'find', () => {
    productFindCalls += 1;
    if (productFindCalls === 1) {
      return { limit: () => ({ select: () => ({ lean: async () => [p1] }) }) };
    }
    return {
      sort: () => ({
        limit: () => ({
          select: () => ({ lean: async () => [p1, p2] }),
        }),
      }),
    };
  });
  t.mock.method(Inventory, 'find', () => ({
    select: () => ({
      lean: async () => [
        { product: 'p1', attributes: { color: 'Đen', size: 'M' }, stock: [{ quantity: 0 }] },
        { product: 'p2', attributes: { color: 'Đen', size: 'M' }, stock: [{ quantity: 2 }] },
      ],
    }),
  }));

  const res = makeRes();
  await handleAssistantChat({ body: { message: 'Áo Polo Coolmate còn hàng không' } }, res);
  assert.match(res.body.reply, /tạm hết hàng/);
  assert.match(res.body.reply, /mẫu tương tự/);
  assert.deepEqual(res.body.products.map((product) => product._id), ['p2']);
});

test('trợ lý nội bộ gợi ý phối đồ, set/combo và nhu cầu theo dịp', async (t) => {
  const items = [
    { _id: 'p1', name: 'Quần Tây Nam', price: 300000, discount: 0, image: 'q.jpg', gender: 'Men' },
    { _id: 'p2', name: 'Áo Polo Nam', price: 200000, discount: 0, image: 'a.jpg', gender: 'Men' },
    { _id: 'p3', name: 'Set Đồ Công Sở', price: 450000, discount: 0, image: 's.jpg', gender: 'Women' },
    { _id: 'p4', name: 'Áo Bé Trai', price: 250000, discount: 0, image: 'k.jpg', gender: 'Kids' },
  ];
  let currentItems = items;
  let lastQuery = null;
  t.mock.method(Product, 'find', (query) => {
    lastQuery = query;
    return {
      sort: () => ({
        limit: () => ({
          select: () => ({ lean: async () => currentItems }),
        }),
      }),
    };
  });
  t.mock.method(Inventory, 'find', () => ({
    select: () => ({
      lean: async () => [
        { product: 'p1', attributes: { color: 'Đen', size: 'L' }, stock: [{ quantity: 2 }] },
        { product: 'p2', attributes: { color: 'Trắng', size: 'M' }, stock: [{ quantity: 2 }] },
        { product: 'p3', attributes: { color: 'Đen', size: 'M' }, stock: [{ quantity: 1 }] },
        { product: 'p4', attributes: { color: 'Xám', size: 'S' }, stock: [{ quantity: 1 }] },
      ],
    }),
  }));

  let res = makeRes();
  await handleAssistantChat({ body: { message: 'Áo sơ mi mặc với quần gì đẹp' } }, res);
  assert.match(res.body.reply, /sơ mi/);
  assert.match(res.body.reply, /phối/);
  assert.ok(res.body.products.length > 0);

  res = makeRes();
  await handleAssistantChat({ body: { message: 'Shop có set đồ công sở không' } }, res);
  assert.match(res.body.reply, /set\/combo/);
  assert.deepEqual(res.body.products.map((product) => product._id), ['p3']);

  currentItems = [];
  res = makeRes();
  await handleAssistantChat({ body: { message: 'Có combo không shop' } }, res);
  assert.match(res.body.reply, /chưa có set\/combo/);

  currentItems = [items[3]];
  res = makeRes();
  await handleAssistantChat({ body: { message: 'Có đồ cho trẻ em không' } }, res);
  assert.deepEqual(lastQuery.gender, { $in: ['Kids', 'Unisex'] });
  assert.match(res.body.reply, /trẻ em/);
  assert.deepEqual(res.body.products.map((product) => product._id), ['p4']);
});

test('trợ lý nội bộ trả lời form/chất liệu từ mô tả sản phẩm và hỏi lại khi thiếu dữ liệu', async (t) => {
  const products = [
    {
      _id: 'p1',
      name: 'Áo Polo Coolmate',
      description: 'Áo polo cotton co giãn nhẹ, form regular fit.',
      price: 200000,
      discount: 0,
      image: 'a.jpg',
    },
  ];
  t.mock.method(Product, 'find', () => ({
    limit: () => ({
      select: () => ({ lean: async () => products }),
    }),
  }));
  t.mock.method(Inventory, 'find', () => ({
    select: () => ({
      lean: async () => [
        { product: 'p1', attributes: { color: 'Đen', size: 'M' }, stock: [{ quantity: 2 }] },
      ],
    }),
  }));

  let res = makeRes();
  await handleAssistantChat({ body: { message: 'Form áo này rộng không' } }, res);
  assert.match(res.body.reply, /form regular fit/);
  assert.match(res.body.reply, /Size còn hàng: M/);
  assert.equal(res.body.products[0]._id, 'p1');

  products[0].description = '';
  res = makeRes();
  await handleAssistantChat({ body: { message: 'Áo Polo Coolmate chất liệu gì' } }, res);
  assert.match(res.body.reply, /chưa ghi rõ chất liệu\/form/);
});

test('trợ lý nội bộ trả lời chính sách chưa cấu hình, đổi size và hướng dẫn đặt hàng', async (t) => {
  t.mock.method(Store, 'findOne', () => ({
    sort: () => ({
      select: () => ({
        lean: async () => ({ name: 'Shop Thời Trang', phone: '0901234567' }),
      }),
    }),
  }));

  let res = makeRes();
  await handleAssistantChat({ body: { message: 'Shop có xuất hóa đơn VAT không' } }, res);
  assert.match(res.body.reply, /chưa cập nhật chính sách xuất hóa đơn VAT/);
  assert.match(res.body.reply, /0901234567/);

  res = makeRes();
  await handleAssistantChat({ body: { message: 'Giặt ủi sao shop' } }, res);
  assert.match(res.body.reply, /chưa có hướng dẫn giặt ủi/);

  res = makeRes();
  await handleAssistantChat({ body: { message: 'Tôi muốn đổi size' } }, res);
  assert.match(res.body.reply, /chưa có chức năng đổi size\/màu/);
  assert.match(res.body.reply, /Trả hàng/);

  res = makeRes();
  await handleAssistantChat({ body: { message: 'Đặt hàng như thế nào' } }, res);
  assert.match(res.body.reply, /Thêm vào giỏ hàng/);

  res = makeRes();
  await handleAssistantChat({ body: { message: 'Đắt quá bớt chút đi' } }, res);
  assert.match(res.body.reply, /niêm yết giá/);
});

test('trợ lý nội bộ hướng dẫn chỉnh sửa đơn hàng đang chờ xử lý', async (t) => {
  t.mock.method(Order, 'findOne', () => ({
    sort: () => ({
      lean: async () => ({ _id: '507f1f77bcf86cd799439011', status: 'Pending' }),
    }),
  }));

  const res = makeRes();
  await handleAssistantChat({ user: { _id: 'u1' }, body: { message: 'Đổi địa chỉ đơn hàng #ABC123' } }, res);
  assert.match(res.body.reply, /#439011/);
  assert.match(res.body.reply, /tự hủy đơn/);
});
