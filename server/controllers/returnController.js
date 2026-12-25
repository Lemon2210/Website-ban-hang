const Order = require('../models/Order');
const ReturnRequest = require('../models/ReturnRequest');
const { restoreOrderStock } = require('../utils/order');
const { releaseCouponForOrder } = require('../utils/coupon');
const { notifyUser } = require('../utils/notifications');
const { logAdmin } = require('../utils/audit');
const { sendOrderUpdateEmail } = require('../utils/orderMail');

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

const createReturnRequest = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã đơn hàng không hợp lệ.' });
    }
    const reason = String(req.body.reason || '').trim().slice(0, 500);
    if (!reason) {
      return res.status(400).json({ message: 'Vui lòng nhập lý do trả hàng.' });
    }

    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) return res.status(404).json({ message: 'Không tìm thấy đơn hàng.' });
    if (order.status !== 'Delivered') {
      return res.status(400).json({ message: 'Chỉ có thể trả hàng với đơn đã giao.' });
    }
    if (order.paymentStatus === 'Refunded') {
      return res.status(400).json({ message: 'Đơn hàng này đã được hoàn tiền.' });
    }

    const existing = await ReturnRequest.findOne({ order: order._id });
    if (existing) {
      return res.status(400).json({ message: 'Đơn hàng này đã có yêu cầu trả hàng.' });
    }

    const returnRequest = await ReturnRequest.create({
      order: order._id,
      user: req.user._id,
      reason,
      refundAmount: order.totalPrice,
    });

    notifyUser(req.user._id, {
      title: 'Đã tiếp nhận yêu cầu trả hàng',
      message: `Yêu cầu trả hàng cho đơn #${String(order._id).slice(-6).toUpperCase()} đang chờ cửa hàng xử lý.`,
      type: 'return',
      link: '/my-orders',
    });

    res.status(201).json({ message: 'Đã gửi yêu cầu trả hàng.', returnRequest });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const getReturnRequests = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const query = {};
    if (['Pending', 'Approved', 'Rejected'].includes(req.query.status)) {
      query.status = req.query.status;
    }

    const [requests, total] = await Promise.all([
      ReturnRequest.find(query)
        .populate('user', 'name email')
        .populate('order', 'totalPrice paymentMethod paymentStatus status createdAt shippingAddress orderItems')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      ReturnRequest.countDocuments(query),
    ]);
    res.json({
      requests,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const updateReturnRequest = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã yêu cầu trả hàng không hợp lệ.' });
    }
    const { status } = req.body;
    if (!['Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({ message: 'Trạng thái xử lý không hợp lệ.' });
    }
    const adminNote = String(req.body.adminNote || '').trim().slice(0, 500);

    // Giành quyền xử lý nguyên tử để không hoàn kho / hoàn tiền 2 lần.
    const request = await ReturnRequest.findOneAndUpdate(
      { _id: req.params.id, status: 'Pending' },
      { $set: { status, adminNote } },
      { new: true }
    );
    if (!request) {
      const existing = await ReturnRequest.findById(req.params.id).select('status');
      if (!existing) return res.status(404).json({ message: 'Không tìm thấy yêu cầu trả hàng.' });
      return res.status(400).json({ message: 'Yêu cầu này đã được xử lý.' });
    }

    const order = await Order.findById(request.order);
    if (status === 'Approved' && order) {
      try {
        await restoreOrderStock(order, { reason: 'return', actor: req.user._id });
        await releaseCouponForOrder(order);
        if (order.paymentStatus === 'Paid') {
          await Order.updateOne(
            { _id: order._id, paymentStatus: 'Paid' },
            { $set: { paymentStatus: 'Refunded' } }
          );
          order.paymentStatus = 'Refunded';
        }
      } catch (error) {
        // Trả yêu cầu về Pending để có thể bấm duyệt lại; cờ trên đơn tránh hoàn kho 2 lần.
        await ReturnRequest.updateOne(
          { _id: request._id, status: 'Approved' },
          { $set: { status: 'Pending', adminNote: '' } }
        );
        throw error;
      }
    }

    logAdmin(
      req,
      status === 'Approved' ? 'approve_return' : 'reject_return',
      'ReturnRequest',
      request._id,
      `Đơn #${order ? String(order._id).slice(-6).toUpperCase() : 'N/A'}${adminNote ? ` - ${adminNote}` : ''}`
    );

    if (order) {
      sendOrderUpdateEmail(order, status === 'Approved' ? 'ReturnApproved' : 'ReturnRejected');
      const orderCode = `#${String(order._id).slice(-6).toUpperCase()}`;
      notifyUser(request.user, {
        title: status === 'Approved' ? 'Yêu cầu trả hàng được chấp nhận' : 'Yêu cầu trả hàng bị từ chối',
        message:
          status === 'Approved'
            ? `Đơn ${orderCode} đã được chấp nhận trả hàng. Số tiền hoàn: ${Number(request.refundAmount || 0).toLocaleString('vi-VN')}₫.`
            : `Yêu cầu trả hàng cho đơn ${orderCode} đã bị từ chối.${adminNote ? ` Ghi chú: ${adminNote}` : ''}`,
        type: 'return',
        link: '/my-orders',
      });
    }

    res.json({ message: status === 'Approved' ? 'Đã chấp nhận yêu cầu trả hàng.' : 'Đã từ chối yêu cầu trả hàng.', request });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

module.exports = { createReturnRequest, getReturnRequests, updateReturnRequest };
