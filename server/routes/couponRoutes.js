const express = require('express');
const router = express.Router();
const { createCoupon, getAllCoupons, deleteCoupon, getAvailableCoupons, validateCoupon } = require('../controllers/couponController');
const { protect, admin } = require('../middleware/authMiddleware');
const rateLimit = require('../middleware/rateLimit');

const couponLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Bạn kiểm tra mã giảm giá quá nhanh, vui lòng thử lại sau ít phút.',
});

// Khách hàng đã đăng nhập xem mã đang có và kiểm tra mã
router.get('/available', protect, getAvailableCoupons);
router.post('/validate', protect, couponLimiter, validateCoupon);

// Admin routes
router.post('/', protect, admin, couponLimiter, createCoupon);
router.get('/', protect, admin, getAllCoupons);
router.delete('/:id', protect, admin, couponLimiter, deleteCoupon);

module.exports = router;
