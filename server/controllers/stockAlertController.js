const Inventory = require('../models/Inventory');
const StockAlert = require('../models/StockAlert');
const { getTotalStock } = require('../utils/pricing');

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

const subscribeStockAlert = async (req, res) => {
  try {
    const { productId, sku } = req.body;
    if (!OBJECT_ID.test(String(productId || '')) || !String(sku || '').trim()) {
      return res.status(400).json({ message: 'Thông tin sản phẩm không hợp lệ.' });
    }
    const inventory = await Inventory.findOne({ product: productId, sku: String(sku).trim().toUpperCase() });
    if (!inventory) {
      return res.status(404).json({ message: 'Không tìm thấy biến thể sản phẩm.' });
    }
    if (getTotalStock(inventory) > 0) {
      return res.status(400).json({ message: 'Biến thể này đang còn hàng.' });
    }

    await StockAlert.findOneAndUpdate(
      { user: req.user._id, product: productId, sku: inventory.sku },
      { $set: { email: req.user.email, notifiedAt: null } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.status(201).json({ message: 'Đã đăng ký nhận thông báo khi có hàng.' });
  } catch (error) {
    console.error('Lỗi đăng ký báo có hàng:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

module.exports = { subscribeStockAlert };
