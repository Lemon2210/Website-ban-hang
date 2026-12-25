const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const cors = require('cors');

// --- 1. CẤU HÌNH VÀ KHỞI TẠO ---
dotenv.config();
const app = express();
app.set('trust proxy', 1);

app.use(express.json({ limit: '2mb' }));

// --- 2. CẤU HÌNH CORS ---
const allowedOrigins = [
  'http://localhost:3000',
  'https://dh52200455.site',
  'https://www.dh52200455.site',
  'https://website-ban-hang-mu.vercel.app',
];

app.use(cors({
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)),
}));


// --- 3. KẾT NỐI MONGODB ---
const dbURI = process.env.MONGODB_URI;
if (!dbURI) {
  console.error('❌ LỖI NGHIÊM TRỌNG: MONGODB_URI không được tìm thấy trong file .env');
  process.exit(1);
}
mongoose
  .connect(dbURI)
  .then(() => {
    console.log(`✅ Đã kết nối thành công tới MongoDB!`);
  })
  .catch((err) => {
    console.error('❌ LỖI KẾT NỐI MONGODB:', err.message);
    process.exit(1);
  });


// --- 4. ĐỊNH NGHĨA ROUTES ---
app.get('/', (req, res) => {
  res.status(200).json({ message: 'API đang chạy!', status: 'success' });
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
});

const Product = require('./models/Product');
const escapeXml = (value) => String(value).replace(/[<>&'"]/g, (char) => ({
  '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;',
}[char]));
const clientUrl = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/$/, '');

app.get('/robots.txt', (req, res) => {
  res.set('Cache-Control', 'public, max-age=86400').type('text/plain').send(`User-agent: *\nAllow: /\nSitemap: ${clientUrl}/sitemap.xml\n`);
});

const SITEMAP_TTL = 10 * 60 * 1000;
let sitemapCache = { xml: '', expiresAt: 0 };

const buildSitemap = async () => {
  const products = await Product.find({}).select('_id updatedAt').sort({ updatedAt: -1 }).limit(5000).lean();
  const urls = [
    `<url><loc>${escapeXml(clientUrl)}/</loc></url>`,
    ...products.map((product) => (
      `<url><loc>${escapeXml(`${clientUrl}/product/${product._id}`)}</loc><lastmod>${new Date(product.updatedAt || Date.now()).toISOString()}</lastmod></url>`
    )),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`;
};

app.get('/sitemap.xml', async (req, res) => {
  try {
    const now = Date.now();
    if (!sitemapCache.xml || sitemapCache.expiresAt <= now) {
      sitemapCache = { xml: await buildSitemap(), expiresAt: now + SITEMAP_TTL };
    }
    res.set('Cache-Control', 'public, max-age=600').type('application/xml').send(sitemapCache.xml);
  } catch (error) {
    res.status(500).type('text/plain').send('Không thể tạo sitemap');
  }
});

const productRoutes = require('./routes/productRoutes');
const authRoutes = require('./routes/authRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const webhookRoutes = require('./routes/webhookRoutes');
const adminRoutes = require('./routes/adminRoutes');
const couponRoutes = require('./routes/couponRoutes'); // <-- 1. IMPORT LẠI
const reviewRoutes = require('./routes/reviewRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const campaignRoutes = require('./routes/campaignRoutes');
const settingRoutes = require('./routes/settingRoutes');

app.use('/api/products', productRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/webhook', webhookRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/coupons', couponRoutes); // <-- 2. SỬ DỤNG LẠI (Đường dẫn là /api/coupons)
app.use('/api/reviews', reviewRoutes);
app.use('/api/payment', paymentRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/settings', settingRoutes);

// --- 5. KHỞI CHẠY SERVER ---
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server đang chạy trên cổng ${PORT}`);
});
