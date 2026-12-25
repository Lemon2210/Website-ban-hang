const mongoose = require('mongoose');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const Category = require('../models/Category');
const ProductImportPreview = require('../models/ProductImportPreview');

const YEAR = '2026';
const SIZE_PATTERN = /^(XS|S|M|L|XL|XXL|3XL)$/i;
const COLOR_PATTERN = /^(black|white|navy|red|green|gray|grey|beige|brown|đen|trắng|xanh navy|đỏ|xanh lá|xám|be|nâu)$/i;
const colorCode = (color) => String(color || '').trim().toUpperCase().replace(/\s+/g, '-');
const typeCode = (preview) => /polo/i.test(`${preview.name} ${preview.subCategoryName}`) ? 'POLO' : /short|shorts|quần/i.test(`${preview.name} ${preview.subCategoryName}`) ? 'QS' : /khoác|jacket/i.test(`${preview.name} ${preview.subCategoryName}`) ? 'AK' : 'AT';
const modelCode = (preview) => {
  const name = String(preview.name).toLowerCase();
  if (/doctor doom/.test(name) && /supreme big graphic/.test(name)) return 'DDSBG';
  if (/doctor doom/.test(name) && /supreme/.test(name)) return 'DDS';
  if (/doctor doom/.test(name) && /big graphic/.test(name)) return 'DDBG';
  if (/doctor doom/.test(name) && /iron mask/.test(name)) return 'DDIM';
  if (/doctor doom/.test(name) && /multiverse/.test(name)) return 'DDMV';
  if (/doctor doom/.test(name) && /shadow/.test(name)) return 'DDSH';
  if (/doctor doom/.test(name)) return 'DD';
  if (/iron man/.test(name) && /big graphic/.test(name)) return 'IMBG';
  if (/iron man/.test(name)) return 'IM';
  if (/spiderman/.test(name)) return 'SMBG';
  return '';
};
const materialCode = (preview) => {
  const match = String(`${preview.name} ${preview.description || ''}`).match(/cotton|pima|cafe|polyester|linen|modal|aircool/i);
  return match ? match[0].toUpperCase().slice(0, 6) : '';
};
const makeSku = (preview, variant) => `${typeCode(preview)}${modelCode(preview) ? `-${modelCode(preview)}` : ''}-${materialCode(preview)}-${YEAR}-${colorCode(variant.color)}-${String(variant.size).toUpperCase()}`;

const findCategory = async (name, parent) => Category.findOne({ name, ...(parent ? { parent } : { parent: null }) }).select('_id').lean();
const categoryName = (name) => /thun/i.test(name) ? 'Áo Thun' : /polo/i.test(name) ? 'Áo Polo' : /short/i.test(name) ? 'Quần Short' : name;

const importPreview = async (previewId, userId) => {
  if (!mongoose.isValidObjectId(previewId)) throw new Error('Mã preview không hợp lệ.');
  const preview = await ProductImportPreview.findById(previewId).lean();
  if (!preview) throw new Error('Không tìm thấy sản phẩm preview.');
  if (!modelCode(preview) && /Marvel Dark Light/i.test(preview.name)) throw new Error('Không xác định được mã mẫu Marvel.');
  const existing = await Product.findOne({ 'importSource.url': preview.sourceUrl });
  if (existing) return existing;
  if (!materialCode(preview)) throw new Error('Chưa xác định được chất liệu từ nguồn, không thể tạo SKU.');
  const category = await findCategory(/quần/i.test(preview.categoryName) ? 'Quần' : 'Áo');
  if (!category) throw new Error(`Chưa có danh mục chính: ${preview.categoryName}`);
  const subCategory = await findCategory(categoryName(preview.subCategoryName), category._id);
  const variants = [...new Map((preview.variants || [])
    .filter((variant) => COLOR_PATTERN.test(String(variant.color).trim()) && SIZE_PATTERN.test(String(variant.size).trim()))
    .filter((variant) => /^(black|white)$/i.test(String(variant.color).trim()))
    .map((variant) => [`${variant.color}-${variant.size}`, { ...variant, color: String(variant.color).toLowerCase(), size: String(variant.size).toUpperCase() }])).values()];
  if (!variants.length) throw new Error('Preview chưa có biến thể màu/size hợp lệ.');
  const usedSkus = await Inventory.find({ sku: { $in: variants.map((variant) => makeSku(preview, variant)) } }).select('sku').lean();
  if (usedSkus.length) throw new Error(`SKU đã tồn tại: ${usedSkus.map((item) => item.sku).join(', ')}`);
  const product = await Product.create({
    user: userId, name: preview.name, description: preview.description || preview.name,
    image: preview.imageUrl, price: preview.referencePrice || 0, gender: preview.gender || 'Men',
    category: category._id, subCategory: subCategory?._id, variants: variants.map((variant) => ({
      sku: makeSku(preview, variant), price: variant.price || preview.referencePrice || 0, quantity: 0,
      attributes: { color: variant.color, size: variant.size }, imageUrl: preview.imageUrl,
    })), importSource: { name: preview.source, url: preview.sourceUrl, skuYear: YEAR },
  });
  try {
    await Inventory.insertMany(variants.map((variant) => ({
      product: product._id, sku: makeSku(preview, variant), price: variant.price || preview.referencePrice || 0,
      attributes: { color: variant.color, size: variant.size }, imageUrl: preview.imageUrl, stock: [],
    })));
  } catch (error) {
    await Product.deleteOne({ _id: product._id });
    throw error;
  }
  return product;
};

module.exports = { importPreview, YEAR };
