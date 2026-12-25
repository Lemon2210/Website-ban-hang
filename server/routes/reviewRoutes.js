const express = require('express');
const router = express.Router();
const { createReview, getProductReviews } = require('../controllers/reviewController');
const { protect } = require('../middleware/authMiddleware');
const rateLimit = require('../middleware/rateLimit');
const upload = require('../middleware/uploadMiddleware');

const uploadReviewImages = (req, res, next) => {
  upload.array('images', 5)(req, res, (err) => {
    if (err) {
      console.error('Lỗi upload ảnh đánh giá:', err);
      return upload.deleteUploadedFiles(req.files).finally(() => res.status(400).json({
        message: 'Không thể upload ảnh đánh giá. Vui lòng kiểm tra định dạng và dung lượng ảnh.',
      }));
    }
    return next();
  });
};

const reviewLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 15,
  message: 'Bạn gửi đánh giá quá nhanh, vui lòng thử lại sau ít phút.',
});

// URL: POST /api/reviews (multipart: rating, comment, inventoryId, orderId, images[])
router.post('/', protect, reviewLimiter, uploadReviewImages, createReview);

// URL: GET /api/reviews/:id (id là product id)
router.get('/:id', getProductReviews);

module.exports = router;
