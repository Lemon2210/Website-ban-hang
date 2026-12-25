const express = require('express');
const router = express.Router();
const { handleAssistantChat } = require('../controllers/chatbotAssistantController');
const { optionalAuth, protect, admin } = require('../middleware/authMiddleware');
const rateLimit = require('../middleware/rateLimit');

const chatLimiter = rateLimit({ windowMs: 5 * 60 * 1000, max: 60, message: 'Bạn gửi tin nhắn quá nhanh, vui lòng thử lại sau ít phút.' });

// Route này sẽ được gọi từ Frontend (ChatbotWidget.js)
router.post('/chat', chatLimiter, optionalAuth, handleAssistantChat);
// Bản thử trong Phòng thử nghiệm (StylePreviewPage -> ChatbotPreviewPanel), chỉ admin.
router.post('/chat-preview', chatLimiter, protect, admin, handleAssistantChat);

module.exports = router;