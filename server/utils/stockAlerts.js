const StockAlert = require('../models/StockAlert');
const Inventory = require('../models/Inventory');
const Notification = require('../models/Notification');
const { getTotalStock } = require('./pricing');
const { enqueueMail, buildClientUrl } = require('./mail');

const notifyBackInStock = async (productId) => {
  try {
    const alerts = await StockAlert.find({ product: productId, notifiedAt: null })
      .populate('user', 'name email')
      .lean();
    if (alerts.length === 0) return 0;

    const inventories = await Inventory.find({ product: productId }).select('sku stock').lean();
    const inStockSkus = new Set(
      inventories
        .filter((inventory) => getTotalStock(inventory) > 0)
        .map((inventory) => String(inventory.sku).toUpperCase())
    );

    const eligible = alerts.filter((alert) => inStockSkus.has(String(alert.sku).toUpperCase()));
    if (eligible.length === 0) return 0;

    const notifications = eligible.map((alert) => ({
      user: alert.user?._id || alert.user,
      title: 'Sản phẩm bạn chờ đã có hàng',
      message: `Biến thể ${alert.sku} đã có hàng trở lại tại LEMON FASHION.`,
      type: 'stock',
      link: `/product/${productId}`,
    }));
    try {
      await Notification.insertMany(notifications, { ordered: false });
    } catch (error) {
      console.error('Không thể tạo thông báo có hàng:', error.message);
    }

    const link = `/product/${productId}`;
    const productUrl = buildClientUrl(link);
    for (const alert of eligible) {
      const email = alert.email || alert.user?.email;
      if (!email) continue;
      enqueueMail({
        to: email,
        subject: 'LEMON FASHION - Sản phẩm bạn chờ đã có hàng',
        text: [
          `Xin chào ${alert.user?.name || 'bạn'},`,
          '',
          `Sản phẩm bạn đăng ký nhận thông báo (${alert.sku}) đã có hàng trở lại.`,
          `Xem sản phẩm: ${productUrl}`,
          '',
          'LEMON FASHION',
        ].join('\n'),
      });
    }

    await StockAlert.updateMany(
      { _id: { $in: eligible.map((alert) => alert._id) }, notifiedAt: null },
      { $set: { notifiedAt: new Date() } }
    );
    return eligible.length;
  } catch (error) {
    console.error('Không thể xử lý thông báo có hàng:', error.message);
    return 0;
  }
};

module.exports = { notifyBackInStock };
