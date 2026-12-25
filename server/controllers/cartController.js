const User = require('../models/User');
const Inventory = require('../models/Inventory');
const { getTotalStock } = require('../utils/pricing');

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

const populateCart = (userId) => User.findById(userId).populate({
  path: 'cart.inventory',
  populate: { path: 'product' },
});

/*
 * @route   POST /api/cart/add
 * @desc    Thêm sản phẩm vào giỏ hàng (hoặc cập nhật số lượng)
 * @access  Private (Cần "vệ sĩ" protect)
 */
const addOrUpdateToCart = async (req, res) => {
  try {
    const { inventoryId, quantity } = req.body;
    const userId = req.user._id;
    const parsedQuantity = Number.parseInt(quantity, 10);

    if (!OBJECT_ID.test(String(inventoryId || ''))) {
      return res.status(404).json({ message: 'Sản phẩm không tồn tại' });
    }
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1) {
      return res.status(400).json({ message: 'Số lượng phải là số nguyên lớn hơn 0.' });
    }

    // 1. Kiểm tra xem biến thể (inventory) có tồn tại không
    const itemExists = await Inventory.findById(inventoryId);
    if (!itemExists) {
      return res.status(404).json({ message: 'Sản phẩm không tồn tại' });
    }

    if (parsedQuantity > getTotalStock(itemExists)) {
      return res.status(400).json({ message: 'Sản phẩm không đủ hàng.' });
    }

    // 2. Cập nhật giỏ bằng toán tử nguyên tử, không đọc-sửa-save cả document user
    const updateExisting = () => User.findOneAndUpdate(
      { _id: userId, 'cart.inventory': itemExists._id },
      { $set: { 'cart.$.quantity': parsedQuantity } },
      { new: true }
    );
    let updatedUser = await updateExisting();
    if (!updatedUser) {
      updatedUser = await User.findOneAndUpdate(
        { _id: userId, 'cart.inventory': { $ne: itemExists._id } },
        { $push: { cart: { inventory: itemExists._id, quantity: parsedQuantity } } },
        { new: true }
      );
    }
    // Hai request thêm cùng lúc: request sau có thể bị filter $ne chặn, cập nhật lại theo item đã có.
    if (!updatedUser) updatedUser = await updateExisting();
    if (!updatedUser) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    }

    const populatedUser = await populateCart(userId);
    res.status(200).json(populatedUser?.cart || []);
  } catch (error) {
    console.error('Lỗi khi thêm vào giỏ hàng:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

/*
 * @route   GET /api/cart
 * @desc    Lấy giỏ hàng của người dùng
 * @access  Private
 */
const getCart = async (req, res) => {
  try {
    const user = await populateCart(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    }
    res.status(200).json(user.cart);
  } catch (error) {
    console.error('Lỗi khi lấy giỏ hàng:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

/*
 * @route   DELETE /api/cart/:id (id ở đây là inventoryId)
 * @desc    Xóa sản phẩm khỏi giỏ hàng
 * @access  Private
 */
const removeFromCart = async (req, res) => {
  try {
    const userId = req.user._id;
    const inventoryIdToRemove = String(req.params.id || '');
    if (!OBJECT_ID.test(inventoryIdToRemove)) {
      return res.status(400).json({ message: 'Mã sản phẩm không hợp lệ.' });
    }

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { $pull: { cart: { inventory: inventoryIdToRemove } } },
      { new: true }
    );
    if (!updatedUser) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    }
    const populatedUser = await populateCart(userId);
    res.status(200).json(populatedUser?.cart || []);
  } catch (error) {
    console.error('Lỗi khi xóa khỏi giỏ hàng:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

module.exports = { addOrUpdateToCart, getCart, removeFromCart };
