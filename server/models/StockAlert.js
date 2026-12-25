const mongoose = require('mongoose');

const stockAlertSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    sku: { type: String, required: true, uppercase: true, trim: true },
    notifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

stockAlertSchema.index({ user: 1, product: 1, sku: 1 }, { unique: true });
stockAlertSchema.index({ product: 1, notifiedAt: 1 });

module.exports = mongoose.model('StockAlert', stockAlertSchema);
