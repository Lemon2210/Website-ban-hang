const crypto = require('crypto');
const dialogflow = require('dialogflow');
const path = require('path');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const Order = require('../models/Order');
const Coupon = require('../models/Coupon');
const { normalizeText } = require('../utils/search');

// --- CẤU HÌNH DIALOGFLOW ---
const PROJECT_ID = 'ecommercechatbot-ysae';

let credentials = null;
try {
  if (process.env.DIALOGFLOW_KEY_JSON) {
    credentials = JSON.parse(process.env.DIALOGFLOW_KEY_JSON);
  } else {
    credentials = require(path.join(__dirname, '../dialogflow-key.json'));
  }
} catch (e) {
  console.error('Không tìm thấy cấu hình Dialogflow, dùng trợ lý nội bộ.');
}

let sessionClient = null;
if (credentials) {
  try {
    sessionClient = new dialogflow.SessionsClient({
      projectId: PROJECT_ID,
      credentials,
    });
  } catch (error) {
    console.error('Không khởi tạo được Dialogflow:', error.message);
  }
}

const ORDER_STATUS_LABELS = {
  Pending: 'Chờ xử lý',
  Processing: 'Đang chuẩn bị',
  Shipping: 'Đang giao',
  Delivered: 'Đã giao',
  Cancelled: 'Đã hủy',
};

const PAYMENT_STATUS_LABELS = {
  Unpaid: 'Chưa thanh toán',
  Paid: 'Đã thanh toán',
  Refunded: 'Đã hoàn tiền',
  Failed: 'Thanh toán lỗi',
};

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// --- CÁC HÀM HỖ TRỢ ---
const calculateSize = (height, weight) => {
    let size = 'L';
    if (height < 3) height = height * 100;
    if (height < 160 && weight < 53) size = 'XS';
    else if (height < 165 && weight < 60) size = 'S';
    else if (height < 170 && weight < 65) size = 'M';
    else if (height < 175 && weight < 75) size = 'L';
    else if (height < 180 && weight < 85) size = 'XL';
    else size = 'XXL';
    return size;
};

const detectLocalIntent = (rawMessage) => {
    const message = String(rawMessage || '').toLowerCase();

    if (/(size|kích thước|kich thuoc|chiều cao|chieu cao|cân nặng|can nang)/i.test(message)) {
        return { intentName: 'consult_size', fields: {} };
    }

    if (/(đơn hàng|don hang|kiểm tra đơn|kiem tra don|mã đơn|ma don|order)/i.test(message)) {
        const match = rawMessage.match(/[0-9a-fA-F]{24}/)
            || rawMessage.match(/(?:đơn|don|mã|ma|order)[^0-9a-zA-Z]{0,5}([0-9a-fA-F]{4,24})/i);
        return {
            intentName: 'check_order_status',
            fields: { order_id: { stringValue: match ? (match[1] || match[0]) : '' } },
        };
    }

    if (/(còn hàng|con hang|tồn kho|ton kho|hết hàng|het hang)/i.test(message)) {
        return { intentName: 'check_stock', fields: {} };
    }

    if (/(mã giảm|ma giam|coupon|voucher)/i.test(message)) {
        return { intentName: 'check_coupon', fields: {} };
    }

    if (/(khuyến mãi|khuyen mai|giảm giá|giam gia|sale|ưu đãi|uu dai)/i.test(message)) {
        return { intentName: 'check_promotion', fields: {} };
    }

    if (/(tìm|tim|gợi ý|goi y|mua|sản phẩm|san pham|áo|ao|quần|quan|váy|vay|hoodie|polo|sơ mi|so mi|thun|khoác|khoac|bra)/i.test(message)) {
        const productKeywords = [
            { regex: /polo/i, value: 'polo' },
            { regex: /hoodie/i, value: 'hoodie' },
            { regex: /sơ mi|so mi/i, value: 'sơ mi' },
            { regex: /áo thun|ao thun|thun/i, value: 'thun' },
            { regex: /áo khoác|ao khoac|khoác|khoac/i, value: 'khoác' },
            { regex: /quần|quan/i, value: 'quần' },
            { regex: /váy|vay/i, value: 'váy' },
            { regex: /bra/i, value: 'bra' },
        ];
        const found = productKeywords.find((item) => item.regex.test(rawMessage));
        return {
            intentName: 'recommend_product',
            fields: { product_type: { stringValue: found ? found.value : '' } },
        };
    }

    return null;
};

const getFieldValue = (fields, key) => (fields && fields[key] && fields[key].stringValue) || '';

const mapProductCard = (product, inventoryItem) => {
    let displayImage = product.image;
    let displayPrice = product.price;

    if (inventoryItem) {
        if (!displayImage) displayImage = inventoryItem.imageUrl;
        if (!displayPrice) displayPrice = inventoryItem.price;
    }
    if (!displayImage) displayImage = 'https://via.placeholder.com/150?text=No+Image';

    return {
        _id: product._id,
        name: product.name,
        discount: product.discount,
        image: displayImage,
        price: displayPrice,
    };
};

// Lấy inventory 1 lần cho cả danh sách sản phẩm, tránh N+1.
const mapProductCards = async (products) => {
    if (products.length === 0) return [];
    const inventories = await Inventory.find({ product: { $in: products.map((product) => product._id) } })
        .select('product imageUrl price')
        .lean();
    const byProduct = new Map();
    for (const inventory of inventories) {
        const key = String(inventory.product);
        if (!byProduct.has(key)) byProduct.set(key, inventory);
    }
    return products.map((product) => mapProductCard(product, byProduct.get(String(product._id))));
};

// --- HÀM XỬ LÝ CHÍNH ---
const handleChatbotRequest = async (req, res) => {
  try {
    const message = String(req.body.message || '').trim().slice(0, 500);
    const sessionId = String(req.body.sessionId || '').trim().slice(0, 100) || crypto.randomUUID();
    if (!message) {
      return res.status(400).json({ reply: 'Bạn vui lòng nhập tin nhắn.' });
    }

    let intentName = '';
    let parameters = {};
    let defaultBotReply = '';

    if (sessionClient) {
      try {
        const sessionPath = sessionClient.sessionPath(PROJECT_ID, sessionId);
        const responses = await sessionClient.detectIntent({
          session: sessionPath,
          queryInput: {
            text: { text: message, languageCode: 'vi-VN' },
          },
        });
        const result = responses[0].queryResult;
        intentName = result.intent?.displayName || '';
        parameters = result.parameters?.fields || {};
        defaultBotReply = result.fulfillmentText || '';
      } catch (error) {
        console.error('Dialogflow Error:', error.message);
      }
    }

    if (!intentName || intentName === 'Default Fallback Intent') {
      const localIntent = detectLocalIntent(message);
      if (localIntent) {
        intentName = localIntent.intentName;
        parameters = localIntent.fields;
      }
    }

    let finalResponse = defaultBotReply || "Mình chưa hiểu ý bạn. Bạn có thể hỏi về sản phẩm, tính size, khuyến mãi, mã giảm giá hoặc kiểm tra đơn hàng nhé!";
    let recommendedProducts = [];

    // --- XỬ LÝ LOGIC THEO INTENT ---
    switch (intentName) {
      case 'check_stock': {
        const normalizedMessage = normalizeText(message);
        const stopWords = new Set([
          'con', 'hang', 'khong', 'san', 'pham', 'kiem', 'tra', 'ton', 'kho',
          'bao', 'nhieu', 'muon', 'mua', 'shop', 'co', 'vay', 'the', 'nao', 'gi',
        ]);
        const tokens = normalizedMessage
          .split(/\s+/)
          .filter((token) => token.length >= 2 && !stopWords.has(token))
          .slice(0, 6);
        let productFound = null;
        if (tokens.length > 0) {
          const regexes = tokens.map((token) => buildSearchRegex(token)).filter(Boolean);
          const candidates = regexes.length > 0
            ? await Product.find({ $or: regexes.map((regex) => ({ name: regex })) })
              .select('name')
              .limit(50)
              .lean()
            : [];
          productFound = candidates
            .filter((product) => normalizedMessage.includes(normalizeText(product.name)))
            .sort((a, b) => normalizeText(b.name).length - normalizeText(a.name).length)[0] || null;
        }

        if (productFound) {
            const inventory = await Inventory.find({ product: productFound._id }).select('stock').lean();
            const totalStock = inventory.reduce((acc, item) =>
                acc + (item.stock || []).reduce((sAcc, s) => sAcc + (Number(s.quantity) || 0), 0), 0
            );

            if (totalStock > 0) {
                finalResponse = `Sản phẩm **${productFound.name}** hiện còn **${totalStock}** cái. Bạn đặt ngay kẻo hết nhé!`;
            } else {
                finalResponse = `Tiếc quá, **${productFound.name}** hiện đang tạm hết hàng rồi ạ.`;
            }
        } else {
            finalResponse = "Bạn muốn kiểm tra sản phẩm nào? Vui lòng nhập đúng tên sản phẩm (Ví dụ: Áo Polo).";
        }
        break;
      }

      case 'consult_size': {
        const numbers = message.match(/\d+(\.\d+)?/g);
        if (numbers && numbers.length >= 2) {
            let height = parseFloat(numbers[0]);
            let weight = parseFloat(numbers[1]);
            if (height < weight && weight > 100) [height, weight] = [weight, height];

            const size = calculateSize(height, weight);
            finalResponse = `AI tính toán: Với ${height}cm, ${weight}kg, bạn mặc size **${size}** là đẹp nhất!`;
        } else {
            finalResponse = "Để mình tính size cho, bạn cho mình xin Chiều cao và Cân nặng nhé?";
        }
        break;
      }

      case 'check_order_status': {
        const orderCode = getFieldValue(parameters, 'order_id').replace(/^#/, '').trim().slice(0, 24);
        if (!req.user) {
            finalResponse = "Vui lòng đăng nhập để kiểm tra trạng thái đơn hàng của bạn nhé.";
        } else if (!orderCode) {
            finalResponse = "Bạn vui lòng cung cấp mã đơn hàng để mình kiểm tra nhé.";
        } else {
            try {
                const order = await Order.findOne({
                    user: req.user._id,
                    $expr: {
                        $regexMatch: {
                            input: { $toString: '$_id' },
                            regex: escapeRegex(orderCode),
                            options: 'i',
                        },
                    },
                }).sort({ createdAt: -1 });
                if (order) {
                    const statusLabel = ORDER_STATUS_LABELS[order.status] || order.status;
                    const paymentLabel = PAYMENT_STATUS_LABELS[order.paymentStatus] || order.paymentStatus;
                    finalResponse = `Đơn hàng **#${String(order._id).slice(-6).toUpperCase()}** hiện tại **${statusLabel}**. Thanh toán: ${paymentLabel}. Tổng tiền: ${order.totalPrice.toLocaleString('vi-VN')}đ.`;
                } else {
                    finalResponse = `Không tìm thấy đơn hàng **${orderCode}** trong tài khoản của bạn ạ.`;
                }
            } catch (err) {
                finalResponse = "Mã đơn hàng không hợp lệ.";
            }
        }
        break;
      }

      case 'recommend_product': {
        const keyword = getFieldValue(parameters, 'product_type');
        let query = {};
        if (keyword) {
            query = { name: { $regex: escapeRegex(keyword), $options: 'i' } };
        }

        const rawProducts = await Product.find(query)
                                      .sort({ createdAt: -1 })
                                      .limit(3)
                                      .select('name price image discount _id');

        if (rawProducts.length > 0) {
            finalResponse = `Dạ, shop gửi bạn 3 mẫu ${keyword ? keyword : 'mới nhất'} đang HOT tại shop ạ:`;
            recommendedProducts = await mapProductCards(rawProducts);
        } else {
            finalResponse = `Tiếc quá, shop hiện chưa tìm thấy mẫu "${keyword}" nào. Bạn thử tìm từ khóa khác xem sao nhé?`;
        }
        break;
      }

      case 'check_promotion': {
        const saleProducts = await Product.find({ discount: { $gt: 0 } })
                                          .sort({ discount: -1, createdAt: -1 })
                                          .limit(3)
                                          .select('name price image discount _id');

        if (saleProducts.length > 0) {
            finalResponse = "Dạ, đây là các sản phẩm đang có KHUYẾN MÃI TỐT NHẤT tại shop ạ. Bạn xem thử nhé:";
            recommendedProducts = await mapProductCards(saleProducts);
        } else {
            finalResponse = "Tiếc quá, hiện tại shop chưa có chương trình khuyến mãi nào. Bạn quay lại sau nhé!";
        }
        break;
      }

      case 'check_coupon': {
        if (!req.user) {
            finalResponse = "Bạn vui lòng đăng nhập để xem mã giảm giá đang áp dụng cho tài khoản của mình nhé.";
            break;
        }
        try {
            const activeCoupon = await Coupon.findOne({
                isActive: true,
                expirationDate: { $gt: new Date() },
                $or: [
                    { usageLimit: null },
                    { $expr: { $lt: ['$usedCount', '$usageLimit'] } },
                ],
            }).sort({ createdAt: -1 });

            if (activeCoupon) {
                const dateStr = new Date(activeCoupon.expirationDate).toLocaleDateString('vi-VN');
                const discountText = activeCoupon.type === 'percent'
                    ? `${activeCoupon.value}%`
                    : `${Number(activeCoupon.value).toLocaleString('vi-VN')}đ`;
                const minOrderText = activeCoupon.minOrderValue > 0
                    ? ` cho đơn từ ${Number(activeCoupon.minOrderValue).toLocaleString('vi-VN')}đ`
                    : '';
                finalResponse = `🎁 Tin vui cho bạn! Shop đang có mã **${activeCoupon.code}** giảm **${discountText}**${minOrderText}. Hạn dùng đến ${dateStr}. Bạn nhập mã này ở bước thanh toán nhé!`;
            } else {
                finalResponse = "Tiếc quá, hiện tại shop chưa có mã giảm giá nào công khai. Bạn theo dõi Fanpage để săn mã đợt sau nhé!";
            }
        } catch (err) {
            console.error("Lỗi tìm coupon:", err);
            finalResponse = "Hệ thống đang kiểm tra mã, bạn thử lại sau chút xíu nhé.";
        }
        break;
      }

      default:
        break;
    }

    res.json({
        reply: finalResponse,
        products: recommendedProducts,
        sessionId,
    });

  } catch (error) {
    console.error('Chatbot Error:', error);
    res.status(500).json({ reply: "Hệ thống đang bận, bạn thử lại sau nhé!" });
  }
};

module.exports = { handleChatbotRequest };
