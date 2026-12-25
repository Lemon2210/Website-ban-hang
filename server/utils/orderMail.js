const User = require('../models/User');
const { enqueueMail, buildClientUrl } = require('./mail');

const STATUS_MESSAGES = {
  Pending: 'Đơn hàng của bạn đã được đặt thành công và đang chờ cửa hàng xử lý.',
  Processing: 'Cửa hàng đang chuẩn bị hàng cho đơn của bạn.',
  Shipping: 'Đơn hàng của bạn đang trên đường giao đến bạn.',
  Delivered: 'Đơn hàng của bạn đã được giao thành công.',
  Cancelled: 'Đơn hàng của bạn đã được hủy.',
  Refunded: 'Đơn hàng của bạn đã được hoàn tiền.',
  ReturnApproved: 'Yêu cầu trả hàng của bạn đã được chấp nhận.',
  ReturnRejected: 'Yêu cầu trả hàng của bạn đã bị từ chối.',
};

const sendOrderUpdateEmail = async (order, status) => {
  try {
    if (!order) return;
    const user = await User.findById(order.user).select('email name').lean();
    if (!user?.email) return;
    const code = `#${String(order._id).slice(-6).toUpperCase()}`;
    const subject = `LEMON FASHION - Cập nhật đơn hàng ${code}`;
    const text = [
      `Xin chào ${user.name || 'bạn'},`,
      '',
      STATUS_MESSAGES[status] || `Đơn hàng ${code} vừa được cập nhật.`,
      `Mã đơn: ${code}`,
      `Tổng tiền: ${Number(order.totalPrice || 0).toLocaleString('vi-VN')}₫`,
      '',
      `Xem chi tiết đơn hàng: ${buildClientUrl('/my-orders')}`,
      '',
      'Cảm ơn bạn đã mua sắm tại LEMON FASHION.',
    ].join('\n');
    enqueueMail({ to: user.email, subject, text });
  } catch (error) {
    console.error('Không thể xếp hàng email cập nhật đơn hàng:', error.message);
  }
};

module.exports = { sendOrderUpdateEmail };
