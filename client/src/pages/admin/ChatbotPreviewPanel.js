import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api';
import { getDiscountedPrice } from '../../utils/pricing';

const QUICK_MESSAGES = [
  'Có sản phẩm nào mới không?',
  'Sốp còn bán vớ không?',
  'Áo polo có size M không?',
  'Tư vấn size: cao 1m70 nặng 60kg',
  'Áo sơ mi mặc với quần gì đẹp?',
  'Có set đồ công sở không?',
  'Ship về Hà Nội bao nhiêu?',
  'Mã giảm giá',
  'Shop có địa chỉ ở đâu?',
  'Kiểm tra đơn hàng',
];

const createSessionId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const renderText = (text) => String(text || '').split('\n').map((line, lineIndex, lines) => (
  <React.Fragment key={lineIndex}>
    {line.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, index) => (
      part.startsWith('**') && part.endsWith('**')
        ? <strong key={index}>{part.slice(2, -2)}</strong>
        : <React.Fragment key={index}>{part}</React.Fragment>
    ))}
    {lineIndex < lines.length - 1 && <br />}
  </React.Fragment>
));

export default function ChatbotPreviewPanel({ token }) {
  const [messages, setMessages] = useState([{
    from: 'bot',
    text: 'Xin chào! Đây là bản thử trợ lý nội bộ. Bạn thử hỏi về sản phẩm mới, hàng bán chạy, tìm mẫu chưa bán, size, phối đồ, set/combo, phí ship theo khu vực, đơn hàng, mã giảm giá hoặc thông tin cửa hàng nhé.',
    products: [],
  }]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const sessionId = useRef(createSessionId());

  const send = async (rawText) => {
    const text = String(rawText || '').trim();
    if (!text || loading) return;
    setMessages((current) => [...current, { from: 'user', text, products: [] }]);
    setInput('');
    setLoading(true);
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const { data } = await api.post(
        '/webhook/chat-preview',
        { message: text, sessionId: sessionId.current },
        { headers }
      );
      if (data.sessionId) sessionId.current = data.sessionId;
      setMessages((current) => [...current, {
        from: 'bot',
        text: data.reply || 'Mình chưa có câu trả lời cho câu hỏi này.',
        products: Array.isArray(data.products) ? data.products : [],
      }]);
    } catch (error) {
      setMessages((current) => [...current, {
        from: 'bot',
        text: error.response?.data?.message || 'Không kết nối được bản thử. Bạn thử lại sau nhé.',
        products: [],
      }]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    send(input);
  };

  return (
    <section className="style-preview-section" aria-labelledby="chat-preview-title">
      <div className="style-preview-section-heading">
        <div>
          <h2 id="chat-preview-title">Trợ lý ảo AI — bản thử</h2>
          <p>Trợ lý nội bộ mới chạy song song, chưa thay đổi chatbot chính thức trên trang khách.</p>
        </div>
      </div>

      <div className="chat-preview">
        <div className="chat-preview-log" role="log" aria-live="polite" aria-label="Hội thoại thử trợ lý ảo">
          {messages.map((message, index) => (
            <div key={index} className={`chat-preview-row ${message.from}`}>
              <div className="chat-preview-bubble">
                <div>{renderText(message.text)}</div>
                {message.products?.length > 0 && (
                  <div className="chat-preview-products">
                    {message.products.map((product) => {
                      const finalPrice = getDiscountedPrice(product.price, product.discount || 0);
                      return (
                        <Link key={product._id} className="chat-preview-product" to={`/product/${product._id}`}>
                          {product.image && <img src={product.image} alt={product.name} loading="lazy" />}
                          <strong>{product.name}</strong>
                          <span>
                            {finalPrice.toLocaleString('vi-VN')}₫
                            {product.discount > 0 ? ` · -${product.discount}%` : ''}
                          </span>
                          <span>{product.stock > 0 ? `Còn ${product.stock} sản phẩm` : 'Tạm hết hàng'}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && <p className="style-preview-state" role="status">Trợ lý đang tìm câu trả lời…</p>}
        </div>

        <div className="chat-preview-quick">
          {QUICK_MESSAGES.map((message) => (
            <button key={message} type="button" disabled={loading} onClick={() => send(message)}>
              {message}
            </button>
          ))}
        </div>

        <form className="chat-preview-form" onSubmit={handleSubmit}>
          <input
            type="text"
            aria-label="Nhập câu hỏi thử cho trợ lý ảo"
            placeholder="Ví dụ: Sốp còn bán vớ không? / Áo polo có size M không? / Ship về Hà Nội bao nhiêu?"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <button className="style-preview-ghost-button" type="submit" disabled={!input.trim() || loading}>
            Gửi
          </button>
        </form>
      </div>
    </section>
  );
}
