const Coupon = require('../models/Coupon');
const {
  getCouponError,
  getCouponDiscountFor,
  validateCouponInput,
} = require('../utils/coupon');
const { buildSearchRegex } = require('../utils/search');

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

// 1. Tạo mã giảm giá (Admin)
const createCoupon = async (req, res) => {
  try {
    const { data, error } = validateCouponInput(req.body);
    if (error) return res.status(400).json({ message: error });

    const savedCoupon = await Coupon.create(data);
    res.status(201).json(savedCoupon);
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(400).json({ message: 'Mã giảm giá này đã tồn tại.' });
    }
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// 2. Lấy tất cả mã (Admin) - phân trang + lọc
const getAllCoupons = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const filter = {};

    const search = String(req.query.search || '').trim();
    if (search) {
      const regex = buildSearchRegex(search) || new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.code = regex;
    }
    if (req.query.status === 'active') {
      filter.isActive = true;
      filter.expirationDate = { $gte: new Date() };
    } else if (req.query.status === 'expired') {
      filter.expirationDate = { $lt: new Date() };
    } else if (req.query.status === 'inactive') {
      filter.isActive = false;
    }

    const [coupons, total] = await Promise.all([
      Coupon.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Coupon.countDocuments(filter),
    ]);
    res.status(200).json({
      coupons,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// 3. Xóa mã (Admin)
const deleteCoupon = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã giảm giá không hợp lệ.' });
    }
    const deleted = await Coupon.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Không tìm thấy mã giảm giá.' });
    res.status(200).json({ message: 'Đã xóa mã giảm giá.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// 4. Danh sách mã đang hoạt động (Customer)
const getAvailableCoupons = async (req, res) => {
  try {
    const coupons = await Coupon.find({
      isActive: true,
      expirationDate: { $gte: new Date() },
      $or: [
        { usageLimit: null },
        { $expr: { $lt: ['$usedCount', '$usageLimit'] } },
      ],
    })
      .sort({ minOrderValue: 1, expirationDate: 1 })
      .select('code type value minOrderValue expirationDate usageLimit perUserLimit applicableCategories applicableProducts');

    res.status(200).json(coupons);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// 5. Kiểm tra mã giảm giá (Customer - Protected)
const validateCoupon = async (req, res) => {
  try {
    const { code, orderTotal, items } = req.body;
    const total = Number(orderTotal) || 0;
    const coupon = await Coupon.findOne({ code: String(code || '').trim().toUpperCase() });

    const itemList = Array.isArray(items) ? items : undefined;
    const errorMessage = getCouponError(coupon, total, {
      userId: req.user?._id,
      items: itemList,
    });
    if (errorMessage) {
      const status = !coupon ? 404 : 400;
      return res.status(status).json({ message: errorMessage });
    }

    const discountAmount = getCouponDiscountFor(coupon, total, itemList);

    res.status(200).json({
      success: true,
      couponCode: coupon.code,
      discountAmount,
      message: 'Áp dụng mã thành công!',
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

module.exports = {
  createCoupon,
  getAllCoupons,
  deleteCoupon,
  getAvailableCoupons,
  validateCoupon,
};
