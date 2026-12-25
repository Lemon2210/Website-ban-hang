const mongoose = require('mongoose');

// Lịch sử biến động tồn kho theo từng cửa hàng / biến thể.
const inventoryLogSchema = new mongoose.Schema(
  {
    inventory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Inventory',
      required: true,
      index: true,
    },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store' },
    sku: { type: String, default: '', trim: true },
    delta: { type: Number, required: true }, // âm = trừ kho, dương = hoàn/nhập kho
    reason: { type: String, default: 'adjust', trim: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, default: '', trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

inventoryLogSchema.index({ createdAt: -1 });
inventoryLogSchema.index({ order: 1 });
inventoryLogSchema.index({ product: 1 });

module.exports = mongoose.model('InventoryLog', inventoryLogSchema);
