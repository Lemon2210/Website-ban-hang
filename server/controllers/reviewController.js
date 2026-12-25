const Review = require('../models/Review');
const Order = require('../models/Order');
const Inventory = require('../models/Inventory'); // Cần để tìm Product gốc từ Inventory
const { deleteUploadedFiles } = require('../middleware/uploadMiddleware');
const { recalculateProductRating } = require('../utils/reviews');

// Tạo đánh giá mới (chỉ cho sản phẩm trong đơn hàng đã giao)
const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

const createReview = async (req, res) => {
  const { rating, comment, inventoryId, orderId } = req.body;
  const files = Array.isArray(req.files) ? req.files : [];
  let reviewSaved = false;
  const reject = async (status, message) => {
    await deleteUploadedFiles(files);
    return res.status(status).json({ message });
  };

  try {
    const parsedRating = Number(rating);
    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return reject(400, 'Số sao phải là số nguyên từ 1 đến 5.');
    }
    if (!OBJECT_ID.test(String(orderId || '')) || !OBJECT_ID.test(String(inventoryId || ''))) {
      return reject(400, 'Thông tin đánh giá không hợp lệ.');
    }
    const cleanComment = String(comment || '').trim().slice(0, 1000);

    const order = await Order.findOne({ _id: orderId, user: req.user._id });
    if (!order) {
      return reject(404, 'Không tìm thấy đơn hàng của bạn.');
    }
    if (order.status !== 'Delivered') {
      return reject(400, 'Chỉ có thể đánh giá sản phẩm trong đơn hàng đã giao.');
    }

    const inventory = await Inventory.findById(inventoryId);
    if (!inventory) {
      return reject(404, 'Sản phẩm không tồn tại');
    }

    const purchased = order.orderItems.some(
      (item) => String(item.inventory) === String(inventoryId)
    );
    if (!purchased) {
      return reject(400, 'Sản phẩm này không có trong đơn hàng.');
    }

    const productId = inventory.product;
    const alreadyReviewed = await Review.findOne({
      user: req.user._id,
      product: productId,
      order: order._id,
    });

    if (alreadyReviewed) {
      return reject(400, 'Bạn đã đánh giá sản phẩm này rồi');
    }

    const images = files
      .map((file) => file.path)
      .filter(Boolean)
      .slice(0, 5);

    const review = new Review({
      name: req.user.name,
      rating: parsedRating,
      comment: cleanComment,
      images,
      user: req.user._id,
      product: productId,
      order: order._id,
      verifiedPurchase: true,
    });

    try {
      await review.save();
      reviewSaved = true;
    } catch (saveError) {
      if (saveError?.code === 11000) {
        return reject(400, 'Bạn đã đánh giá sản phẩm này rồi');
      }
      throw saveError;
    }
    await recalculateProductRating(productId);
    res.status(201).json({ message: 'Đánh giá đã được thêm', review });
  } catch (error) {
    if (!reviewSaved) await deleteUploadedFiles(files);
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
};

// 2. Lấy đánh giá của một sản phẩm (PUBLIC) kèm thống kê phân bố sao
const getProductReviews = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã sản phẩm không hợp lệ.' });
    }
    const reviews = await Review.find({ product: req.params.id, isHidden: { $ne: true } })
      .populate('user', 'name')
      .sort({ createdAt: -1 });

    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let ratingSum = 0;
    let verifiedCount = 0;
    reviews.forEach((review) => {
      const star = Math.min(5, Math.max(1, Math.round(review.rating || 0)));
      distribution[star] += 1;
      ratingSum += review.rating || 0;
      if (review.verifiedPurchase) verifiedCount += 1;
    });

    res.json({
      reviews,
      summary: {
        total: reviews.length,
        average: reviews.length ? Math.round((ratingSum / reviews.length) * 10) / 10 : 0,
        distribution,
        verifiedCount,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server' });
  }
};

module.exports = { createReview, getProductReviews };
