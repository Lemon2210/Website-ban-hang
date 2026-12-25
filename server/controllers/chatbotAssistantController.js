const crypto = require('crypto');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const Order = require('../models/Order');
const Coupon = require('../models/Coupon');
const Campaign = require('../models/Campaign');
const Store = require('../models/Store');
const Category = require('../models/Category');
const ReturnRequest = require('../models/ReturnRequest');
const { getStoreSettings } = require('../utils/settings');
const { getDiscountedPrice } = require('../utils/pricing');
const { normalizeText, escapeRegex, buildSearchRegex } = require('../utils/search');
const {
  COLOR_LABELS,
  KEYWORD_LABELS,
  GENDER_LABELS,
  calculateSize,
  parseBodyMetrics,
  extractFilters,
  extractCouponCode,
  extractOrderCode,
  extractLocation,
  extractOrderValue,
  extractColor,
  extractSize,
  extractGender,
  extractProductKeyword,
  searchTokens,
  detectIntent,
} = require('../utils/chatbotAssistant');

const ORDER_STATUS_LABELS = {
  Pending: 'Chờ xử lý',
  Processing: 'Đang chuẩn bị',
  Shipping: 'Đang giao',
  Delivered: 'Đã giao',
  Cancelled: 'Đã hủy',
};

const ORDER_STATUS_HINTS = {
  Pending: ' Shop đang xác nhận đơn của bạn.',
  Processing: ' Shop đang chuẩn bị hàng.',
  Shipping: ' Đơn đang trên đường giao đến bạn.',
  Delivered: ' Đơn đã giao thành công.',
  Cancelled: ' Đơn đã bị hủy.',
};

const PAYMENT_STATUS_LABELS = {
  Unpaid: 'Chưa thanh toán',
  Paid: 'Đã thanh toán',
  Refunded: 'Đã hoàn tiền',
  Failed: 'Thanh toán lỗi',
};

const RETURN_STATUS_LABELS = {
  Pending: 'đang chờ shop xử lý',
  Approved: 'đã được duyệt',
  Rejected: 'bị từ chối',
};

const COLOR_MATCHERS = {
  Black: ['black', 'den'],
  White: ['white', 'trang'],
  Navy: ['navy', 'xanh navy', 'xanh dam', 'xanh than', 'xanh duong'],
  Red: ['red', 'do'],
  Green: ['green', 'xanh', 'xanh la', 'xanh nhat'],
  Gray: ['gray', 'grey', 'xam'],
  Beige: ['beige', 'cream', 'kem', 'be'],
};

const PRODUCT_FIELDS = 'name description image price discount gender';

const formatVnd = (value) => `${Math.round(Number(value) || 0).toLocaleString('vi-VN')}đ`;

const inventoryStock = (inventory) =>
  (inventory?.stock || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

const variantMatches = (inventory, filters) => {
  if (filters.color) {
    const attribute = normalizeText(inventory.attributes?.color);
    const accepted = COLOR_MATCHERS[filters.color]
      || [normalizeText(filters.color), normalizeText(COLOR_LABELS[filters.color] || '')].filter(Boolean);
    const matched = accepted.some((term) => term && (
      attribute === term
      || attribute.split(/\s+/).includes(term)
      || (term.includes(' ') && attribute.includes(term))
    ));
    if (!matched) return false;
  }
  if (filters.size && normalizeText(inventory.attributes?.size) !== normalizeText(filters.size)) return false;
  return true;
};

const summarizeVariants = (inventories) => {
  const inStock = inventories.filter((inventory) => inventoryStock(inventory) > 0);
  if (inStock.length === 0) return '';
  const parts = inStock.slice(0, 4).map((inventory) => {
    const label = [inventory.attributes?.color, inventory.attributes?.size].filter(Boolean).join(' ');
    return `${label || inventory.sku} (${inventoryStock(inventory)})`;
  });
  return `Còn: ${parts.join(', ')}${inStock.length > 4 ? '…' : ''}.`;
};

const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

const nearestSize = (target, inventories) => {
  const targetIndex = SIZE_ORDER.indexOf(target);
  if (targetIndex < 0) return '';
  const sizes = [...new Set(inventories
    .filter((inventory) => inventoryStock(inventory) > 0)
    .map((inventory) => String(inventory.attributes?.size || '').toUpperCase())
    .filter((size) => SIZE_ORDER.includes(size)))];
  return sizes.sort((a, b) => Math.abs(SIZE_ORDER.indexOf(a) - targetIndex) - Math.abs(SIZE_ORDER.indexOf(b) - targetIndex))[0] || '';
};

const fetchProductData = async (products, filters = {}) => {
  if (!products.length) return { cards: [], info: new Map() };
  const inventories = await Inventory.find({ product: { $in: products.map((product) => product._id) } })
    .select('product sku price imageUrl attributes stock')
    .lean();
  const byProduct = new Map();
  for (const inventory of inventories) {
    const key = String(inventory.product);
    if (!byProduct.has(key)) byProduct.set(key, []);
    byProduct.get(key).push(inventory);
  }

  const cards = [];
  const info = new Map();
  for (const product of products) {
    const key = String(product._id);
    const list = byProduct.get(key) || [];
    const matches = filters.color || filters.size
      ? list.filter((inventory) => variantMatches(inventory, filters))
      : list;
    const totalStock = list.reduce((sum, inventory) => sum + inventoryStock(inventory), 0);
    const matchedStock = matches.reduce((sum, inventory) => sum + inventoryStock(inventory), 0);
    const primary = matches.find((inventory) => inventoryStock(inventory) > 0)
      || matches[0]
      || list.find((inventory) => inventoryStock(inventory) > 0)
      || list[0]
      || null;
    const finalPrice = getDiscountedPrice(product.price, product.discount || 0);
    const card = {
      _id: product._id,
      name: product.name,
      discount: product.discount || 0,
      image: product.image || primary?.imageUrl || '',
      price: product.price,
      finalPrice,
      stock: filters.color || filters.size ? matchedStock : totalStock,
    };
    cards.push(card);
    info.set(key, { product, inventories: list, matches, totalStock, matchedStock, finalPrice, card });
  }
  return { cards, info };
};

const truncateText = (value, max = 220) => {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

const getCategoryNames = async () => {
  try {
    const categories = await Category.find({ parent: null }).select('name').lean();
    return categories || [];
  } catch (error) {
    console.error('Không thể đọc danh mục:', error.message);
    return [];
  }
};

const findMatchingCategory = (categories, keywordLabel) => {
  const terms = normalizeText(keywordLabel).split(/[^a-z0-9]+/).filter((term) => term.length >= 2);
  if (!terms.length) return null;
  return (categories || []).find((category) => {
    const name = normalizeText(category.name);
    return terms.some((term) => name.includes(term));
  }) || null;
};

const buildMissingProductReply = async (keyword) => {
  const label = KEYWORD_LABELS[keyword] || keyword || 'sản phẩm';
  const categories = await getCategoryNames();
  const matched = findMatchingCategory(categories, label);
  const otherNames = categories
    .filter((category) => !matched || category._id !== matched._id)
    .map((category) => category.name)
    .filter(Boolean)
    .slice(0, 8);
  const othersNote = otherNames.length > 0
    ? ` Bạn tham khảo các danh mục khác của shop: ${otherNames.join(', ')}.`
    : '';
  if (matched) {
    return `Shop hiện có danh mục **${matched.name}** nhưng chưa có sản phẩm nào trong mục này.${othersNote}`;
  }
  return `Hiện shop chưa có sản phẩm **${label}** phù hợp.${othersNote}`;
};

const buildKeywordCondition = (keyword) => {
  if (keyword === 'tat vo') {
    return [buildSearchRegex('vo'), buildSearchRegex('tat'), buildSearchRegex('tat vo')]
      .filter(Boolean)
      .map((regex) => ({ name: regex }));
  }
  const regex = buildSearchRegex(keyword);
  return regex ? [{ name: regex }, { description: regex }] : [];
};

const SOCK_NAME_REGEX = /\b(?:vo|tat(?!\s+ca))\b/;

const findProductsByKeywords = async (keywords, options = {}) => {
  const conditions = keywords.flatMap((keyword) => buildKeywordCondition(keyword));
  const query = {};
  if (conditions.length > 0) query.$or = conditions;
  if (options.gender) {
    query.gender = options.gender === 'Unisex' ? 'Unisex' : { $in: [options.gender, 'Unisex'] };
  }
  if (Object.keys(query).length === 0) return { cards: [], entries: [] };
  let rawProducts = await Product.find(query)
    .sort({ createdAt: -1 })
    .limit(options.limit || 12)
    .select(PRODUCT_FIELDS)
    .lean();
  if (keywords.includes('tat vo')) {
    rawProducts = (rawProducts || []).filter((product) => SOCK_NAME_REGEX.test(normalizeText(product.name)));
  }
  const { cards, info } = await fetchProductData(rawProducts || [], {});
  const entries = (rawProducts || []).map((product) => info.get(String(product._id))).filter(Boolean);
  return { cards, entries };
};

const contactHint = async () => {
  try {
    const store = await Store.findOne({}).sort({ createdAt: 1 }).select('name phone').lean();
    if (store?.phone) {
      return `Bạn liên hệ ${store.name ? `${store.name} - ` : ''}${store.phone} để được xác nhận trước khi đặt nhé.`;
    }
  } catch (error) {
    console.error('Không thể lấy thông tin liên hệ:', error.message);
  }
  return 'Bạn liên hệ shop qua mục Liên hệ để được xác nhận trước khi đặt nhé.';
};

const answerSize = (message) => {
  if (/\b(be|tre em|kids|em be|con nho)\b/.test(normalizeText(message))) {
    return 'Shop chưa cấu hình bảng size trẻ em riêng trên website. Bạn cho mình biết tuổi, cân nặng của bé và tên mẫu sản phẩm để mình kiểm tra mô tả và tư vấn nhé.';
  }
  const { height, weight } = parseBodyMetrics(message);
  if (!height && !weight) {
    return 'Bạn cho mình xin **chiều cao (cm)** và **cân nặng (kg)** để mình tư vấn size chính xác nhé. Ví dụ: cao 1m70 nặng 60kg.';
  }
  if (!height) {
    return `Mình ghi nhận cân nặng ${weight}kg rồi. Bạn cho mình xin thêm **chiều cao (cm)** nhé?`;
  }
  if (!weight) {
    return `Mình ghi nhận chiều cao ${height}cm rồi. Bạn cho mình xin thêm **cân nặng (kg)** nhé?`;
  }
  if (height < 80 || height > 230 || weight < 10 || weight > 250) {
    return 'Bạn kiểm tra lại giúp mình chiều cao (cm) và cân nặng (kg) nhé, có vẻ số liệu chưa hợp lệ.';
  }
  const size = calculateSize(height, weight);
  return `Với chiều cao **${height}cm** và cân nặng **${weight}kg**, size gợi ý cho bạn là **${size}**. Nếu bạn thích mặc rộng thoải mái hơn có thể tăng 1 size; nếu còn phân vân, bạn gửi thêm số đo vai/ngực để mình tư vấn kỹ hơn nhé.`;
};

const LOCATION_ALIASES = {
  'ho chi minh': ['ho chi minh', 'tp. ho chi minh', 'tp ho chi minh', 'tp.hcm', 'tp hcm', 'sai gon', 'hcm'],
  'ha noi': ['ha noi', 'hn'],
};

const findMatchingRate = (settings, location) => {
  const rates = Array.isArray(settings.shippingRates) ? settings.shippingRates : [];
  if (!location || rates.length === 0) return null;
  const key = normalizeText(location);
  const aliases = LOCATION_ALIASES[key] || [key];
  return rates.find((rate) => {
    const region = normalizeText(rate?.region);
    if (!region) return false;
    return aliases.some((alias) => region === alias || region.includes(alias) || alias.includes(region));
  }) || null;
};

const answerShipping = async (message) => {
  const text = normalizeText(message);
  const settings = await getStoreSettings();
  const location = extractLocation(message);
  const orderValue = extractOrderValue(message);
  const threshold = Math.max(0, Number(settings.freeShippingThreshold) || 0);
  const baseFee = Math.max(0, Number(settings.shippingFee) || 0);
  const matchedRate = findMatchingRate(settings, location);
  const regionFee = matchedRate ? Math.max(0, Number(matchedRate.fee) || 0) : baseFee;
  const asksFreeShip = /(freeship|mien phi ship|mien phi giao hang|mien ship)/.test(text);
  const freeShip = threshold > 0
    ? ` Shop **miễn phí giao hàng** cho đơn từ **${formatVnd(threshold)}**.`
    : (asksFreeShip ? ' Hiện shop chưa cấu hình ngưỡng miễn phí giao hàng.' : '');
  const asksTime = /(bao lau|may ngay|thoi gian giao|khi nao nhan|giao nhanh|trong bao lau)/.test(text);
  const asksSchedule = /(cuoi tuan|chu nhat|ngay le|le tet)/.test(text);
  const timeNote = asksTime || asksSchedule
    ? ` Thời gian giao dự kiến tùy khu vực; shop chưa cấu hình mốc thời gian cố định${asksSchedule ? ' hay lịch giao cuối tuần/ngày lễ' : ''}, bạn theo dõi trạng thái đơn trong “Đơn hàng của tôi” nhé.`
    : '';
  const paymentNote = /(cod|thanh toan)/.test(text)
    ? ' Shop hỗ trợ thanh toán **COD khi nhận hàng** hoặc **Ví MoMo**.'
    : '';

  let reply;
  if (!location) {
    const rates = Array.isArray(settings.shippingRates) ? settings.shippingRates : [];
    const rateLines = rates.slice(0, 6).map((rate) => `• ${rate.region}: ${formatVnd(rate.fee)}`).join('\n');
    const extra = rates.length > 6 ? '\n…' : '';
    reply = `Phí giao hàng tiêu chuẩn hiện là **${formatVnd(baseFee)}**.${freeShip}${rateLines ? `\nPhí theo khu vực:\n${rateLines}${extra}` : ''}\nBạn cho mình biết tỉnh/thành nhận hàng để mình báo phí chính xác nhé.`;
  } else if (threshold > 0 && orderValue && orderValue >= threshold) {
    reply = `Với đơn **${formatVnd(orderValue)}** giao đến **${location}**, bạn được **miễn phí giao hàng** vì đơn đã đạt ngưỡng **${formatVnd(threshold)}**.`;
  } else {
    const orderPart = orderValue ? ` cho đơn **${formatVnd(orderValue)}**` : '';
    const standardNote = matchedRate ? '' : ' (shop chưa có mức phí riêng cho khu vực này nên áp dụng phí tiêu chuẩn)';
    reply = `Phí giao hàng${orderPart} đến **${location}** là **${formatVnd(regionFee)}**${standardNote}.${freeShip}`;
  }
  return `${reply}${paymentNote}${timeNote}`;
};

const findUserOrder = async (user, message) => {
  const code = extractOrderCode(message).slice(0, 24);
  const query = { user: user._id };
  if (code) {
    query.$expr = {
      $regexMatch: { input: { $toString: '$_id' }, regex: escapeRegex(code), options: 'i' },
    };
  }
  return Order.findOne(query).sort({ createdAt: -1 }).lean();
};

const answerOrder = async (user, message) => {
  if (!user) {
    return 'Vui lòng đăng nhập để kiểm tra trạng thái đơn hàng của bạn nhé.';
  }
  const code = extractOrderCode(message).slice(0, 24);
  const order = await findUserOrder(user, message);
  if (!order) {
    return code
      ? `Không tìm thấy đơn hàng **#${code.toUpperCase()}** trong tài khoản của bạn. Bạn kiểm tra lại mã đơn giúp mình nhé.`
      : 'Bạn chưa có đơn hàng nào trong tài khoản.';
  }
  const orderCode = String(order._id).slice(-6).toUpperCase();
  const statusLabel = ORDER_STATUS_LABELS[order.status] || order.status;
  const paymentLabel = PAYMENT_STATUS_LABELS[order.paymentStatus] || order.paymentStatus;
  const itemCount = (order.orderItems || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const codeLabel = code ? '' : ' gần nhất';
  return `Đơn hàng${codeLabel} **#${orderCode}**${itemCount ? ` (${itemCount} sản phẩm)` : ''} hiện **${statusLabel}**. Thanh toán: ${paymentLabel}. Tổng tiền: **${formatVnd(order.totalPrice)}**.${ORDER_STATUS_HINTS[order.status] || ''}`;
};

const answerCancelOrder = async (user, message) => {
  if (!user) {
    return 'Vui lòng đăng nhập để kiểm tra hoặc hủy đơn hàng của bạn nhé.';
  }
  const code = extractOrderCode(message).slice(0, 24);
  if (!code) {
    return 'Bạn có thể tự hủy đơn đang ở trạng thái **Chờ xử lý** trong “Đơn hàng của tôi” → chi tiết đơn → “Hủy đơn”. Đơn đã chuẩn bị hoặc đang giao thì không thể hủy. Nếu muốn mình kiểm tra đơn cụ thể, bạn gửi mã đơn (ví dụ: #ABC123) nhé.';
  }
  const order = await findUserOrder(user, message);
  if (!order) {
    return `Không tìm thấy đơn hàng **#${code.toUpperCase()}** trong tài khoản của bạn.`;
  }
  const orderCode = String(order._id).slice(-6).toUpperCase();
  if (order.status === 'Pending') {
    return `Đơn **#${orderCode}** đang ở trạng thái **Chờ xử lý**, bạn có thể tự hủy trong “Đơn hàng của tôi” → chi tiết đơn → “Hủy đơn” nhé.`;
  }
  if (order.status === 'Cancelled') {
    return `Đơn **#${orderCode}** đã được hủy trước đó rồi.`;
  }
  if (order.status === 'Delivered') {
    return `Đơn **#${orderCode}** đã giao nên không thể hủy. Nếu cần, bạn có thể gửi yêu cầu trả hàng trong “Đơn hàng của tôi” → chi tiết đơn → “Trả hàng”.`;
  }
  const statusLabel = ORDER_STATUS_LABELS[order.status] || order.status;
  return `Đơn **#${orderCode}** đang **${statusLabel}** nên không thể hủy nữa. Bạn theo dõi trạng thái đơn trong “Đơn hàng của tôi” nhé.`;
};

const answerEditOrder = async (user, message) => {
  if (!user) {
    return 'Vui lòng đăng nhập để kiểm tra đơn hàng cần chỉnh sửa nhé.';
  }
  const code = extractOrderCode(message).slice(0, 24);
  if (!code) {
    return 'Bạn gửi mã đơn (ví dụ: #ABC123) để mình kiểm tra nhé. Website chưa hỗ trợ sửa trực tiếp địa chỉ/số điện thoại trên đơn; bạn cần liên hệ shop để được hỗ trợ.';
  }
  const order = await findUserOrder(user, message);
  if (!order) {
    return `Không tìm thấy đơn hàng **#${code.toUpperCase()}** trong tài khoản của bạn.`;
  }
  const orderCode = String(order._id).slice(-6).toUpperCase();
  const statusLabel = ORDER_STATUS_LABELS[order.status] || order.status;
  if (order.status === 'Pending') {
    return `Đơn **#${orderCode}** đang **${statusLabel}**. Website chưa hỗ trợ sửa trực tiếp thông tin giao hàng trên đơn; bạn có thể liên hệ shop để được hỗ trợ, hoặc tự hủy đơn trong “Đơn hàng của tôi” → “Hủy đơn” rồi đặt lại với thông tin mới nhé.`;
  }
  if (order.status === 'Cancelled') {
    return `Đơn **#${orderCode}** đã bị hủy nên không cần chỉnh sửa nữa.`;
  }
  return `Đơn **#${orderCode}** đang **${statusLabel}** nên không thể sửa trực tiếp trên website. Bạn vui lòng liên hệ shop qua số điện thoại cửa hàng để được hỗ trợ nhé.`;
};

const couponInvalidReason = (coupon, user, now) => {
  if (!coupon.isActive) return 'mã đang tạm khóa.';
  if (coupon.expirationDate && new Date(coupon.expirationDate) <= now) return 'mã đã hết hạn sử dụng.';
  if (coupon.usageLimit != null && (Number(coupon.usedCount) || 0) >= Number(coupon.usageLimit)) {
    return 'mã đã hết lượt sử dụng.';
  }
  if (user && coupon.perUserLimit != null) {
    const used = (coupon.usedBy || []).find((item) => String(item.user) === String(user._id));
    if ((Number(used?.count) || 0) >= Number(coupon.perUserLimit)) {
      return 'bạn đã dùng hết lượt của mã này.';
    }
  }
  return '';
};

const formatCouponBenefit = (coupon) => {
  const discount = coupon.type === 'percent' ? `${coupon.value}%` : formatVnd(coupon.value);
  const minOrder = coupon.minOrderValue > 0 ? ` cho đơn từ ${formatVnd(coupon.minOrderValue)}` : '';
  const expiry = coupon.expirationDate ? `, hạn đến ${new Date(coupon.expirationDate).toLocaleDateString('vi-VN')}` : '';
  const scoped = (coupon.applicableProducts?.length || 0) + (coupon.applicableCategories?.length || 0) > 0
    ? ' (áp dụng cho một số sản phẩm/danh mục nhất định)'
    : '';
  return `giảm **${discount}**${minOrder}${expiry}${scoped}`;
};

const answerCoupons = async (user, message) => {
  const now = new Date();
  const code = extractCouponCode(message);
  if (code) {
    const coupon = await Coupon.findOne({ code }).lean();
    if (!coupon) {
      return `Shop không tìm thấy mã giảm giá **${code}**. Bạn kiểm tra lại mã giúp mình nhé.`;
    }
    const reason = couponInvalidReason(coupon, user, now);
    if (reason) return `Mã **${coupon.code}** hiện không dùng được vì ${reason}`;
    return `Mã **${coupon.code}** hợp lệ: ${formatCouponBenefit(coupon)}. Bạn nhập mã này ở bước thanh toán nhé!`;
  }
  const coupons = await Coupon.find({ isActive: true, expirationDate: { $gt: now } })
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();
  const usable = (coupons || [])
    .filter((coupon) => !couponInvalidReason(coupon, user, now))
    .slice(0, 3);
  if (usable.length === 0) {
    return 'Hiện shop chưa có mã giảm giá công khai nào. Bạn theo dõi các chương trình khuyến mãi của shop nhé!';
  }
  const lines = usable.map((coupon) => `• **${coupon.code}**: ${formatCouponBenefit(coupon)}`).join('\n');
  return `Dạ, shop đang có ${usable.length} mã giảm giá bạn có thể tham khảo:\n${lines}\nBạn nhập mã ở bước thanh toán nhé!`;
};

const findMatchingProducts = async (message) => {
  const keyword = extractProductKeyword(message);
  const tokens = searchTokens(message);
  if (tokens.length === 0 && keyword) tokens.push(keyword);
  if (tokens.length === 0) return { tokens, keyword, products: [] };
  const regexes = tokens.map((token) => buildSearchRegex(token)).filter(Boolean);
  const candidates = await Product.find({ $or: regexes.map((regex) => ({ name: regex })) })
    .limit(40)
    .select(PRODUCT_FIELDS)
    .lean();
  const scored = (candidates || [])
    .map((product) => {
      const name = normalizeText(product.name);
      const matchedTokens = tokens.filter((token) => name.includes(token)).length;
      return { product, score: matchedTokens + (keyword && name.includes(keyword) ? 1 : 0) };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.product.name.length - b.product.name.length);
  return { tokens, keyword, products: scored.map((item) => item.product) };
};

const findSimilarCards = async (message, excludeId) => {
  const keyword = extractProductKeyword(message);
  if (!keyword) return [];
  const { entries } = await findProductsByKeywords([keyword], { limit: 6 });
  return entries
    .filter((entry) => String(entry.product._id) !== String(excludeId) && entry.totalStock > 0)
    .slice(0, 3)
    .map((entry) => entry.card)
    .filter(Boolean);
};

const answerStock = async (message) => {
  const { tokens, products, keyword } = await findMatchingProducts(message);
  if (tokens.length === 0) {
    return 'Bạn muốn kiểm tra sản phẩm nào? Bạn nhập giúp mình tên sản phẩm (ví dụ: Áo Polo Coolmate) nhé.';
  }
  if (products.length === 0) {
    if (keyword) return buildMissingProductReply(keyword);
    return 'Bạn muốn kiểm tra sản phẩm nào? Bạn gửi tên sản phẩm (ví dụ: Áo Polo Coolmate) kèm size/màu muốn kiểm tra nhé.';
  }

  const filters = { color: extractColor(message), size: extractSize(message) };
  const { info } = await fetchProductData([products[0]], filters);
  const data = info.get(String(products[0]._id));
  const selection = [
    filters.color ? `màu ${COLOR_LABELS[filters.color]}` : '',
    filters.size ? `size ${filters.size}` : '',
  ].filter(Boolean).join(', ');

  if (selection) {
    if (data.matchedStock > 0) {
      return `Sản phẩm **${data.product.name}** (${selection}) hiện còn **${data.matchedStock}** cái. Bạn đặt sớm kẻo hết nhé!`;
    }
    const available = summarizeVariants(data.inventories);
    const colorScoped = filters.color
      ? data.inventories.filter((inventory) => variantMatches(inventory, { color: filters.color }))
      : data.inventories;
    const suggestedSize = filters.size ? nearestSize(filters.size, colorScoped) : '';
    const sizeNote = suggestedSize ? ` Bạn có thể thử size **${suggestedSize}** gần nhất còn hàng.` : '';
    if (available) {
      return `Rất tiếc, **${data.product.name}** hiện hết hàng cho lựa chọn ${selection}. ${available}${sizeNote}`;
    }
    if (data.totalStock === 0) {
      const similar = await findSimilarCards(message, data.product._id);
      return {
        reply: `Tiếc quá, **${data.product.name}** hiện tạm hết hàng nên không còn lựa chọn ${selection}. Bạn tham khảo mẫu tương tự bên dưới nhé:`,
        products: similar,
      };
    }
    return `Rất tiếc, **${data.product.name}** hiện hết hàng cho lựa chọn ${selection}. Bạn thử lựa chọn khác nhé.`;
  }

  if (data.totalStock > 0) {
    const available = summarizeVariants(data.inventories);
    return `Sản phẩm **${data.product.name}** hiện còn **${data.totalStock}** cái.${available ? ` ${available}` : ''}`;
  }
  const similar = await findSimilarCards(message, data.product._id);
  if (similar.length > 0) {
    return {
      reply: `Tiếc quá, **${data.product.name}** hiện đang tạm hết hàng. Bạn tham khảo mẫu tương tự bên dưới nhé:`,
      products: similar,
    };
  }
  return `Tiếc quá, **${data.product.name}** hiện đang tạm hết hàng. Bạn theo dõi hoặc chọn mẫu khác nhé!`;
};

const answerProductDetail = async (message) => {
  const { tokens, products } = await findMatchingProducts(message);
  if (tokens.length === 0) {
    return 'Bạn muốn xem thông tin sản phẩm nào? Bạn gửi giúp mình tên sản phẩm (ví dụ: Áo Polo Coolmate) nhé.';
  }
  if (products.length === 0) {
    const keyword = extractProductKeyword(message);
    if (keyword) return buildMissingProductReply(keyword);
    return 'Bạn muốn xem thông tin sản phẩm nào? Bạn gửi giúp mình tên sản phẩm (ví dụ: Áo Polo Coolmate) nhé.';
  }
  const { info } = await fetchProductData([products[0]]);
  const data = info.get(String(products[0]._id));
  const text = normalizeText(message);
  const inStock = (data.inventories || []).filter((inventory) => inventoryStock(inventory) > 0);
  const colors = [...new Set(inStock.map((inventory) => inventory.attributes?.color).filter(Boolean))];
  const sizes = [...new Set(inStock.map((inventory) => inventory.attributes?.size).filter(Boolean))];
  const priceText = data.product.discount > 0
    ? `**${formatVnd(data.finalPrice)}** (giá gốc ${formatVnd(data.product.price)}, giảm ${data.product.discount}%)`
    : `**${formatVnd(data.finalPrice)}**`;
  const parts = [`**${data.product.name}** hiện có giá ${priceText}.`];
  if (/(gia|bao nhieu|ib|inbox)/.test(text)) {
    try {
      const settings = await getStoreSettings();
      const threshold = Math.max(0, Number(settings.freeShippingThreshold) || 0);
      if (threshold > 0) parts.push(`Shop **miễn phí giao hàng** cho đơn từ **${formatVnd(threshold)}**.`);
    } catch (error) {
      console.error('Không thể đọc cấu hình cửa hàng:', error.message);
    }
  }
  if (data.totalStock > 0) parts.push(`Tồn kho: **${data.totalStock}** sản phẩm.`);
  else parts.push('Hiện đang tạm hết hàng.');
  if (colors.length) parts.push(`Màu còn hàng: ${colors.join(', ')}.`);
  if (sizes.length) parts.push(`Size còn hàng: ${sizes.join(', ')}.`);
  const asksInfo = /(chat lieu|vai|mo ta|thong tin|nhan|giat|nong|mat|day|mong|bong|form|co gian|vua|anh)/.test(text);
  if (asksInfo) {
    const description = String(data.product.description || '').replace(/\s+/g, ' ').trim();
    if (description) {
      parts.push(`Mô tả: ${description.slice(0, 220)}${description.length > 220 ? '…' : ''}`);
    } else {
      parts.push('Shop chưa ghi rõ chất liệu/form trong mô tả sản phẩm này; bạn liên hệ shop để được xác nhận nhé.');
    }
  }
  if (colors.length || sizes.length) {
    parts.push('Bạn cho mình biết màu/size muốn lấy để mình kiểm tra tồn kho nhé, hoặc bấm vào thẻ sản phẩm bên dưới để xem chi tiết.');
  } else {
    parts.push('Bạn bấm vào thẻ sản phẩm bên dưới để xem chi tiết nhé.');
  }
  return { reply: parts.join(' '), products: [data.card] };
};

const describeFilters = (filters) => {
  const parts = [];
  if (filters.gender) parts.push(`cho ${GENDER_LABELS[filters.gender] || filters.gender}`);
  if (filters.color) parts.push(`màu ${COLOR_LABELS[filters.color]}`);
  if (filters.size) parts.push(`size ${filters.size}`);
  if (filters.minPrice && filters.maxPrice) {
    parts.push(`giá ${formatVnd(filters.minPrice)}–${formatVnd(filters.maxPrice)}`);
  } else if (filters.minPrice) {
    parts.push(`giá từ ${formatVnd(filters.minPrice)}`);
  } else if (filters.maxPrice) {
    parts.push(`giá dưới ${formatVnd(filters.maxPrice)}`);
  }
  return parts.join(', ');
};

const recommendProducts = async (message) => {
  const filters = extractFilters(message);
  const query = {};
  if (filters.gender) {
    query.gender = filters.gender === 'Unisex' ? 'Unisex' : { $in: [filters.gender, 'Unisex'] };
  }
  if (filters.keyword) {
    const conditions = buildKeywordCondition(filters.keyword);
    if (conditions.length > 0) query.$or = conditions;
  }
  let rawProducts = await Product.find(query)
    .sort({ createdAt: -1 })
    .limit(60)
    .select(PRODUCT_FIELDS)
    .lean();
  if (filters.keyword === 'tat vo') {
    rawProducts = (rawProducts || []).filter((product) => SOCK_NAME_REGEX.test(normalizeText(product.name)));
  }
  const { cards, info } = await fetchProductData(rawProducts || [], { color: filters.color, size: filters.size });
  const cardById = new Map(cards.map((card) => [String(card._id), card]));

  let entries = (rawProducts || [])
    .map((product) => info.get(String(product._id)))
    .filter(Boolean)
    .filter((entry) => (!filters.minPrice || entry.finalPrice >= filters.minPrice)
      && (!filters.maxPrice || entry.finalPrice <= filters.maxPrice));

  const requestedVariant = Boolean(filters.color || filters.size);
  if (requestedVariant) {
    entries = entries.filter((entry) => entry.matchedStock > 0);
  }

  const keywordLabel = KEYWORD_LABELS[filters.keyword] || '';
  const desc = describeFilters(filters);
  const subject = `${keywordLabel || 'sản phẩm'}${desc ? ` ${desc}` : ''}`;

  if (entries.length === 0) {
    if (requestedVariant) {
      return `Tiếc quá, shop chưa có ${subject} nào còn hàng. Bạn thử màu hoặc size khác nhé.`;
    }
    if (filters.keyword && !filters.gender && !filters.minPrice && !filters.maxPrice) {
      return buildMissingProductReply(filters.keyword);
    }
    return `Tiếc quá, shop chưa tìm thấy ${subject} phù hợp. Bạn thử bỏ bớt từ khóa hoặc chọn khoảng giá khác nhé.`;
  }

  const inStock = entries.filter((entry) => entry.totalStock > 0);
  const outOfStock = !requestedVariant && inStock.length === 0;
  let pool = !requestedVariant && inStock.length > 0 ? inStock : entries;
  if (/(re nhat|gia thap nhat|thap nhat)/.test(normalizeText(message))) {
    pool = [...pool].sort((a, b) => a.finalPrice - b.finalPrice);
  }
  const selected = pool.slice(0, 3);
  const products = selected.map((entry) => entry.card || cardById.get(String(entry.product._id))).filter(Boolean);
  const reply = outOfStock
    ? `Các ${subject} hiện tạm hết hàng. Bạn tham khảo hoặc thử lựa chọn khác nhé:`
    : `Dạ, shop gợi ý ${products.length} ${subject} phù hợp:`;
  return { reply, products };
};

const answerNewArrivals = async (message) => {
  const filters = extractFilters(message);
  const query = {};
  if (filters.gender) {
    query.gender = filters.gender === 'Unisex' ? 'Unisex' : { $in: [filters.gender, 'Unisex'] };
  }
  if (filters.keyword) {
    const regex = buildSearchRegex(filters.keyword);
    if (regex) query.name = regex;
  }
  const rawProducts = await Product.find(query)
    .sort({ createdAt: -1 })
    .limit(3)
    .select(PRODUCT_FIELDS)
    .lean();
  const keywordLabel = KEYWORD_LABELS[filters.keyword] || 'sản phẩm';
  if (!rawProducts || rawProducts.length === 0) {
    return `Shop chưa có ${keywordLabel} mới nào phù hợp. Bạn tham khảo thêm các mẫu khác nhé.`;
  }
  const { cards } = await fetchProductData(rawProducts, { color: filters.color, size: filters.size });
  return {
    reply: `Dạ, ${cards.length} ${keywordLabel} mới nhất vừa lên kệ tại shop:`,
    products: cards,
  };
};

const answerBestSellers = async (message) => {
  let sold = [];
  try {
    sold = await Order.aggregate([
      { $match: { status: { $in: ['Processing', 'Shipping', 'Delivered'] } } },
      { $unwind: '$orderItems' },
      { $group: { _id: '$orderItems.inventory', sold: { $sum: '$orderItems.quantity' } } },
      { $sort: { sold: -1 } },
      { $limit: 100 },
      { $lookup: { from: 'inventories', localField: '_id', foreignField: '_id', as: 'inv' } },
      { $unwind: '$inv' },
      { $group: { _id: '$inv.product', sold: { $sum: '$sold' } } },
      { $sort: { sold: -1 } },
      { $limit: 20 },
    ]);
  } catch (error) {
    console.error('Không thể thống kê sản phẩm bán chạy:', error.message);
  }

  if (!sold || sold.length === 0) {
    const fallback = await answerNewArrivals('');
    if (typeof fallback === 'string') {
      return 'Shop chưa có đủ dữ liệu đơn hàng để xếp hạng sản phẩm bán chạy. Bạn tham khảo các mẫu mới nhất của shop nhé.';
    }
    return {
      reply: 'Shop chưa có đủ dữ liệu đơn hàng để xếp hạng bán chạy. Dưới đây là các mẫu mới nhất bạn có thể tham khảo:',
      products: fallback.products,
    };
  }

  const ids = sold.map((item) => item._id).filter(Boolean);
  const filters = extractFilters(message);
  const query = { _id: { $in: ids } };
  if (filters.gender) {
    query.gender = filters.gender === 'Unisex' ? 'Unisex' : { $in: [filters.gender, 'Unisex'] };
  }
  if (filters.keyword) {
    const regex = buildSearchRegex(filters.keyword);
    if (regex) query.name = regex;
  }
  const rawProducts = await Product.find(query).select(PRODUCT_FIELDS).lean();
  const byId = new Map((rawProducts || []).map((product) => [String(product._id), product]));
  const ordered = ids.map((id) => byId.get(String(id))).filter(Boolean).slice(0, 3);
  if (ordered.length === 0) {
    const keywordLabel = KEYWORD_LABELS[filters.keyword] || 'sản phẩm';
    return `Shop chưa có ${keywordLabel} nào nằm trong nhóm bán chạy. Bạn thử xem thêm các mẫu khác nhé.`;
  }
  const { cards } = await fetchProductData(ordered);
  return {
    reply: `Dạ, đây là ${cards.length} sản phẩm bán chạy nhất tại shop:`,
    products: cards,
  };
};

const answerCategories = async () => {
  const categories = await Category.find({ parent: null }).sort({ name: 1 }).select('name').lean();
  if (!categories || categories.length === 0) {
    return 'Shop chưa cập nhật danh mục sản phẩm. Bạn có thể hỏi mình tìm sản phẩm theo tên nhé.';
  }
  const names = categories.slice(0, 12).map((category) => `• ${category.name}`).join('\n');
  return `Shop hiện có các danh mục chính:\n${names}\nBạn muốn xem sản phẩm ở mục nào?`;
};

const answerStoreInfo = async (message) => {
  const stores = await Store.find({}).sort({ createdAt: 1 }).select('name address phone').lean();
  if (!stores || stores.length === 0) {
    return 'Shop chưa cập nhật thông tin cửa hàng. Bạn để lại câu hỏi, shop sẽ phản hồi sớm nhé.';
  }
  const lines = stores.slice(0, 5).map((store) => {
    const phone = store.phone ? ` - ĐT: ${store.phone}` : '';
    return `• **${store.name}**: ${store.address}${phone}`;
  });
  const asksHours = /(mo cua|gio lam|gio mo|may gio|dong cua)/.test(normalizeText(message));
  const hoursNote = asksHours
    ? '\nShop chưa cập nhật giờ mở cửa cố định; bạn gọi số điện thoại cửa hàng để kiểm tra trước khi đến nhé.'
    : '';
  return `Shop có ${stores.length} cửa hàng:\n${lines.join('\n')}${hoursNote}`;
};

const answerReturn = async (user, message) => {
  const text = normalizeText(message);
  const guide = 'Shop tiếp nhận yêu cầu trả hàng cho đơn **đã giao**, chưa hoàn tiền và chưa có yêu cầu trả hàng trước đó. Bạn vào “Đơn hàng của tôi” → chọn đơn → “Trả hàng”, nhập lý do và gửi yêu cầu nhé.';
  const asksExchange = /(doi size|doi mau|doi hang|doi lai|doi duoc khong|doi san pham)/.test(text);
  const asksStatus = /(kiem tra|trang thai|yeu cau|don tra|tien do|lan tra|gan nhat|cua toi)/.test(text);
  if (asksExchange && !asksStatus) {
    return `Website hiện chưa có chức năng đổi size/màu trực tiếp trên đơn. Với đơn **đã giao**, bạn có thể gửi yêu cầu trả hàng trong “Đơn hàng của tôi” → chọn đơn → “Trả hàng” rồi đặt lại lựa chọn mới nếu còn hàng, hoặc liên hệ shop để được hỗ trợ đổi. ${guide}`;
  }
  if (!asksStatus) return guide;
  if (!user) return 'Vui lòng đăng nhập để kiểm tra yêu cầu trả hàng của bạn nhé.';
  const request = await ReturnRequest.findOne({ user: user._id }).sort({ createdAt: -1 }).lean();
  if (!request) return `Bạn chưa có yêu cầu trả hàng nào. ${guide}`;
  const status = RETURN_STATUS_LABELS[request.status] || request.status;
  const note = request.adminNote ? ` Ghi chú từ shop: “${request.adminNote}”.` : '';
  return `Yêu cầu trả hàng gần nhất của bạn **${status}**.${note}`;
};

const answerPayment = (message) => {
  const text = normalizeText(message);
  const mentionsMomo = /\bmomo\b/.test(text);
  const mentionsCod = /\bcod\b/.test(text) || /nhan hang/.test(text);
  const otherMethod = /(vnpay|chuyen khoan|tra gop|the tin dung|the atm|the ngan hang)/.test(text);
  const note = otherMethod ? ' Hiện shop chỉ hỗ trợ COD và MoMo, chưa hỗ trợ các hình thức khác.' : '';
  if (mentionsMomo && !mentionsCod) {
    return `Shop hỗ trợ thanh toán online qua **Ví MoMo** ở bước thanh toán.${note}`;
  }
  if (mentionsCod && !mentionsMomo) {
    return `Shop hỗ trợ **Thanh toán khi nhận hàng (COD)**: bạn kiểm tra và thanh toán trực tiếp khi nhận hàng.${note}`;
  }
  return `Shop hiện hỗ trợ 2 hình thức thanh toán: **Thanh toán khi nhận hàng (COD)** và **Ví MoMo**. Bạn chọn hình thức phù hợp ở bước thanh toán nhé!${note}`;
};

const answerPromotions = async () => {
  const now = new Date();
  const [saleProducts, campaigns] = await Promise.all([
    Product.find({ discount: { $gt: 0 } })
      .sort({ discount: -1, createdAt: -1 })
      .limit(3)
      .select(PRODUCT_FIELDS)
      .lean(),
    Campaign.find({ isActive: true, startAt: { $lte: now }, endAt: { $gte: now } })
      .sort({ endAt: 1 })
      .limit(3)
      .select('name title endAt')
      .lean(),
  ]);
  const { cards } = await fetchProductData(saleProducts || []);
  const lines = [];
  if ((campaigns || []).length > 0) {
    const names = campaigns.map((campaign) => {
      const end = campaign.endAt ? ` (đến ${new Date(campaign.endAt).toLocaleDateString('vi-VN')})` : '';
      return `**${campaign.title || campaign.name}**${end}`;
    });
    lines.push(`Chương trình đang diễn ra: ${names.join('; ')}.`);
  }
  if (cards.length > 0) {
    lines.push('Sản phẩm đang giảm giá nổi bật:');
  }
  if (lines.length === 0) {
    return 'Hiện shop chưa có chương trình khuyến mãi nào. Bạn quay lại sau nhé!';
  }
  return { reply: lines.join('\n'), products: cards };
};

const OUTFIT_TOPS = ['polo', 'so mi', 'thun', 'khoac', 'hoodie', 'ao len', 'ao vest', 'ao dai', 'ao'];
const OUTFIT_BOTTOMS = ['quan', 'chan vay', 'vay'];

const answerOutfit = async (message) => {
  const keyword = extractProductKeyword(message);
  const gender = extractGender(message);
  let targets;
  let anchorLabel = '';
  if (OUTFIT_TOPS.includes(keyword)) {
    targets = [...OUTFIT_BOTTOMS, 'giay', 'phu kien'];
    anchorLabel = KEYWORD_LABELS[keyword] || 'áo';
  } else if (OUTFIT_BOTTOMS.includes(keyword)) {
    targets = ['polo', 'so mi', 'thun', 'khoac', 'giay'];
    anchorLabel = KEYWORD_LABELS[keyword] || 'quần/váy';
  } else {
    targets = ['polo', 'thun', 'quan', 'vay', 'giay'];
  }
  const { entries } = await findProductsByKeywords(targets, { gender, limit: 12 });
  const seen = new Set();
  const products = [];
  for (const entry of entries) {
    const id = String(entry.product._id);
    if (seen.has(id) || entry.totalStock <= 0) continue;
    seen.add(id);
    products.push(entry.card);
    if (products.length >= 3) break;
  }
  if (products.length === 0) {
    const genderLabel = gender ? ` cho ${GENDER_LABELS[gender]}` : '';
    return `Shop chưa có món phù hợp để phối cùng ${anchorLabel || 'trang phục'}${genderLabel}. Bạn thử hỏi mình tìm sản phẩm theo mục khác nhé.`;
  }
  const intro = keyword
    ? `Dạ, với ${anchorLabel} bạn có thể phối cùng những món đang bán tại shop:`
    : 'Dạ, shop gợi ý một số món dễ phối đồ đang bán tại shop:';
  return { reply: intro, products };
};

const answerCombo = async (message) => {
  const gender = extractGender(message);
  const { entries } = await findProductsByKeywords(['combo', 'set', 'do bo'], { gender, limit: 12 });
  const matched = entries.filter((entry) => /(combo|\bset\b|\bbo do\b|tron bo)/.test(normalizeText(entry.product.name)));
  if (matched.length === 0) {
    return 'Hiện shop chưa có set/combo đóng gói sẵn. Bạn có thể mua rời từng món (áo, quần, phụ kiện) và hỏi mình “phối đồ giúp mình” để chọn bộ phù hợp nhé.';
  }
  const selected = matched.slice(0, 3).map((entry) => entry.card);
  return { reply: `Dạ, shop hiện có ${selected.length} set/combo sẵn bạn tham khảo:`, products: selected };
};

const OCCASION_RULES = [
  { pattern: /(tre em|tre nho|kids|em be|con nho|cho be)/, label: 'trẻ em', keywords: [], gender: 'Kids' },
  { pattern: /(trung nien|cho me|cho ba|cho ong|cho bo|nguoi lon tuoi)/, label: 'người lớn tuổi', keywords: ['ao dai', 'so mi', 'ao vest', 'vay', 'quan'] },
  { pattern: /(dam cuoi|di tiec|du tiec|su kien)/, label: 'đi tiệc/đám cưới', keywords: ['vay', 'ao dai', 'ao vest', 'so mi'] },
  { pattern: /(di lam|cong so|van phong)/, label: 'đi làm/công sở', keywords: ['so mi', 'polo', 'quan', 'chan vay', 'ao vest'] },
  { pattern: /(the thao|gym|tap luyen|chay bo)/, label: 'thể thao', keywords: ['thun', 'quan', 'hoodie', 'giay'] },
  { pattern: /(mua dong|lanh)/, label: 'mùa đông', keywords: ['khoac', 'ao len', 'hoodie'] },
  { pattern: /(mua he|nong)/, label: 'mùa hè', keywords: ['thun', 'polo', 'so mi', 'vay'] },
  { pattern: /(di bien|du lich|di phuot)/, label: 'đi biển/du lịch', keywords: ['vay', 'thun', 'quan', 'khoac'] },
  { pattern: /(mac nha|di ngu)/, label: 'mặc nhà', keywords: ['do ngu', 'thun', 'quan'] },
  { pattern: /(\btet\b|le hoi)/, label: 'Tết/lễ hội', keywords: ['ao dai', 'ao vest', 'vay'] },
  { pattern: /(di choi|dao pho|hen ho|cafe|di hoc)/, label: 'đi chơi/đi học', keywords: ['thun', 'polo', 'quan', 'vay', 'chan vay'] },
];

const answerOccasion = async (message) => {
  const text = normalizeText(message);
  const rule = OCCASION_RULES.find((item) => item.pattern.test(text));
  const ownKeyword = extractProductKeyword(message);
  const keywords = ownKeyword ? [ownKeyword] : (rule?.keywords || ['polo', 'thun', 'quan', 'vay']);
  const gender = rule?.gender
    || extractGender(message)
    || (/cho me|cho ba/.test(text) ? 'Women' : /cho bo|cho ong/.test(text) ? 'Men' : '');
  const label = rule?.label || 'nhu cầu của bạn';
  const { entries } = await findProductsByKeywords(keywords, { gender, limit: 12 });
  const seen = new Set();
  const products = [];
  for (const entry of entries) {
    const id = String(entry.product._id);
    if (seen.has(id) || entry.totalStock <= 0) continue;
    seen.add(id);
    products.push(entry.card);
    if (products.length >= 3) break;
  }
  if (products.length === 0) {
    const genderLabel = gender && gender !== 'Kids' ? ` cho ${GENDER_LABELS[gender]}` : '';
    return `Shop chưa có sản phẩm phù hợp cho ${label}${genderLabel}. Bạn thử hỏi mình tìm theo tên sản phẩm hoặc xem danh mục của shop nhé.`;
  }
  return { reply: `Dạ, shop gợi ý một số sản phẩm phù hợp cho ${label}:`, products };
};

const answerFitAdvice = async (message) => {
  const { tokens, products } = await findMatchingProducts(message);
  if (tokens.length === 0) {
    return 'Bạn đang hỏi form của sản phẩm nào? Bạn gửi tên mẫu (ví dụ: Áo Polo Coolmate) nhé.';
  }
  if (products.length === 0) {
    const keyword = extractProductKeyword(message);
    if (keyword) return buildMissingProductReply(keyword);
    return 'Bạn đang hỏi form của sản phẩm nào? Bạn gửi tên mẫu (ví dụ: Áo Polo Coolmate) nhé.';
  }
  const { info } = await fetchProductData([products[0]]);
  const data = info.get(String(products[0]._id));
  const description = String(data.product.description || '').replace(/\s+/g, ' ').trim();
  const text = normalizeText(message);
  const relevant = description
    ? description.split(/[.\n]/).map((part) => part.trim()).find((part) => /(form|dang|rong|chat|vai|co gian|nhan|size|om|suong|regular|slim|oversize|co ton)/.test(normalizeText(part)))
    : '';
  const sizes = [...new Set((data.inventories || []).filter((inventory) => inventoryStock(inventory) > 0).map((inventory) => inventory.attributes?.size).filter(Boolean))];
  const parts = [];
  if (relevant) {
    parts.push(`Dạ, **${data.product.name}**: ${relevant}.`);
  } else if (description) {
    parts.push(`Dạ, **${data.product.name}** có mô tả: ${description.slice(0, 200)}${description.length > 200 ? '…' : ''}`);
  } else {
    parts.push(`Shop chưa ghi rõ form/chất liệu cho **${data.product.name}** trong mô tả sản phẩm.`);
  }
  if (sizes.length) parts.push(`Size còn hàng: ${sizes.join(', ')}.`);
  if (!relevant) {
    if (/(vua|rong|chat|form|so rong|so chat)/.test(text)) {
      parts.push('Bạn cho mình chiều cao, cân nặng hoặc số đo để mình tư vấn size dễ mặc hơn nhé.');
    } else {
      parts.push('Bạn liên hệ shop để xác nhận form/chất liệu trước khi đặt nhé.');
    }
  }
  return { reply: parts.join(' '), products: [data.card] };
};

const answerHowToOrder = () => 'Để đặt hàng: 1) Chọn sản phẩm, màu và size rồi bấm “Thêm vào giỏ hàng”; 2) Vào giỏ hàng kiểm tra số lượng; 3) Nhập thông tin giao hàng, chọn thanh toán COD hoặc MoMo và áp mã giảm giá nếu có; 4) Bấm đặt hàng và theo dõi trong “Đơn hàng của tôi”. Bạn cần mình tìm mẫu nào không?';

const answerBargain = () => 'Dạ, shop niêm yết giá sản phẩm trên website và mình chưa thể tự giảm thêm. Bạn tham khảo các chương trình khuyến mãi hoặc mã giảm giá đang có ở bước thanh toán nhé!';

const answerFaqSupport = async (message) => {
  const text = normalizeText(message);
  if (/(hoa don|\bvat\b)/.test(text)) {
    return `Shop chưa cập nhật chính sách xuất hóa đơn VAT trên website. ${await contactHint()}`;
  }
  if (/(mua si|ban si|ban buon|si le)/.test(text)) {
    return `Shop chưa niêm yết chính sách bán sỉ trên website. ${await contactHint()}`;
  }
  if (/(giat ui|giat may|giat tay|bao quan)/.test(text)) {
    return 'Shop chưa có hướng dẫn giặt ủi riêng trên website. Bạn xem nhãn trên sản phẩm hoặc gửi tên mẫu để shop kiểm tra mô tả nhé.';
  }
  if (/(quoc te|nuoc ngoai)/.test(text)) {
    return `Shop chưa cập nhật phương thức giao hàng quốc tế trên website. ${await contactHint()}`;
  }
  if (/(hop qua|goi qua|dong goi qua)/.test(text)) {
    return `Shop chưa cập nhật dịch vụ gói/hộp quà trên website. ${await contactHint()}`;
  }
  if (/(thu do|mac thu|try on|kiem hang|dong kiem|xem hang truoc)/.test(text)) {
    return `Shop chưa cập nhật chính sách thử/đồng kiểm hàng trên website. Với đơn COD bạn thanh toán khi nhận hàng; ${await contactHint()}`;
  }
  return `Bạn cho mình hỏi cụ thể hơn nhé. ${await contactHint()}`;
};

const handleAssistantChat = async (req, res) => {
  try {
    const message = String(req.body?.message || '').trim().slice(0, 500);
    const sessionId = String(req.body?.sessionId || '').trim().slice(0, 100) || crypto.randomUUID();
    if (!message) {
      return res.status(400).json({ reply: 'Bạn vui lòng nhập tin nhắn.', products: [], sessionId });
    }

    const intent = detectIntent(message);
    let reply = '';
    let products = [];
    const applyResult = (result) => {
      if (typeof result === 'string') {
        reply = result;
      } else {
        reply = result.reply;
        products = result.products || [];
      }
    };

    switch (intent) {
      case 'greeting':
        reply = 'Xin chào! Mình là trợ lý ảo của shop. Bạn có thể nhờ mình tìm sản phẩm theo nhu cầu (đi làm, đi tiệc, trẻ em), tư vấn size, phối đồ, kiểm tra tồn kho, đơn hàng, mã giảm giá, phí giao hàng và thông tin cửa hàng. Bạn cần hỗ trợ gì không?';
        break;
      case 'thanks':
        reply = 'Dạ, không có gì ạ! Nếu cần tư vấn thêm về sản phẩm, size hay đơn hàng, bạn cứ nhắn mình nhé.';
        break;
      case 'goodbye':
        reply = 'Dạ, cảm ơn bạn đã ghé shop! Hẹn gặp lại bạn lần sau nhé.';
        break;
      case 'consult_size':
        reply = answerSize(message);
        break;
      case 'check_order_status':
        reply = await answerOrder(req.user, message);
        break;
      case 'cancel_order':
        reply = await answerCancelOrder(req.user, message);
        break;
      case 'edit_order':
        reply = await answerEditOrder(req.user, message);
        break;
      case 'check_stock':
        applyResult(await answerStock(message));
        break;
      case 'product_detail':
        applyResult(await answerProductDetail(message));
        break;
      case 'fit_advice':
        applyResult(await answerFitAdvice(message));
        break;
      case 'check_coupon':
        reply = await answerCoupons(req.user, message);
        break;
      case 'check_promotion':
        applyResult(await answerPromotions());
        break;
      case 'policy_shipping':
        reply = await answerShipping(message);
        break;
      case 'policy_return':
        reply = await answerReturn(req.user, message);
        break;
      case 'payment':
        reply = answerPayment(message);
        break;
      case 'new_arrivals':
        applyResult(await answerNewArrivals(message));
        break;
      case 'best_sellers':
        applyResult(await answerBestSellers(message));
        break;
      case 'list_categories':
        reply = await answerCategories();
        break;
      case 'store_info':
        reply = await answerStoreInfo(message);
        break;
      case 'outfit_suggestion':
        applyResult(await answerOutfit(message));
        break;
      case 'combo_suggestion':
        applyResult(await answerCombo(message));
        break;
      case 'occasion_suggestion':
        applyResult(await answerOccasion(message));
        break;
      case 'how_to_order':
        reply = answerHowToOrder();
        break;
      case 'bargain':
        reply = answerBargain();
        break;
      case 'faq_support':
        reply = await answerFaqSupport(message);
        break;
      case 'recommend_product':
        applyResult(await recommendProducts(message));
        break;
      default:
        reply = 'Mình chưa hiểu ý bạn lắm. Bạn có thể thử hỏi:\n• Có sản phẩm nào mới không?\n• Sốp còn bán vớ không?\n• Áo polo có size M không?\n• Áo sơ mi mặc với quần gì đẹp?\n• Có set đồ công sở không?\n• Ship về Hà Nội bao nhiêu?\n• Tư vấn size (cao 1m70 nặng 60kg)\n• Kiểm tra đơn hàng / Mã giảm giá';
        break;
    }

    return res.json({ reply, products, sessionId, source: 'internal' });
  } catch (error) {
    console.error('Chatbot assistant error:', error);
    return res.status(500).json({ reply: 'Hệ thống đang bận, bạn thử lại sau nhé!', products: [] });
  }
};

module.exports = { handleAssistantChat };
