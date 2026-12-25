const Notification = require('../models/Notification');

const notifyUser = async (userId, { title, message, type = 'system', link = '' }) => {
  if (!userId) return;
  try {
    await Notification.create({ user: userId, title, message, type, link });
  } catch (error) {
    console.error('Không thể tạo thông báo:', error.message);
  }
};

module.exports = { notifyUser };
