const mongoose = require('mongoose');
const Inventory = require('../models/Inventory');
const InventoryLog = require('../models/InventoryLog');
const Store = require('../models/Store');

// Lập kế hoạch trừ kho từ snapshot tồn kho hiện tại (hàm thuần để test).
const planStockDeduction = (stock = [], quantity) => {
  let remaining = Math.max(0, Math.floor(Number(quantity) || 0));
  if (remaining < 1) return null;
  const plan = [];
  for (const entry of stock || []) {
    if (remaining <= 0) break;
    const available = Math.max(0, Math.floor(Number(entry.quantity) || 0));
    const take = Math.min(available, remaining);
    if (take > 0) {
      plan.push({ store: entry.store?._id || entry.store, quantity: take });
      remaining -= take;
    }
  }
  return remaining > 0 ? null : plan;
};

const writeLog = async ({ inventory, store = null, delta, reason, order = null, actor = null, note = '' }) => {
  try {
    await InventoryLog.create({
      inventory: inventory._id,
      product: inventory.product || null,
      store: store || null,
      sku: inventory.sku || '',
      delta,
      reason,
      order,
      actor,
      note,
    });
  } catch (error) {
    console.error('Không thể ghi lịch sử kho:', error.message);
  }
};

// Trừ kho nguyên tử theo từng store entry bằng điều kiện quantity >= take.
// Rollback phần đã trừ nếu không đủ tồn kho tại thời điểm ghi.
const deductStock = async (inventoryId, quantity, meta = {}) => {
  const wanted = Math.floor(Number(quantity) || 0);
  if (wanted < 1) return { ok: false, message: 'Số lượng không hợp lệ.' };

  const inventory = await Inventory.findById(inventoryId);
  if (!inventory) return { ok: false, message: 'Sản phẩm không tồn tại.' };

  let remaining = wanted;
  const deductions = [];
  for (const entry of inventory.stock || []) {
    if (remaining <= 0) break;
    const storeId = entry.store?._id || entry.store;
    if (!storeId) continue;
    while (remaining > 0) {
      let want = remaining;
      let taken = 0;
      while (want >= 1) {
        const updated = await Inventory.findOneAndUpdate(
          {
            _id: inventoryId,
            stock: { $elemMatch: { store: storeId, quantity: { $gte: want } } },
          },
          { $inc: { 'stock.$.quantity': -want } },
          { new: true }
        );
        if (updated) {
          taken = want;
          break;
        }
        want = Math.floor(want / 2);
      }
      if (!taken) break;
      deductions.push({ store: storeId, quantity: taken });
      remaining -= taken;
    }
  }

  if (remaining > 0) {
    for (const entry of deductions) {
      await Inventory.updateOne(
        { _id: inventoryId, 'stock.store': entry.store },
        { $inc: { 'stock.$.quantity': entry.quantity } }
      );
    }
    return { ok: false, message: 'Sản phẩm không đủ hàng.' };
  }

  for (const entry of deductions) {
    await writeLog({
      inventory,
      store: entry.store,
      delta: -entry.quantity,
      reason: meta.reason || 'order',
      order: meta.order || null,
      actor: meta.actor || null,
      note: meta.note || '',
    });
  }
  return { ok: true, deductions };
};

// Cộng lại tồn kho vào đúng cửa hàng đã trừ; nếu không có store (đơn cũ) thì cộng vào entry đầu tiên.
const restoreStockEntry = async (inventoryId, storeId, quantity, meta = {}) => {
  const qty = Math.floor(Number(quantity) || 0);
  if (qty < 1) return false;
  const inventory = await Inventory.findById(inventoryId);
  if (!inventory) return false;

  let restored = false;
  if (storeId) {
    const result = await Inventory.updateOne(
      { _id: inventoryId, 'stock.store': storeId },
      { $inc: { 'stock.$.quantity': qty } }
    );
    restored = result.matchedCount > 0;
  }
  if (!restored && inventory.stock.length > 0) {
    await Inventory.updateOne({ _id: inventoryId }, { $inc: { 'stock.0.quantity': qty } });
    restored = true;
  }
  if (!restored) {
    const fallbackStore = storeId || (await Store.findOne().select('_id').lean())?._id;
    if (!fallbackStore) return false;
    await Inventory.updateOne(
      { _id: inventoryId },
      { $push: { stock: { store: fallbackStore, quantity: qty } } }
    );
    restored = true;
  }

  await writeLog({
    inventory,
    store: storeId || inventory.stock[0]?.store || null,
    delta: qty,
    reason: meta.reason || 'restore',
    order: meta.order || null,
    actor: meta.actor || null,
    note: meta.note || '',
  });
  return true;
};

module.exports = { planStockDeduction, deductStock, restoreStockEntry, writeLog };
