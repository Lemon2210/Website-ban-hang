const mongoose = require('mongoose');

const variantSchema = new mongoose.Schema({
  sku: String,
  color: String,
  size: String,
  price: Number,
}, { _id: false });

const productImportPreviewSchema = new mongoose.Schema({
  source: { type: String, enum: ['Coolmate', 'Yody'], required: true },
  sourceUrl: { type: String, required: true },
  name: { type: String, required: true },
  description: String,
  referencePrice: Number,
  categoryName: String,
  subCategoryName: String,
  brandName: String,
  gender: { type: String, default: 'Men' },
  imageUrl: String,
  variants: [variantSchema],
  skuStatus: { type: String, enum: ['ready', 'missing-data'], required: true },
  missingSkuFields: [String],
  collectedAt: { type: Date, default: Date.now },
}, { timestamps: true });

productImportPreviewSchema.index({ source: 1, sourceUrl: 1 }, { unique: true });
productImportPreviewSchema.index({ collectedAt: -1 });

module.exports = mongoose.model('ProductImportPreview', productImportPreviewSchema);
