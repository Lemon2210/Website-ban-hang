/*
 * Tạo sẵn 2 chiến dịch mẫu: Noel 2026 và Tết 2027.
 * Chạy: npm run seed:campaigns
 * Có thể chạy lại nhiều lần; chiến dịch đã tồn tại được giữ nguyên,
 * riêng chiến dịch thiếu sản phẩm nổi bật (< 4) sẽ được bổ sung cho đủ lưới.
 */
const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const Campaign = require('./models/Campaign');
const Product = require('./models/Product');

const MIN_CAMPAIGN_PRODUCTS = 4;
const DEFAULT_CAMPAIGN_PRODUCTS = 8;

// Noel ưu tiên hàng giảm giá, sau đó bù thêm hàng mới để đủ lưới nổi bật
const pickProducts = (theme, saleProducts, latestProducts) => {
  if (theme !== 'noel') {
    return latestProducts.slice(0, DEFAULT_CAMPAIGN_PRODUCTS).map((product) => product._id);
  }
  const picked = saleProducts.slice(0, DEFAULT_CAMPAIGN_PRODUCTS).map((product) => product._id);
  const pickedIds = new Set(picked.map(String));
  for (const product of latestProducts) {
    if (picked.length >= MIN_CAMPAIGN_PRODUCTS) break;
    if (!pickedIds.has(String(product._id))) {
      picked.push(product._id);
      pickedIds.add(String(product._id));
    }
  }
  return picked;
};

const presets = [
  {
    name: 'Noel 2026',
    theme: 'noel',
    title: 'Giáng Sinh Ấm Áp Cùng LEMON FASHION',
    subtitle: 'Bộ sưu tập mùa lễ hội với ưu đãi giới hạn – chọn món quà thật ý nghĩa cho người thương.',
    announcement: '🎄 Chào Giáng Sinh! Giảm giá đặc biệt đến hết 31/12/2026.',
    ctaText: 'Khám phá ưu đãi Noel',
    ctaLink: '/search?sale=true',
    bannerImageUrl: '',
    startAt: new Date('2026-12-01T00:00:00+07:00'),
    endAt: new Date('2026-12-31T23:59:59+07:00'),
    isActive: true,
    showCountdown: true,
  },
  {
    name: 'Tết 2027',
    theme: 'tet',
    title: 'Tết Đinh Mùi 2027 – Khởi Đầu Rạng Rỡ',
    subtitle: 'Diện trang phục mới đón xuân sang, sẵn sàng cho những lời chúc và khoảnh khắc đoàn viên.',
    announcement: '🧧 Chào Xuân Đinh Mùi 2027! Ưu đãi Tết dành cho bạn đến hết 21/02/2027.',
    ctaText: 'Sắm đồ đón Tết',
    ctaLink: '/search',
    bannerImageUrl: '',
    startAt: new Date('2027-01-15T00:00:00+07:00'),
    endAt: new Date('2027-02-21T23:59:59+07:00'),
    isActive: true,
    showCountdown: true,
  },
];

(async () => {
  try {
    if (!process.env.MONGODB_URI) throw new Error('Thiếu MONGODB_URI trong .env');
    await mongoose.connect(process.env.MONGODB_URI);

    const saleProducts = await Product.find({ discount: { $gt: 0 } }).sort({ createdAt: -1 }).limit(8).select('_id');
    const latestProducts = await Product.find({}).sort({ createdAt: -1 }).limit(8).select('_id');

    for (const preset of presets) {
      const existing = await Campaign.findOne({ name: preset.name });
      if (existing) {
        const currentProducts = existing.products || [];
        if (currentProducts.length >= MIN_CAMPAIGN_PRODUCTS) {
          console.log(`Đã có chiến dịch "${preset.name}", bỏ qua.`);
          continue;
        }
        const currentIds = new Set(currentProducts.map(String));
        const extra = latestProducts
          .filter((product) => !currentIds.has(String(product._id)))
          .slice(0, MIN_CAMPAIGN_PRODUCTS - currentProducts.length)
          .map((product) => product._id);
        existing.products = [...currentProducts, ...extra];
        await existing.save();
        console.log(`Đã bổ sung sản phẩm nổi bật cho chiến dịch "${preset.name}" (${existing.products.length} sản phẩm).`);
        continue;
      }
      const products = pickProducts(preset.theme, saleProducts, latestProducts);
      await Campaign.create({ ...preset, products });
      console.log(`Đã tạo chiến dịch "${preset.name}" (${preset.theme}).`);
    }
  } catch (error) {
    console.error('Lỗi tạo chiến dịch mẫu:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
