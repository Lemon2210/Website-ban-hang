const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

const toIdSet = (list) =>
  new Set((Array.isArray(list) ? list : []).map((item) => String(item?._id || item)));

const hasItemRestrictions = (coupon) =>
  Boolean((coupon?.applicableCategories?.length || 0) || (coupon?.applicableProducts?.length || 0));

const isItemEligible = (coupon, item = {}) => {
  if (!hasItemRestrictions(coupon)) return true;
  const productId = String(item.productId || item.product?._id || item.product || '');
  const categoryIds = [
    item.categoryId || item.category,
    item.subCategoryId || item.subCategory,
    item.brandId || item.brand,
  ]
    .filter(Boolean)
    .map((value) => String(value?._id || value));

  if (productId && toIdSet(coupon.applicableProducts).has(productId)) return true;
  const categories = toIdSet(coupon.applicableCategories);
  return categoryIds.some((id) => categories.has(id));
};

const getEligibleSubtotal = (coupon, items = []) => {
  if (!Array.isArray(items) || items.length === 0) return 0;
  return items.reduce((sum, item) => {
    if (!isItemEligible(coupon, item)) return sum;
    const price = Number(item.price) || 0;
    const quantity = Math.max(0, Number(item.quantity) || 0);
    return sum + price * quantity;
  }, 0);
};

const getCouponError = (coupon, orderTotal, options = {}) => {
  if (!coupon) return 'Mã giảm giá không tồn tại.';
  if (!coupon.isActive) return 'Mã này đang tạm khóa.';
  if (new Date() > new Date(coupon.expirationDate)) return 'Mã này đã hết hạn.';
  if (orderTotal < (coupon.minOrderValue || 0)) {
    return `Đơn hàng phải từ ${(coupon.minOrderValue || 0).toLocaleString('vi-VN')}₫ để dùng mã này.`;
  }

  const { userId, items } = options;
  if (coupon.usageLimit != null && Number(coupon.usedCount || 0) >= Number(coupon.usageLimit)) {
    return 'Mã giảm giá đã hết lượt sử dụng.';
  }
  if (userId && coupon.perUserLimit != null) {
    const used = (coupon.usedBy || []).find(
      (entry) => String(entry.user?._id || entry.user) === String(userId)
    );
    if ((used?.count || 0) >= Number(coupon.perUserLimit)) {
      return 'Bạn đã sử dụng mã này đủ số lần cho phép.';
    }
  }
  if (Array.isArray(items) && items.length > 0 && hasItemRestrictions(coupon)) {
    if (getEligibleSubtotal(coupon, items) <= 0) {
      return 'Mã giảm giá không áp dụng cho sản phẩm trong đơn hàng.';
    }
  }
  return null;
};

const getCouponDiscount = (coupon, orderTotal) => {
  if (!coupon) return 0;
  const rawDiscount = coupon.type === 'percent'
    ? (orderTotal * coupon.value) / 100
    : coupon.value;
  return Math.max(0, Math.min(Math.round(rawDiscount), orderTotal));
};

// Giảm giá chỉ tính trên phần sản phẩm đủ điều kiện của mã (nếu mã có phạm vi).
const getCouponDiscountFor = (coupon, orderTotal, items) => {
  const base = Array.isArray(items) && items.length > 0 && hasItemRestrictions(coupon)
    ? getEligibleSubtotal(coupon, items)
    : orderTotal;
  return getCouponDiscount(coupon, base);
};

const parseOptionalLimit = (value, max) => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) return NaN;
  return parsed;
};

const validateCouponInput = (body = {}) => {
  const code = String(body.code || '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) {
    return { error: 'Mã giảm giá phải gồm 3-30 ký tự chữ, số, gạch ngang hoặc gạch dưới.' };
  }
  if (!['percent', 'fixed'].includes(body.type)) {
    return { error: 'Loại giảm giá không hợp lệ.' };
  }
  const value = Number(body.value);
  if (!Number.isFinite(value) || value <= 0) {
    return { error: 'Giá trị giảm phải lớn hơn 0.' };
  }
  if (body.type === 'percent' && value > 100) {
    return { error: 'Giảm theo phần trăm tối đa là 100%.' };
  }
  if (body.type === 'fixed' && value > 100000000) {
    return { error: 'Giá trị giảm quá lớn.' };
  }
  const minOrderValue = body.minOrderValue === '' || body.minOrderValue === undefined
    ? 0
    : Number(body.minOrderValue);
  if (!Number.isFinite(minOrderValue) || minOrderValue < 0 || minOrderValue > 1000000000) {
    return { error: 'Đơn hàng tối thiểu không hợp lệ.' };
  }
  const expirationDate = new Date(body.expirationDate);
  if (Number.isNaN(expirationDate.getTime())) {
    return { error: 'Ngày hết hạn không hợp lệ.' };
  }
  const usageLimit = parseOptionalLimit(body.usageLimit, 1000000);
  if (Number.isNaN(usageLimit)) return { error: 'Giới hạn lượt dùng phải là số nguyên dương.' };
  const perUserLimit = parseOptionalLimit(body.perUserLimit, 1000);
  if (Number.isNaN(perUserLimit)) return { error: 'Giới hạn mỗi khách phải là số nguyên dương.' };

  const sanitizeIds = (list) => {
    if (!Array.isArray(list)) return [];
    return [...new Set(list.map(String).filter((id) => OBJECT_ID.test(id)))];
  };

  return {
    data: {
      code,
      type: body.type,
      value: Math.round(value),
      minOrderValue: Math.round(minOrderValue),
      expirationDate,
      isActive: body.isActive !== false,
      usageLimit,
      perUserLimit,
      applicableCategories: sanitizeIds(body.applicableCategories),
      applicableProducts: sanitizeIds(body.applicableProducts),
    },
  };
};

// Nguyên tử: chỉ tăng khi chưa vượt usageLimit; nếu vượt perUserLimit thì trả về false.
const consumeCoupon = async (coupon, userId) => {
  const model = require('../models/Coupon');
  const id = coupon._id || coupon;
  const guard = coupon.usageLimit != null
    ? { $expr: { $lt: ['$usedCount', '$usageLimit'] } }
    : {};
  if (coupon.perUserLimit == null) {
    const updated = await model.findOneAndUpdate(
      { _id: id, ...guard },
      { $inc: { usedCount: 1 } },
      { new: true }
    );
    return Boolean(updated);
  }
  const userGuard = { usedBy: { $not: { $elemMatch: { user: userId, count: { $gte: coupon.perUserLimit } } } } };
  let updated = await model.findOneAndUpdate(
    { _id: id, ...guard, ...userGuard, 'usedBy.user': userId },
    { $inc: { usedCount: 1, 'usedBy.$.count': 1 } },
    { new: true }
  );
  if (!updated) {
    updated = await model.findOneAndUpdate(
      { _id: id, ...guard, ...userGuard, 'usedBy.user': { $ne: userId } },
      { $inc: { usedCount: 1 }, $push: { usedBy: { user: userId, count: 1 } } },
      { new: true }
    );
  }
  return Boolean(updated);
};

const releaseCoupon = async (coupon, userId) => {
  const model = require('../models/Coupon');
  const id = coupon._id || coupon;
  if (coupon.perUserLimit != null) {
    await model.updateOne(
      {
        _id: id,
        usedCount: { $gt: 0 },
        usedBy: { $elemMatch: { user: userId, count: { $gt: 0 } } },
      },
      { $inc: { usedCount: -1, 'usedBy.$.count': -1 } }
    );
    await model.updateOne(
      { _id: id },
      { $pull: { usedBy: { user: userId, count: { $lte: 0 } } } }
    );
  } else {
    await model.updateOne({ _id: id, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
  }
};

// Không nuốt lỗi: caller cần biết để giữ trạng thái có thể thử lại.
const releaseCouponForOrder = async (order) => {
  if (!order?.couponCode || order.couponReleasedAt) return false;
  const Coupon = require('../models/Coupon');
  const Order = require('../models/Order');
  const coupon = await Coupon.findOne({ code: order.couponCode });
  if (coupon) await releaseCoupon(coupon, order.user);
  const releasedAt = new Date();
  await Order.updateOne(
    { _id: order._id, couponReleasedAt: null },
    { $set: { couponReleasedAt: releasedAt } }
  );
  order.couponReleasedAt = releasedAt;
  return true;
};

module.exports = {
  getCouponError,
  getCouponDiscount,
  getCouponDiscountFor,
  getEligibleSubtotal,
  hasItemRestrictions,
  isItemEligible,
  validateCouponInput,
  consumeCoupon,
  releaseCoupon,
  releaseCouponForOrder,
};
