import React, { useEffect, useRef, useState } from 'react';
import { Button, Card, Form, InputGroup, Spinner, Image } from 'react-bootstrap';
import { Send, X, Trash } from 'react-bootstrap-icons';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { getDiscountedPrice } from '../utils/pricing';

const ChatbotMark = ({ size = 28, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
    focusable="false"
  >
    <path
      d="M16 6.25C10.62 6.25 6.25 10.08 6.25 14.8c0 2.1 1.03 4.06 2.78 5.54l-1.28 4.41 5.18-1.82c.97.27 2 .43 3.07.43 5.38 0 9.75-3.83 9.75-8.56 0-4.72-4.37-8.55-9.75-8.55Z"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
    <path
      d="M16 10.2l1.2 3.6 3.6 1.2-3.6 1.2L16 19.8l-1.2-3.6L11.2 15l3.6-1.2L16 10.2Z"
      fill="currentColor"
    />
  </svg>
);

const DEFAULT_MESSAGE = {
  text: 'Xin chào! Mình là trợ lý của LEMON FASHION. Bạn có thể hỏi mình về sản phẩm, size, phối đồ, phí ship hoặc đơn hàng nhé!',
  isBot: true,
};

const QUICK_REPLIES = ['Tìm áo polo', 'Tư vấn size', 'Phối đồ', 'Sốp còn bán vớ không?', 'Mã giảm giá', 'Kiểm tra đơn hàng'];

const createId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const readHistory = (key) => {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(-50);
  } catch {
    // Bỏ qua dữ liệu hỏng trong localStorage.
  }
  return [DEFAULT_MESSAGE];
};

const readSessionId = (key) => {
  try {
    const saved = localStorage.getItem(key);
    if (saved) return saved;
    const created = createId();
    localStorage.setItem(key, created);
    return created;
  } catch {
    return createId();
  }
};

const renderMessageText = (text) => {
  const lines = String(text || '').split('\n');
  return lines.map((line, lineIndex) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
    return (
      <React.Fragment key={lineIndex}>
        {parts.map((part, index) =>
          part.startsWith('**') && part.endsWith('**') ? (
            <strong key={index}>{part.slice(2, -2)}</strong>
          ) : (
            <React.Fragment key={index}>{part}</React.Fragment>
          )
        )}
        {lineIndex < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
};

export default function ChatbotWidget() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const storageKey = `lemon_chat_history_${user?._id || 'guest'}`;
  const sessionKey = `lemon_chat_session_${user?._id || 'guest'}`;

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState(() => readHistory(storageKey));
  const [historyKey, setHistoryKey] = useState(storageKey);
  const [sessionId, setSessionId] = useState(() => readSessionId(sessionKey));
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const messagesEndRef = useRef(null);

  useEffect(() => {
    setMessages(readHistory(storageKey));
    setHistoryKey(storageKey);
    setSessionId(readSessionId(sessionKey));
  }, [storageKey, sessionKey]);

  useEffect(() => {
    if (historyKey !== storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-50)));
    } catch {
      // Không lưu được lịch sử cũng không chặn chat.
    }
  }, [messages, historyKey, storageKey]);

  useEffect(() => {
    if (!isOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  const sendMessage = async (rawText) => {
    const text = String(rawText || '').trim();
    if (!text || isLoading) return;

    setMessages((prev) => [...prev, { text, isBot: false }]);
    setInputValue('');
    setIsLoading(true);

    try {
      const headers = user?.token ? { Authorization: `Bearer ${user.token}` } : {};
      const { data } = await api.post(
        '/webhook/chat',
        { message: text, sessionId },
        { headers }
      );
      if (data.sessionId && data.sessionId !== sessionId) {
        setSessionId(data.sessionId);
        try {
          localStorage.setItem(sessionKey, data.sessionId);
        } catch {
          // Bỏ qua nếu không ghi được localStorage.
        }
      }
      setMessages((prev) => [
        ...prev,
        {
          text: data.reply || 'Mình chưa có câu trả lời cho câu hỏi này.',
          isBot: true,
          products: Array.isArray(data.products) ? data.products : [],
        },
      ]);
    } catch (error) {
      console.error(error);
      setMessages((prev) => [...prev, { text: 'Lỗi kết nối server.', isBot: true }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    sendMessage(inputValue);
  };

  const clearHistory = () => {
    setMessages([DEFAULT_MESSAGE]);
    const newSessionId = createId();
    setSessionId(newSessionId);
    try {
      localStorage.removeItem(storageKey);
      localStorage.setItem(sessionKey, newSessionId);
    } catch {
      // Bỏ qua.
    }
  };

  const handleProductClick = (productId) => {
    navigate(`/product/${productId}`);
  };

  return (
    <div className="chatbot-root">
      {!isOpen && (
        <Button
          variant="primary"
          className="rounded-circle shadow-lg d-flex align-items-center justify-content-center chatbot-launcher"
          style={{ marginLeft: 'auto' }}
          onClick={() => setIsOpen(true)}
          aria-label="Mở trợ lý ảo"
          title="Trợ lý LEMON FASHION"
        >
          <ChatbotMark size={30} />
        </Button>
      )}

      {isOpen && (
        <Card className="chatbot-panel shadow-lg border-0">
          <Card.Header className="bg-primary text-white d-flex justify-content-between align-items-center py-3">
            <div className="d-flex align-items-center gap-2">
              <ChatbotMark size={24} />
              <span className="fw-bold">Trợ lý LEMON</span>
            </div>
            <div className="d-flex align-items-center gap-1">
              <Button
                variant="link"
                className="text-white p-1"
                onClick={clearHistory}
                aria-label="Xóa lịch sử trò chuyện"
                title="Xóa hội thoại"
              >
                <Trash size={18} aria-hidden="true" />
              </Button>
              <Button
                variant="link"
                className="text-white p-0"
                onClick={() => setIsOpen(false)}
                aria-label="Đóng trợ lý ảo"
              >
                <X size={28} aria-hidden="true" />
              </Button>
            </div>
          </Card.Header>

          <Card.Body className="flex-grow-1 overflow-auto bg-light" style={{ padding: '15px' }}>
            {messages.map((msg, index) => (
              <div
                key={index}
                className={`d-flex flex-column mb-3 ${msg.isBot ? 'align-items-start' : 'align-items-end'}`}
              >
                <div className={`d-flex ${msg.isBot ? 'flex-row' : 'flex-row-reverse'} w-100`}>
                  {msg.isBot && (
                    <div
                      className="bg-white rounded-circle d-flex align-items-center justify-content-center me-2 shadow-sm flex-shrink-0"
                      style={{ width: 32, height: 32 }}
                    >
                      <ChatbotMark size={20} className="text-primary" />
                    </div>
                  )}
                  <div
                    className={`p-3 rounded-3 shadow-sm ${msg.isBot ? 'bg-white text-dark' : 'bg-primary text-white'}`}
                    style={{ maxWidth: '85%', fontSize: '0.95rem' }}
                  >
                    <div>{renderMessageText(msg.text)}</div>
                  </div>
                </div>

                {msg.isBot && msg.products && msg.products.length > 0 && (
                  <div className="mt-2 ms-5" style={{ width: '85%' }}>
                    {msg.products.map((prod) => {
                      const finalPrice = getDiscountedPrice(prod.price, prod.discount);
                      return (
                        <div
                          key={prod._id}
                          role="button"
                          tabIndex={0}
                          aria-label={`Xem sản phẩm ${prod.name}`}
                          className="bg-white p-2 mb-2 rounded border shadow-sm d-flex align-items-center"
                          style={{ cursor: 'pointer', transition: '0.2s' }}
                          onClick={() => handleProductClick(prod._id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleProductClick(prod._id);
                            }
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f8f9fa')}
                          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'white')}
                        >
                          <Image
                            src={prod.image || 'https://via.placeholder.com/50'}
                            alt={prod.name}
                            rounded
                            style={{ width: '50px', height: '50px', objectFit: 'cover' }}
                          />
                          <div className="ms-2 flex-grow-1" style={{ minWidth: 0 }}>
                            <div className="fw-bold text-truncate" style={{ fontSize: '0.9rem' }}>
                              {prod.name}
                            </div>
                            <div className="text-danger small fw-bold">
                              {finalPrice.toLocaleString('vi-VN')}₫
                              {prod.discount > 0 && (
                                <span
                                  className="text-muted ms-1 text-decoration-line-through"
                                  style={{ fontSize: '0.8em' }}
                                >
                                  {Number(prod.price || 0).toLocaleString('vi-VN')}₫
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="text-start text-muted ms-5 small">
                <Spinner animation="dots" size="sm" /> Trợ lý đang tìm...
              </div>
            )}

            <div className="d-flex flex-wrap gap-2 mt-2 ms-5">
              {QUICK_REPLIES.map((reply) => (
                <Button
                  key={reply}
                  type="button"
                  size="sm"
                  variant="outline-primary"
                  className="rounded-pill bg-white"
                  disabled={isLoading}
                  onClick={() => sendMessage(reply)}
                >
                  {reply}
                </Button>
              ))}
            </div>

            <div ref={messagesEndRef} />
          </Card.Body>

          <Card.Footer className="bg-white p-2">
            <Form onSubmit={handleSendMessage}>
              <InputGroup>
                <Form.Control
                  placeholder="Nhập tin nhắn..."
                  aria-label="Nhập tin nhắn cho trợ lý ảo"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  className="border-0 bg-light"
                  style={{ boxShadow: 'none' }}
                />
                <Button variant="white" type="submit" disabled={!inputValue.trim() || isLoading} aria-label="Gửi tin nhắn">
                  <Send className="text-primary" aria-hidden="true" />
                </Button>
              </InputGroup>
            </Form>
          </Card.Footer>
        </Card>
      )}
    </div>
  );
}
