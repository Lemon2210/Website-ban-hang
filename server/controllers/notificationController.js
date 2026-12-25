const Notification = require('../models/Notification');

const getNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30);
    const unreadCount = await Notification.countDocuments({
      user: req.user._id,
      read: false,
    });
    res.json({ notifications, unreadCount });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

const markNotificationRead = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã thông báo không hợp lệ.' });
    }
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: { read: true } },
      { new: true }
    );
    if (!notification) {
      return res.status(404).json({ message: 'Không tìm thấy thông báo.' });
    }
    res.json(notification);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const markAllNotificationsRead = async (req, res) => {
  try {
    await Notification.updateMany({ user: req.user._id, read: false }, { $set: { read: true } });
    res.json({ message: 'Đã đánh dấu tất cả là đã đọc.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

module.exports = { getNotifications, markNotificationRead, markAllNotificationsRead };
