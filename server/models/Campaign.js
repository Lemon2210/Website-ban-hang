const mongoose = require('mongoose');

const campaignSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    theme: { type: String, enum: ['default', 'noel', 'tet'], default: 'default' },
    title: { type: String, default: '', trim: true, maxlength: 160 },
    subtitle: { type: String, default: '', trim: true, maxlength: 300 },
    announcement: { type: String, default: '', trim: true, maxlength: 200 },
    ctaText: { type: String, default: '', trim: true, maxlength: 60 },
    ctaLink: { type: String, default: '/search', trim: true, maxlength: 300 },
    bannerImageUrl: { type: String, default: '', trim: true, maxlength: 500 },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    isActive: { type: Boolean, default: true },
    showCountdown: { type: Boolean, default: true },
    products: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
  },
  { timestamps: true }
);

campaignSchema.index({ isActive: 1, startAt: 1, endAt: 1 });

module.exports = mongoose.model('Campaign', campaignSchema);
