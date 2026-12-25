const express = require('express');
const router = express.Router();
const { createOrder, getMyOrders, getOrderById, cancelOrder } = require('../controllers/orderController');
const { createReturnRequest } = require('../controllers/returnController');
const { protect } = require('../middleware/authMiddleware');
const rateLimit = require('../middleware/rateLimit');

const orderLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  message: 'Bạn đặt hàng quá nhanh, vui lòng thử lại sau ít phút.',
});
const cancelLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.',
});
const returnLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Bạn gửi yêu cầu trả hàng quá nhiều lần, vui lòng thử lại sau ít phút.',
});

// Tạo đơn hàng
router.post('/', protect, orderLimiter, createOrder);

// Lấy danh sách đơn của tôi
router.get('/myorders', protect, getMyOrders);

// --- (THÊM ROUTE MỚI) ---
// Lấy chi tiết 1 đơn (để xem trong Modal)
router.get('/:id', protect, getOrderById);

// Hủy đơn hàng
router.put('/:id/cancel', protect, cancelLimiter, cancelOrder);

// Yêu cầu trả hàng / hoàn tiền
router.post('/:id/return', protect, returnLimiter, createReturnRequest);
// -----------------------

module.exports = router;
