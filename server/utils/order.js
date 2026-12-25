const Inventory = require('../models/Inventory');
const { restoreStockEntry } = require('./inventory');
const { notifyBackInStock } = require('./stockAlerts');

const ORDER_STATUSES = ['Pending', 'Processing', 'Shipping', 'Delivered', 'Cancelled'];

const addStatusHistory = (order, status) => {
  if (!Array.isArray(order.statusHistory)) order.statusHistory = [];
  const last = order.statusHistory[order.statusHistory.length - 1];
  if (!last || last.status !== status) {
    order.statusHistory.push({ status, changedAt: new Date() });
  }
};

const buildCartClaimFilter = (userId, cart = []) => {
  const filter = { _id: userId, cart: { $size: cart.length } };
  cart.forEach((item, index) => {
    filter[`cart.${index}._id`] = item._id;
    filter[`cart.${index}.inventory`] = item.inventory?._id || item.inventory;
    filter[`cart.${index}.quantity`] = item.quantity;
  });
  return filter;
};

// Hoàn kho đúng cửa hàng đã trừ (stockDeductions); đơn cũ không có breakdown thì cộng vào kho đầu tiên.
// Cờ stockRestoredAt đảm bảo mỗi đơn chỉ hoàn kho một lần kể cả khi retry sau lỗi giữa chừng.
const restoreOrderStock = async (order, meta = {}) => {
  if (!order || order.stockRestoredAt) return false;
  const Order = require('../models/Order');
  const productIds = new Set();
  for (const item of order.orderItems || []) {
    if (!item.inventory) continue;
    const deductions = Array.isArray(item.stockDeductions) && item.stockDeductions.length > 0
      ? item.stockDeductions
      : [{ store: null, quantity: item.quantity }];
    for (const entry of deductions) {
      await restoreStockEntry(item.inventory, entry.store || null, entry.quantity, {
        reason: meta.reason || 'cancel',
        order: order._id,
        actor: meta.actor || null,
      });
    }
    const inventory = await Inventory.findById(item.inventory).select('product').lean();
    if (inventory?.product) productIds.add(String(inventory.product));
  }
  const restoredAt = new Date();
  await Order.updateOne(
    { _id: order._id, stockRestoredAt: null },
    { $set: { stockRestoredAt: restoredAt } }
  );
  order.stockRestoredAt = restoredAt;
  for (const productId of productIds) {
    notifyBackInStock(productId).catch(() => {});
  }
  return true;
};

module.exports = { ORDER_STATUSES, addStatusHistory, buildCartClaimFilter, restoreOrderStock };
