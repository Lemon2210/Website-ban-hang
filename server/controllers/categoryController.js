const Category = require('../models/Category');
const Product = require('../models/Product');

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;
const CACHE_TTL = 60 * 1000;
let categoriesCache = { data: null, expiresAt: 0 };
const clearCategoriesCache = () => {
  categoriesCache = { data: null, expiresAt: 0 };
};

// Tạo danh mục
const createCategory = async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const parent = req.body.parent ? String(req.body.parent).trim() : null;
    if (!name) return res.status(400).json({ message: 'Tên danh mục là bắt buộc.' });
    if (parent) {
      if (!OBJECT_ID.test(parent)) return res.status(400).json({ message: 'Danh mục cha không hợp lệ.' });
      const parentCategory = await Category.findById(parent).populate('parent').lean();
      if (!parentCategory) return res.status(400).json({ message: 'Danh mục cha không tồn tại.' });
      if (parentCategory.parent?.parent) {
        return res.status(400).json({ message: 'Chỉ hỗ trợ tối đa 3 cấp danh mục.' });
      }
    }
    const category = await Category.create({ name, parent: parent || null });
    clearCategoriesCache();
    res.status(201).json(category);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// Lấy tất cả danh mục
const getCategories = async (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=60');
    if (categoriesCache.data && categoriesCache.expiresAt > Date.now()) {
      return res.json(categoriesCache.data);
    }
    const categories = await Category.find().populate('parent').lean();
    categoriesCache = { data: categories, expiresAt: Date.now() + CACHE_TTL };
    return res.json(categories);
  } catch (error) {
    return res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// Đổi tên danh mục
const updateCategory = async (req, res) => {
  try {
    const { id } = req.params;
    if (!OBJECT_ID.test(id)) return res.status(400).json({ message: 'Danh mục không hợp lệ.' });
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Tên danh mục là bắt buộc.' });
    const category = await Category.findByIdAndUpdate(id, { name }, { new: true }).select('_id name parent').lean();
    if (!category) return res.status(404).json({ message: 'Không tìm thấy danh mục.' });
    clearCategoriesCache();
    res.json(category);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// Xóa danh mục và các danh mục con nếu chưa có sản phẩm sử dụng
const deleteCategory = async (req, res) => {
  try {
    const { id } = req.params;
    if (!OBJECT_ID.test(id)) return res.status(400).json({ message: 'Danh mục không hợp lệ.' });
    if (!(await Category.exists({ _id: id }))) {
      return res.status(404).json({ message: 'Không tìm thấy danh mục.' });
    }
    const children = await Category.find({ parent: id }).select('_id').lean();
    const childIds = children.map((child) => child._id);
    const grandchildren = childIds.length
      ? await Category.find({ parent: { $in: childIds } }).select('_id').lean()
      : [];
    const deletedIds = [id, ...childIds, ...grandchildren.map((child) => child._id)];
    const inUse = await Product.countDocuments({
      $or: [
        { category: { $in: deletedIds } },
        { subCategory: { $in: deletedIds } },
        { brand: { $in: deletedIds } },
      ],
    });
    if (inUse > 0) {
      return res.status(400).json({
        message: `Danh mục này đang được dùng bởi ${inUse} sản phẩm. Hãy chuyển sản phẩm sang danh mục khác trước khi xóa.`,
      });
    }
    await Category.deleteMany({ _id: { $in: deletedIds } });
    clearCategoriesCache();
    res.json({ message: 'Đã xóa danh mục', deletedIds });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

module.exports = { createCategory, getCategories, updateCategory, deleteCategory };
