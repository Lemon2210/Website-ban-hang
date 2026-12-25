const mongoose = require('mongoose');

const couponSchema = new mongoose.Schema({
  code: { 
    type: String, 
    required: true, 
    unique: true, 
    uppercase: true, // Tự động viết hoa (ví dụ: sale50 -> SALE50)
    trim: true 
  },
  type: { 
    type: String, 
    enum: ['percent', 'fixed'], // 'percent': giảm %, 'fixed': giảm số tiền cụ thể
    required: true 
  },
  value: { 
    type: Number, 
    required: true 
  },
  minOrderValue: { // Đơn hàng tối thiểu để áp dụng
    type: Number, 
    default: 0 
  },
  expirationDate: { // Ngày hết hạn
    type: Date, 
    required: true 
  },
  isActive: { 
    type: Boolean, 
    default: true 
  },
  // Giới hạn lượt dùng: null = không giới hạn.
  usageLimit: { type: Number, default: null, min: 1 },
  perUserLimit: { type: Number, default: null, min: 1 },
  usedCount: { type: Number, default: 0, min: 0 },
  usedBy: [
    {
      user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      count: { type: Number, default: 0, min: 0 },
    },
  ],
  // Áp dụng theo danh mục / sản phẩm (rỗng = áp dụng toàn bộ).
  applicableCategories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Category' }],
  applicableProducts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
}, { timestamps: true });

couponSchema.index({ isActive: 1, expirationDate: 1 });
couponSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Coupon', couponSchema);