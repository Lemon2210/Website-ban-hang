const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: 'User',
  },
  name: { type: String, required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  verifiedPurchase: { type: Boolean, default: false },
  
  // --- SỬA ĐỔI Ở ĐÂY ---
  // Đổi required: true thành false (không bắt buộc)
  comment: { type: String, required: false }, 
  images: { type: [String], default: [] },
  isHidden: { type: Boolean, default: false },
  // --------------------
  
  product: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: 'Product',
  },
  order: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: 'Order',
  }
}, { timestamps: true });

reviewSchema.index({ user: 1, product: 1, order: 1 }, { unique: true });
reviewSchema.index({ product: 1, isHidden: 1, createdAt: -1 });
reviewSchema.index({ order: 1 });
reviewSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Review', reviewSchema);