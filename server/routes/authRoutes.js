const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  googleLogin,
  checkEmail,
  updateUserProfile,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  getAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  getWishlist,
  addToWishlist,
  removeFromWishlist,
  exportMyData,
  deleteMyAccount,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const rateLimit = require('../middleware/rateLimit');

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 40, message: 'Bạn thử quá nhiều lần, vui lòng thử lại sau ít phút.' });
const passwordLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 15, message: 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.' });

// URL: POST /api/auth/register
router.post('/register', authLimiter, registerUser);

// URL: POST /api/auth/login
router.post('/login', authLimiter, loginUser);
router.post('/google', authLimiter, googleLogin);

// URL: POST /api/auth/check-email
router.post('/check-email', passwordLimiter, checkEmail);

// Khôi phục mật khẩu / xác thực email
router.post('/forgot-password', passwordLimiter, forgotPassword);
router.post('/reset-password', passwordLimiter, resetPassword);
router.post('/verify-email', passwordLimiter, verifyEmail);
router.post('/resend-verification', protect, resendVerification);

router.put('/profile', protect, updateUserProfile);

// Xuất dữ liệu cá nhân / xóa tài khoản
router.get('/export', protect, exportMyData);
router.delete('/account', protect, deleteMyAccount);

// Sổ địa chỉ giao hàng
router.get('/addresses', protect, getAddresses);
router.post('/addresses', protect, addAddress);
router.put('/addresses/:id', protect, updateAddress);
router.delete('/addresses/:id', protect, deleteAddress);

// Danh sách yêu thích
router.get('/wishlist', protect, getWishlist);
router.post('/wishlist/:productId', protect, addToWishlist);
router.delete('/wishlist/:productId', protect, removeFromWishlist);

module.exports = router;
