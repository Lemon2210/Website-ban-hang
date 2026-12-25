const mongoose = require('mongoose');
const Order = require('../models/Order');
const User = require('../models/User');
const Coupon = require('../models/Coupon');
const Review = require('../models/Review');
const ReturnRequest = require('../models/ReturnRequest');
const { getDiscountedPrice, getTotalStock } = require('../utils/pricing');
const {
  getCouponError,
  getCouponDiscountFor,
  consumeCoupon,
  releaseCoupon,
  releaseCouponForOrder,
} = require('../utils/coupon');
const { addStatusHistory, buildCartClaimFilter, restoreOrderStock } = require('../utils/order');
const { deductStock, restoreStockEntry } = require('../utils/inventory');
const { notifyUser } = require('../utils/notifications');
const { getShippingFeeFor, getStoreSettings } = require('../utils/settings');
const { sendOrderUpdateEmail } = require('../utils/orderMail');

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

// 1. Tạo đơn hàng
const createOrder = async (req, res) => {
  let rollback = null;
  try {
    const userId = req.user._id;
    const { shippingAddress, paymentMethod, couponCode, note } = req.body;

    if (!['COD', 'MOMO'].includes(paymentMethod)) {
      return res.status(400).json({ message: 'Phương thức thanh toán không hợp lệ.' });
    }

    const cleanShippingAddress = {
      fullName: String(shippingAddress?.fullName || '').trim(),
      phone: String(shippingAddress?.phone || '').trim(),
      address: String(shippingAddress?.address || '').trim(),
      city: String(shippingAddress?.city || '').trim(),
    };
    if (Object.values(cleanShippingAddress).some((value) => !value)) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ thông tin giao hàng.' });
    }

    const user = await User.findById(userId).populate({
      path: 'cart.inventory',
      populate: { path: 'product' },
    });
    if (!user || user.cart.length === 0) {
      return res.status(400).json({ message: 'Giỏ hàng trống' });
    }
    if (user.emailVerified === false) {
      return res.status(403).json({
        message: 'Vui lòng xác thực email trước khi đặt hàng.',
        code: 'EMAIL_NOT_VERIFIED',
      });
    }

    const orderItems = [];
    const couponItems = [];
    const lineItems = [];
    let itemsPrice = 0;

    for (const cartItem of user.cart) {
      const inventoryItem = cartItem.inventory;
      const product = inventoryItem?.product;
      const quantity = Number(cartItem.quantity);

      if (!inventoryItem || !product) {
        return res.status(400).json({ message: 'Có sản phẩm trong giỏ không còn tồn tại.' });
      }
      if (!Number.isInteger(quantity) || quantity < 1) {
        return res.status(400).json({ message: 'Số lượng sản phẩm không hợp lệ.' });
      }
      if (getTotalStock(inventoryItem) < quantity) {
        return res.status(400).json({ message: `Sản phẩm "${product.name}" không đủ hàng.` });
      }

      const unitPrice = getDiscountedPrice(inventoryItem.price, product.discount);
      itemsPrice += unitPrice * quantity;
      lineItems.push({ inventoryItem, quantity, productName: product.name });
      orderItems.push({
        name: product.name,
        quantity,
        price: unitPrice,
        imageUrl: inventoryItem.imageUrl,
        inventory: inventoryItem._id,
      });
      couponItems.push({
        productId: product._id,
        categoryId: product.category,
        subCategoryId: product.subCategory,
        brandId: product.brand,
        price: unitPrice,
        quantity,
      });
    }

    let discountAmount = 0;
    let appliedCouponCode = null;
    let appliedCoupon = null;
    if (couponCode && String(couponCode).trim()) {
      appliedCoupon = await Coupon.findOne({ code: String(couponCode).trim().toUpperCase() });
      const couponError = getCouponError(appliedCoupon, itemsPrice, {
        userId,
        items: couponItems,
      });
      if (couponError) {
        return res.status(400).json({ message: couponError });
      }
      discountAmount = getCouponDiscountFor(appliedCoupon, itemsPrice, couponItems);
      appliedCouponCode = appliedCoupon.code;
    }

    const storeSettings = await getStoreSettings();
    const shippingPrice = getShippingFeeFor(itemsPrice, storeSettings, cleanShippingAddress.city);
    const finalTotalPrice = Math.max(0, itemsPrice + shippingPrice - discountAmount);
    const orderId = new mongoose.Types.ObjectId();

    // Chiếm giỏ nguyên tử: chỉ request khớp đúng snapshot giỏ hiện tại mới đặt được đơn.
    const cartSnapshot = user.cart.map((item) => ({
      inventory: item.inventory._id,
      quantity: item.quantity,
    }));
    const cartClaim = await User.findOneAndUpdate(
      buildCartClaimFilter(userId, user.cart),
      { $set: { cart: [] } },
      { new: true }
    );
    if (!cartClaim) {
      return res.status(409).json({ message: 'Giỏ hàng vừa thay đổi, vui lòng tải lại và thử lại.' });
    }

    let couponConsumed = false;
    const deducted = [];
    rollback = async () => {
      for (const part of deducted) {
        try {
          await restoreStockEntry(part.inventory, part.store, part.quantity, {
            reason: 'rollback',
            order: orderId,
            actor: userId,
          });
        } catch (error) {
          console.error('Không thể hoàn tồn kho khi rollback đơn:', error.message);
        }
      }
      if (couponConsumed && appliedCoupon) {
        try {
          await releaseCoupon(appliedCoupon, userId);
        } catch (error) {
          console.error('Không thể hoàn lượt mã khi rollback đơn:', error.message);
        }
      }
      try {
        await Order.deleteOne({ _id: orderId });
      } catch (error) {
        console.error('Không thể xóa đơn khi rollback:', error.message);
      }
      for (const item of cartSnapshot) {
        try {
          await User.updateOne(
            { _id: userId, 'cart.inventory': { $ne: item.inventory } },
            { $push: { cart: item } }
          );
        } catch (error) {
          console.error('Không thể khôi phục giỏ hàng khi rollback:', error.message);
        }
      }
    };

    if (appliedCoupon) {
      const consumed = await consumeCoupon(appliedCoupon, userId);
      if (!consumed) {
        await rollback();
        return res.status(400).json({ message: 'Mã giảm giá đã hết lượt sử dụng.' });
      }
      couponConsumed = true;
    }

    let failedItem = null;
    for (let index = 0; index < lineItems.length; index += 1) {
      const { inventoryItem, quantity, productName } = lineItems[index];
      const result = await deductStock(inventoryItem._id, quantity, {
        reason: 'order',
        order: orderId,
        actor: userId,
      });
      if (!result.ok) {
        failedItem = { productName, message: result.message };
        break;
      }
      for (const part of result.deductions) {
        deducted.push({
          inventory: inventoryItem._id,
          store: part.store,
          quantity: part.quantity,
        });
      }
      orderItems[index].stockDeductions = result.deductions.map((part) => ({
        store: part.store,
        quantity: part.quantity,
      }));
    }

    if (failedItem) {
      await rollback();
      const message = failedItem.message === 'Sản phẩm không tồn tại.'
        ? failedItem.message
        : `Sản phẩm "${failedItem.productName}" không đủ hàng.`;
      return res.status(400).json({ message });
    }

    const order = new Order({
      _id: orderId,
      user: userId,
      orderItems,
      shippingAddress: cleanShippingAddress,
      note: String(note || '').trim().slice(0, 500),
      paymentMethod,
      couponCode: appliedCouponCode,
      itemsPrice,
      shippingPrice,
      discountAmount,
      totalPrice: finalTotalPrice,
    });
    addStatusHistory(order, 'Pending');
    await order.save();
    rollback = null;

    sendOrderUpdateEmail(order, 'Pending');
    res.status(201).json(order);
  } catch (error) {
    console.error(error);
    if (rollback) await rollback();
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// 2. Lấy danh sách đơn hàng của tôi
const getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 }).lean();
    const orderIds = orders.map((order) => order._id);
    const returnRequests = orderIds.length
      ? await ReturnRequest.find({ user: req.user._id, order: { $in: orderIds } })
          .select('order status refundAmount reason adminNote')
          .lean()
      : [];
    const returnByOrder = new Map(returnRequests.map((item) => [String(item.order), item]));
    res.status(200).json(
      orders.map((order) => ({
        ...order,
        returnRequest: returnByOrder.get(String(order._id)) || null,
      }))
    );
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// --- (HÀM MỚI) 3. Lấy chi tiết 1 đơn hàng ---
const getOrderById = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã đơn hàng không hợp lệ.' });
    }
    // 1. Tìm đơn hàng
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id })
                             .populate({
                                path: 'orderItems.inventory',
                                populate: { path: 'product' }
                             });

    if (order) {
      // 2. Tìm đánh giá và yêu cầu trả hàng của user cho đơn hàng này
      const [reviews, returnRequest] = await Promise.all([
        Review.find({ order: order._id, user: req.user._id }),
        ReturnRequest.findOne({ order: order._id, user: req.user._id }),
      ]);

      // 3. Trả về object kết hợp: Đơn hàng + Danh sách đánh giá + Yêu cầu trả hàng
      const orderWithReviews = {
          ...order.toObject(),
          reviews: reviews,
          returnRequest,
      };

      res.json(orderWithReviews);
    } else {
      res.status(404).json({ message: 'Không tìm thấy đơn hàng' });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

// --- (HÀM MỚI) 4. Hủy đơn hàng ---
const cancelOrder = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã đơn hàng không hợp lệ.' });
    }

    // Giành quyền hủy nguyên tử để không hoàn kho 2 lần nếu bấm lặp.
    const order = await Order.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id, status: 'Pending' },
      {
        $set: { status: 'Cancelled' },
        $push: { statusHistory: { status: 'Cancelled', changedAt: new Date() } },
      },
      { new: true }
    );

    if (!order) {
      const existing = await Order.findOne({ _id: req.params.id, user: req.user._id }).select('status');
      if (!existing) return res.status(404).json({ message: 'Đơn hàng không tồn tại' });
      return res.status(400).json({ message: 'Không thể hủy đơn hàng đã được xử lý hoặc đang giao.' });
    }

    try {
      await restoreOrderStock(order, { reason: 'cancel', actor: req.user._id });
      await releaseCouponForOrder(order);
    } catch (error) {
      await Order.updateOne(
        { _id: order._id, status: 'Cancelled' },
        { $set: { status: 'Pending' }, $pop: { statusHistory: 1 } }
      );
      throw error;
    }

    notifyUser(req.user._id, {
      title: 'Đã hủy đơn hàng',
      message: `Bạn đã hủy đơn hàng #${String(order._id).slice(-6).toUpperCase()}.`,
      type: 'order',
      link: '/my-orders',
    });
    sendOrderUpdateEmail(order, 'Cancelled');

    res.json({ message: 'Đã hủy đơn hàng thành công.', order });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

module.exports = {
  createOrder,
  getMyOrders,
  getOrderById, // <-- Export
  cancelOrder   // <-- Export
};
