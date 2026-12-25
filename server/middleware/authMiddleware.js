const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Token cấp trước lần đổi/đặt lại mật khẩu không còn hợp lệ.
const isTokenStale = (user, decoded) => {
  if (!user?.passwordChangedAt) return false;
  const changedAtSec = Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
  if (!Number.isFinite(changedAtSec)) return false;
  const iat = Number(decoded?.iat);
  return !Number.isFinite(iat) || iat < changedAtSec;
};

/*
 * ========================================================
 * VỆ SĨ CẤP 1: protect (Bảo vệ)
 * ========================================================
 */
const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = await User.findById(decoded.id).select('-password');

      if (!req.user) {
        return res.status(401).json({ message: 'Không tìm thấy người dùng cho token này' });
      }
      if (req.user.deletedAt) {
        return res.status(401).json({ message: 'Tài khoản không còn hoạt động.' });
      }
      if (isTokenStale(req.user, decoded)) {
        return res.status(401).json({ message: 'Phiên đăng nhập không còn hợp lệ, vui lòng đăng nhập lại.' });
      }
      if (req.user.isLocked) {
        return res.status(403).json({ message: 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ Admin.' });
      }

      next();
    } catch (error) {
      console.error('Lỗi xác thực token:', error.message);
      return res.status(401).json({ message: 'Xác thực thất bại, token không hợp lệ' });
    }
  }

  if (!token) {
    res.status(401).json({ message: 'Không có quyền truy cập, không tìm thấy token' });
  }
};

/*
 * ========================================================
 * VỆ SĨ CẤP 2: admin
 * ========================================================
 */
const admin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ message: 'Không có quyền Admin' });
  }
};

// Xác thực tùy chọn: có token hợp lệ thì gắn req.user, không có thì bỏ qua.
const optionalAuth = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer')) return next();
  const token = header.split(' ')[1];
  if (!token) return next();
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    if (user && !user.isLocked && !user.deletedAt && !isTokenStale(user, decoded)) {
      req.user = user;
    }
  } catch (error) {
    // Token lỗi/hết hạn: coi như khách vãng lai.
  }
  return next();
};

// Export các middleware để routes sử dụng
module.exports = { protect, admin, optionalAuth };
