const mongoose = require('mongoose');

const orderSchema = mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: 'User',
    },
    orderItems: [
      {
        name: { type: String, required: true },
        quantity: { type: Number, required: true },
        imageUrl: { type: String, required: true },
        price: { type: Number, required: true },
        inventory: {
          type: mongoose.Schema.Types.ObjectId,
          required: true,
          ref: 'Inventory',
        },
        // Phân bổ tồn kho đã trừ theo từng cửa hàng để hoàn kho đúng chỗ.
        stockDeductions: [
          {
            store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true },
            quantity: { type: Number, required: true, min: 1 },
          },
        ],
      },
    ],
    shippingAddress: {
      fullName: { type: String, required: true },
      address: { type: String, required: true },
      city: { type: String, required: true },
      phone: { type: String, required: true },
    },
    note: { type: String, default: '', trim: true, maxlength: 500 },
    paymentMethod: {
      type: String,
      required: true, // 'COD' hoặc 'MOMO'
    },
    // --- CẬP NHẬT: QUẢN LÝ TRẠNG THÁI THANH TOÁN ĐỘC LẬP ---
    paymentStatus: {
        type: String,
        required: true,
        default: 'Unpaid',
        enum: ['Unpaid', 'Paid', 'Refunded', 'Failed'] // Chưa thanh toán, Đã TT, Hoàn tiền, Lỗi
    },
    // -------------------------------------------------------
    couponCode: { type: String, default: null },
    stockRestoredAt: { type: Date, default: null },
    couponReleasedAt: { type: Date, default: null },
    itemsPrice: { type: Number, default: 0 },
    shippingPrice: { type: Number, default: 30000 },
    discountAmount: { type: Number, default: 0 },
    totalPrice: {
      type: Number,
      required: true,
      default: 0.0,
    },
    // Trạng thái vận đơn (Độc lập với thanh toán)
    status: {
      type: String,
      required: true,
      default: 'Pending',
      enum: ['Pending', 'Processing', 'Shipping', 'Delivered', 'Cancelled'], 
    },
    statusHistory: [
      {
        status: {
          type: String,
          enum: ['Pending', 'Processing', 'Shipping', 'Delivered', 'Cancelled'],
          required: true,
        },
        changedAt: { type: Date, default: Date.now },
      },
    ],
  },
  {
    timestamps: true,
  }
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ couponCode: 1 });
orderSchema.index({ 'orderItems.inventory': 1 });

module.exports = mongoose.model('Order', orderSchema);