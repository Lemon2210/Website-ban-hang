const AuditLog = require('../models/AuditLog');

const logAdmin = async (req, action, targetType = '', targetId = '', details = '') => {
  try {
    if (!req?.user?._id) return;
    await AuditLog.create({
      admin: req.user._id,
      adminName: req.user.name || req.user.email || 'Admin',
      action,
      targetType,
      targetId: String(targetId || ''),
      details: String(details || '').slice(0, 500),
    });
  } catch (error) {
    console.error('Không thể ghi nhật ký admin:', error.message);
  }
};

module.exports = { logAdmin };
