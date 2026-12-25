const ProductImportPreview = require('../models/ProductImportPreview');
const Product = require('../models/Product');
const { scrapeSources } = require('../utils/productImportPreview');
const { importPreview } = require('../utils/productImport');

const productPageUrl = (url) => url.split(/[?#]/, 1)[0].replace(/\/+$/, '');

const findPendingPreviews = async () => {
  const previews = await ProductImportPreview.find({}).sort({ collectedAt: -1 }).lean();
  if (!previews.length) return previews;
  const urls = await Product.distinct('importSource.url', { 'importSource.url': { $type: 'string' } });
  const importedUrls = new Set(urls.map(productPageUrl));
  return previews.filter((preview) => !importedUrls.has(productPageUrl(preview.sourceUrl)));
};

const getProductImportPreviews = async (req, res) => {
  try {
    const previews = await findPendingPreviews();
    res.json({ previews });
  } catch (error) {
    console.error('Lỗi lấy kho preview nhập sản phẩm:', error.message);
    res.status(500).json({ message: 'Không thể tải kho preview.' });
  }
};

const refreshProductImportPreviews = async (req, res) => {
  try {
    await scrapeSources();
    await ProductImportPreview.deleteMany({
      $or: [
        { name: 'YODY' },
        { name: /\.webp$/i },
        { variants: { $elemMatch: { color: /spinner|svg|^ns$|^\d+$/i } } },
      ],
    });
    const previews = await findPendingPreviews();
    res.json({ message: `Có ${previews.length} sản phẩm đang chờ duyệt.`, previews });
  } catch (error) {
    console.error('Lỗi thu thập sản phẩm:', error.message);
    res.status(502).json({ message: 'Không thể thu thập dữ liệu từ nguồn. Vui lòng thử lại sau.' });
  }
};

const importProductPreview = async (req, res) => {
  try {
    const product = await importPreview(req.params.id, req.user._id);
    await ProductImportPreview.deleteOne({ _id: req.params.id });
    res.status(201).json({ message: 'Đã nhập sản phẩm vào catalog với tồn kho ban đầu bằng 0.', product });
  } catch (error) {
    res.status(error.message.includes('SKU đã tồn tại') ? 409 : 400).json({ message: error.message });
  }
};

const importAllProductPreviews = async (req, res) => {
  const previews = await findPendingPreviews();
  const results = await Promise.all(previews.map(async ({ _id }) => {
    try {
      await importPreview(_id, req.user._id);
      await ProductImportPreview.deleteOne({ _id });
      return { id: _id, imported: true };
    } catch (error) {
      return { id: _id, imported: false, message: error.message };
    }
  }));
  const failed = results.filter((item) => !item.imported);
  res.status(failed.length === results.length && results.length ? 400 : 201).json({
    message: `Đã nhập ${results.length - failed.length}/${results.length} sản phẩm vào catalog.`,
    failed,
  });
};

module.exports = { getProductImportPreviews, refreshProductImportPreviews, importProductPreview, importAllProductPreviews };
