const mongoose = require('mongoose');

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'store' },
    shippingFee: { type: Number, default: 30000, min: 0 },
    freeShippingThreshold: { type: Number, default: 0, min: 0 },
    // Phí ship theo tỉnh/thành; không khớp thì dùng shippingFee mặc định.
    shippingRates: [
      {
        region: { type: String, required: true, trim: true, maxlength: 100 },
        fee: { type: Number, required: true, min: 0, max: 1000000 },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Setting', settingSchema);
