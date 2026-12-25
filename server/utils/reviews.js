const mongoose = require('mongoose');
const Review = require('../models/Review');
const Product = require('../models/Product');

const recalculateProductRating = async (productId) => {
  if (!productId || !mongoose.Types.ObjectId.isValid(String(productId))) return;
  const [stats] = await Review.aggregate([
    { $match: { product: new mongoose.Types.ObjectId(String(productId)), isHidden: { $ne: true } } },
    { $group: { _id: null, count: { $sum: 1 }, average: { $avg: '$rating' } } },
  ]);
  const count = stats?.count || 0;
  const average = count ? Math.round(stats.average * 10) / 10 : 0;
  await Product.findByIdAndUpdate(productId, { rating: average, numReviews: count });
};

module.exports = { recalculateProductRating };
