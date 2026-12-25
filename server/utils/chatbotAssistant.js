const { normalizeText, buildSearchRegex } = require('./search');

const COLOR_LABELS = {
  Black: 'đen',
  White: 'trắng',
  Navy: 'xanh navy',
  Red: 'đỏ',
  Green: 'xanh lá',
  Gray: 'xám',
  Beige: 'be',
};

const KEYWORD_LABELS = {
  'ao dai': 'áo dài',
  'ao len': 'áo len',
  'ao vest': 'áo vest',
  'so mi': 'sơ mi',
  polo: 'áo polo',
  hoodie: 'hoodie',
  thun: 'áo thun',
  khoac: 'áo khoác',
  'chan vay': 'chân váy',
  vay: 'váy/đầm',
  'do ngu': 'đồ ngủ',
  'do bo': 'bộ đồ',
  'do lot': 'đồ lót',
  bra: 'áo lót/bra',
  'tat vo': 'tất/vớ',
  quan: 'quần',
  giay: 'giày/dép',
  tui: 'túi',
  khan: 'khăn',
  kinh: 'kính',
  'phu kien': 'phụ kiện',
  ao: 'áo',
};

const GENDER_LABELS = {
  Men: 'nam',
  Women: 'nữ',
  Unisex: 'unisex',
  Kids: 'trẻ em',
};

const PRODUCT_PATTERNS = [
  ['polo', /\bpolo\b/],
  ['hoodie', /\bhoodie\b/],
  ['so mi', /\bso mi\b/],
  ['thun', /\b(thun|t-shirt|tshirt)\b/],
  ['khoac', /\b(khoac|jacket)\b/],
  ['ao dai', /\bao dai\b/],
  ['ao len', /\b(ao len|sweater|cardigan)\b/],
  ['ao vest', /\b(ao vest|vest|blazer|suit)\b/],
  ['chan vay', /\b(chan vay|skirt)\b/],
  ['vay', /\b(vay|dam|dress)\b/],
  ['do ngu', /\b(do ngu|pijama|pyjama)\b/],
  ['do bo', /\b(do bo|bo do|jumpsuit|romper)\b/],
  ['do lot', /\b(do lot|ao lot|underwear|boxer|brief)\b/],
  ['bra', /\bbra\b/],
  ['tat vo', /\b(?:ban|mua|co|con|tim|doi)\s+(?:tat|vo)\b/],
  ['quan', /\b(quan|short|shorts|jeans|jean)\b/],
  ['phu kien', /\b(phu kien|non|mu|that lung)\b/],
  ['giay', /\b(giay|sneaker|sandal)\b/],
  ['tui', /\b(tui xach|tui deo|balo|backpack|bag)\b/],
  ['khan', /\b(khan|scarf)\b/],
  ['kinh', /\b(kinh|sunglasses)\b/],
  ['ao', /\bao\b/],
];

// Từ có dấu dễ nhầm khi bỏ dấu ("vớ" -> "vo" trùng "vợ"), nên nhận diện trên chữ gốc trước.
const RAW_PRODUCT_PATTERNS = [
  ['tat vo', /(^|\s)vớ(?=\s|$|[,.!?/])|(^|\s)tất(?!\s+cả)(?=\s|$|[,.!?/])/],
  ['giay', /(^|\s)dép(?=\s|$|[,.!?])/],
];

const STOP_WORDS = new Set([
  'tim', 'goi', 'y', 'mua', 'san', 'pham', 'cho', 'minh', 'toi', 'ban', 'shop', 'ad', 'oi',
  'co', 'khong', 'con', 'hang', 'ton', 'kho', 'kiem', 'tra', 'gia', 'bao', 'nhieu', 'duoi',
  'tren', 'tu', 'den', 'khoang', 'da', 'thieu', 'nho', 'hon', 'it', 'nhat', 're', 'moi',
  'chay', 'cua', 'va', 'voi', 'nhe', 'nha', 'giup', 'muon', 'nao', 'the', 'mot', 'cai', 'chiec',
  'mau', 'size', 'mac', 'vua', 'hop', 'nam', 'nu', 'tre', 'em', 'kids', 'men', 'women',
  'unisex', 'black', 'white', 'navy', 'red', 'green', 'gray', 'grey', 'beige', 'cream', 'kem',
  'do', 'den', 'trang', 'xam', 'xanh', 'la', 'dam', 'be', 'cao', 'nang', 'can', 'kg', 'cm', 'kich', 'thuoc',
  'form', 'tinh', 'van', 'chon', 'giu', 'xem', 'thu', 'nhi', 'xin', 'chao', 'hello', 'hi', 'hey',
  'alo', 'cam', 'on', 'thank', 'thanks', 'tks', 'ship', 'giao', 'van', 'chuyen', 'freeship',
  'thanh', 'toan', 'doi', 'tra', 'hoan', 'bao', 'hanh', 'ma', 'giam', 'coupon', 'voucher',
  'uu', 'dai', 'khuyen', 'mai', 'sale', 'momo', 'cod', 'vnd', 'dong', 'tien', 'giup', 'voi',
  'cac', 'nhung', 'mau', 'loai', 'kieu', 'dang', 'co', 'khong', 'a', 'ha', 'nhi', 'nhe',
  'gi', 'nay', 'hien', 'dang', 'thoi', 'xem', 'the', 'sao',
  'sop', 'gui', 'hinh', 'anh', 'that', 'chup', 'like', 'dau', 'nhi', 'a', 'oi',
]);

const COUPON_WORD_BLACKLIST = new Set([
  'giam', 'gia', 'nao', 'gi', 'co', 'khong', 'con', 'het', 'han', 'dung', 'bao', 'nhieu',
  'shop', 'cho', 'toi', 'minh', 'duoc', 'ap', 'ma', 'uu', 'dai', 'khuyen', 'mai', 'coupon',
  'voucher', 'vnd', 'ship', 'freeship', 'sale', 'cod', 'momo',
]);

const KNOWN_LOCATIONS = [
  'Hà Nội', 'Hồ Chí Minh', 'TP.HCM', 'TP HCM', 'Sài Gòn', 'Đà Nẵng', 'Hải Phòng', 'Cần Thơ',
  'Bình Dương', 'Đồng Nai', 'Vũng Tàu', 'Bà Rịa', 'Khánh Hòa', 'Nha Trang', 'Nghệ An', 'Vinh',
  'Thanh Hóa', 'Huế', 'Đà Lạt', 'Lâm Đồng', 'Quảng Ninh', 'Hạ Long', 'Hải Dương', 'Bắc Ninh',
  'Quảng Nam', 'Bình Định', 'Phú Yên', 'Ninh Bình', 'Nam Định', 'Thái Bình', 'Hưng Yên',
  'Thái Nguyên', 'Lạng Sơn', 'Bình Thuận', 'Kiên Giang', 'Cà Mau', 'Long An', 'Tiền Giang',
  'Bến Tre', 'An Giang', 'Sóc Trăng', 'Bạc Liêu', 'Trà Vinh', 'Vĩnh Long', 'Đồng Tháp', 'Hậu Giang',
  'Tây Ninh', 'Bình Phước', 'Quảng Bình', 'Quảng Trị', 'Hà Tĩnh', 'Phú Thọ', 'Vĩnh Phúc',
];

const LOCATION_ALIASES = {
  'tp.hcm': 'Hồ Chí Minh',
  'tp hcm': 'Hồ Chí Minh',
  hcm: 'Hồ Chí Minh',
  'sài gòn': 'Hồ Chí Minh',
  'hồ chí minh': 'Hồ Chí Minh',
  hn: 'Hà Nội',
};

const KNOWN_LOCATIONS_SORTED = [...KNOWN_LOCATIONS].sort((a, b) => b.length - a.length);

const parseAmount = (raw, unit) => {
  const value = Number(String(raw).replace(',', '.'));
  if (!Number.isFinite(value) || value <= 0) return null;
  if (unit) {
    return Math.round(value * (/^(tr|trieu)/.test(unit) ? 1000000 : 1000));
  }
  return Math.round(value < 1000 ? value * 1000 : value);
};

const parsePriceRange = (rawMessage) => {
  const text = normalizeText(rawMessage);
  const range = text.match(/(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu)?\s*(?:-|den|toi)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu)?/);
  if (range && (range[2] || range[4] || /(gia|khoang)/.test(text))) {
    const unit = range[4] || range[2];
    const minPrice = parseAmount(range[1], range[2] || unit);
    const maxPrice = parseAmount(range[3], range[4] || unit);
    if (minPrice && maxPrice && minPrice > maxPrice) return { minPrice: maxPrice, maxPrice: minPrice };
    return { minPrice, maxPrice };
  }
  const maxMatch = text.match(/(?:duoi|toi da|nho hon|it hon|max)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu)?/);
  const minMatch = text.match(/(?:tren|toi thieu|lon hon|it nhat|tu)\s*(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu)?/);
  return {
    minPrice: minMatch ? parseAmount(minMatch[1], minMatch[2]) : null,
    maxPrice: maxMatch ? parseAmount(maxMatch[1], maxMatch[2]) : null,
  };
};

const extractGender = (rawMessage) => {
  const text = normalizeText(rawMessage);
  const kids = /\b(tre em|tre nho|kids|em be|be|con nho)\b/.test(text);
  const men = /\b(nam|men|boy|con trai)\b/.test(text);
  const women = /\b(nu|women|girl|con gai)\b/.test(text);
  if (kids) return 'Kids';
  if (men && women) return 'Unisex';
  if (women) return 'Women';
  if (men) return 'Men';
  if (/\bunisex\b/.test(text)) return 'Unisex';
  return '';
};

const extractColor = (rawMessage) => {
  const raw = String(rawMessage || '').toLowerCase();
  const text = normalizeText(rawMessage);
  const clothingPrefix = '(?:mau|ao|quan|vay|khoac|thun|polo|so mi)';
  if (/xanh navy|xanh đậm|xanh than|xanh dương|xanh duong/.test(raw) || /\bnavy\b/.test(text)) return 'Navy';
  if (/đỏ/.test(raw) || /\bred\b/.test(text) || new RegExp(`\\b${clothingPrefix}\\s+do\\b`).test(text)) return 'Red';
  if (/đen/.test(raw) || /\bblack\b/.test(text) || new RegExp(`\\b${clothingPrefix}\\s+den\\b`).test(text)) return 'Black';
  if (/trắng/.test(raw) || /\bwhite\b/.test(text) || new RegExp(`\\b${clothingPrefix}\\s+trang\\b`).test(text)) return 'White';
  if (/xám/.test(raw) || /\b(gray|grey)\b/.test(text) || new RegExp(`\\b${clothingPrefix}\\s+xam\\b`).test(text)) return 'Gray';
  if (/xanh/.test(raw) || /\bgreen\b/.test(text)) return 'Green';
  if (/beige|kem/.test(raw) || /\bbe\b/.test(raw) || /\b(beige|cream)\b/.test(text)) return 'Beige';
  return '';
};

const extractSize = (rawMessage) => {
  const text = normalizeText(rawMessage);
  const prefixed = text.match(/\b(?:size|co|con|sz)\s*[:.]?\s*(xxl|xl|xs|m|l|s)\b/);
  if (prefixed) return prefixed[1].toUpperCase();
  const explicit = text.match(/\b(xxl|xl|xs)\b/);
  return explicit ? explicit[1].toUpperCase() : '';
};

const extractProductKeyword = (rawMessage) => {
  const rawLower = String(rawMessage || '').toLowerCase();
  const rawFound = RAW_PRODUCT_PATTERNS.find(([, regex]) => regex.test(rawLower));
  if (rawFound) return rawFound[0];
  const text = normalizeText(rawMessage);
  const found = PRODUCT_PATTERNS.find(([, regex]) => regex.test(text));
  return found ? found[0] : '';
};

const searchTokens = (rawMessage) => {
  const text = normalizeText(rawMessage).replace(/[^a-z0-9\s-]/g, ' ');
  const tokens = text
    .split(/\s+/)
    .map((token) => token.replace(/^-+|-+$/g, ''))
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token) && !/^\d/.test(token) && !/^(xs|xl|xxl)$/.test(token));
  return [...new Set(tokens)].slice(0, 6);
};

const extractCouponCode = (rawMessage) => {
  const raw = String(rawMessage || '');
  const text = normalizeText(raw);
  const couponWords = /(ma giam|ma uu dai|coupon|voucher|nhap ma|giam gia|uu dai)/.test(text);
  const orderWords = /(ma don|don hang|kiem tra don|van don)/.test(text);
  if (orderWords && !couponWords) return '';
  const upperTokens = raw.match(/\b[A-Z][A-Z0-9_-]{2,29}\b/g) || [];
  const strong = upperTokens.find((token) => {
    const lower = token.toLowerCase();
    return !COUPON_WORD_BLACKLIST.has(lower) && (/\d/.test(token) || token.length >= 5);
  });
  if (strong && (couponWords || /\bma\b/.test(text))) return strong;
  const afterMa = text.match(/\bma(?:\s+giam(?:\s+gia)?)?\s+([a-z0-9_-]{3,30})\b/);
  if (afterMa && !COUPON_WORD_BLACKLIST.has(afterMa[1])) return afterMa[1].toUpperCase();
  return '';
};

const extractLocation = (rawMessage) => {
  const raw = String(rawMessage || '');
  const text = normalizeText(raw);
  const known = KNOWN_LOCATIONS_SORTED.find((location) => {
    const key = normalizeText(location);
    return new RegExp(`(^|\\s)${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(text);
  });
  if (known) return LOCATION_ALIASES[normalizeText(known)] || known;
  const match = raw.match(/(?:^|\s)(?:ở|tại|đến|về|tới)\s+([^,.!?;]+)/i);
  if (!match) return '';
  const stopTokens = new Set(['ship', 'phi', 'tien', 'bao', 'nhieu', 'gia', 'tinh', 'thi', 'la', 'khong', 'nhe', 'vay', 'duoc', 'may', 'nao', 'cho', 'toi', 'minh', 'cua', 'voi', 'mat', 'khoang', 'chua', 'nhi', 'oi', 'nha', 'dau']);
  const kept = [];
  for (const word of match[1].trim().split(/\s+/)) {
    if (stopTokens.has(normalizeText(word))) break;
    kept.push(word);
    if (kept.length >= 6) break;
  }
  const location = kept.join(' ').trim();
  return LOCATION_ALIASES[normalizeText(location)] || location;
};

const extractOrderValue = (rawMessage) => {
  const text = normalizeText(rawMessage);
  const words = text.match(/(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu)\b/);
  if (words) return parseAmount(words[1], words[2]);
  const plain = text.match(/\b(\d{1,3}(?:[.,]\d{3})+|\d{4,9})\b/);
  return plain ? Number(plain[1].replace(/[.,]/g, '')) : null;
};

const extractOrderCode = (rawMessage) => {
  const raw = String(rawMessage || '');
  const direct = raw.match(/[#＃]\s*([0-9a-fA-F]{4,24})\b/);
  if (direct) return direct[1];
  const labeled = raw.match(/(?:đơn\s+hàng|don\s+hang|mã\s+đơn|ma\s+don|order)\s*[:#-]?\s*([0-9a-fA-F]{4,24})\b/i);
  if (labeled) return labeled[1];
  const standalone = raw.match(/(?:đơn|don)\s*[:#-]?\s*(?=[0-9a-fA-F]*[a-fA-F])([0-9a-fA-F]{4,24})\b/i);
  if (standalone) return standalone[1];
  const objectId = raw.match(/\b([0-9a-fA-F]{24})\b/);
  return objectId ? objectId[1] : '';
};

const calculateSize = (height, weight) => {
  let h = Number(height);
  const w = Number(weight);
  if (h < 3) h *= 100;
  if (h < 160 && w < 53) return 'XS';
  if (h < 165 && w < 60) return 'S';
  if (h < 170 && w < 65) return 'M';
  if (h < 175 && w < 75) return 'L';
  if (h < 180 && w < 85) return 'XL';
  return 'XXL';
};

const parseBodyMetrics = (rawMessage) => {
  const text = normalizeText(rawMessage);
  let height = null;
  let weight = null;
  const usedRanges = [];
  const tokens = [...text.matchAll(/\d+(?:[.,]\d+)?/g)].map((match) => ({
    value: Number(match[0].replace(',', '.')),
    start: match.index,
    end: match.index + match[0].length,
  }));

  const heightM = text.match(/(\d)(?:[.,](\d+))?\s*m(?=\d|\b)(?:\s*(\d{1,2}))?/);
  if (heightM) {
    const base = Number(heightM[1]);
    if (heightM[2] !== undefined) {
      height = Math.round((base + Number(`0.${heightM[2]}`)) * 100);
    } else {
      const cmPart = heightM[3];
      height = base * 100 + (cmPart ? Number(cmPart.length === 1 ? Number(cmPart) * 10 : cmPart) : 0);
    }
    usedRanges.push([heightM.index, heightM.index + heightM[0].length]);
  } else {
    const heightCm = text.match(/(\d{2,3})\s*cm\b/);
    if (heightCm) {
      height = Number(heightCm[1]);
      usedRanges.push([heightCm.index, heightCm.index + heightCm[0].length]);
    }
  }

  const weightMatch = text.match(/(\d{2,3}(?:[.,]\d+)?)\s*(?:kg|kgs|ki|ky|can)\b/);
  if (weightMatch) {
    weight = Number(weightMatch[1].replace(',', '.'));
    usedRanges.push([weightMatch.index, weightMatch.index + weightMatch[0].length]);
  }

  const remaining = tokens
    .filter((token) => !usedRanges.some(([start, end]) => token.start >= start && token.end <= end))
    .map((token) => token.value);
  const hasMetricWords = /(cao|nang|chieu cao|can nang)/.test(text);

  for (let index = 0; index < remaining.length; index += 1) {
    const value = remaining[index];
    if (height === null && value >= 1 && value <= 2.3) {
      height = Math.round(value * 100);
      continue;
    }
    if (height === null && value >= 80 && value <= 230 && (hasMetricWords || remaining.length >= 2)) {
      height = Math.round(value);
      continue;
    }
    if (weight === null && value >= 10 && value <= 250 && (hasMetricWords || (height !== null && remaining.length >= 2))) {
      weight = Math.round(value * 10) / 10;
    }
  }

  return { height, weight };
};

const detectIntent = (rawMessage) => {
  const text = normalizeText(rawMessage);
  if (!text) return 'fallback';

  const hasProductKeyword = Boolean(extractProductKeyword(rawMessage));
  const productInquiry = /(?:shop|sop|ad|ben)\s+(?:co\s+)?(?:con\s+)?ban\s+[a-z]\w*(?:\s+\w+){0,3}\s+(?:khong|ko)\b|(?:shop|sop|ad|ben)\s+(?:co|con)\s+ban\s+[a-z]/.test(text);
  const substantive = /(size|don|kiem tra|con hang|het hang|ton kho|con mau|ma giam|coupon|voucher|khuyen mai|giam gia|uu dai|ship|giao hang|van chuyen|freeship|thanh toan|cod|momo|doi tra|tra hang|hoan hang|bao hanh|bao nhieu|tim|mua|goi y|san pham|gia|hoodie|polo|thun|khoac|bra|giay|so mi|moi|ban chay|dia chi|cua hang|danh muc|hotline|huy don|form|chat lieu|phoi|combo|set|dat hang|vat|hoa don)/.test(text);

  if (/^(xin chao|chao|hello|hi|hey|alo|shop oi|sop oi|ad oi|ban oi)\b/.test(text) && !substantive && !hasProductKeyword && !productInquiry) return 'greeting';
  if (/^(co ai khong|co ai o day khong)\b/.test(text) && !substantive && !hasProductKeyword && !productInquiry) return 'greeting';
  if (/^(cam on|thank|thanks|tks)\b/.test(text) && !substantive && !hasProductKeyword && !productInquiry) return 'thanks';
  if (/^(tam biet|bye|hen gap lai|chao nhe)\b/.test(text) && !substantive && !hasProductKeyword && !productInquiry) return 'goodbye';

  const couponCode = extractCouponCode(rawMessage);
  if (couponCode || /(ma giam|ma uu dai|coupon|voucher|nhap ma)/.test(text)) return 'check_coupon';

  if (/(huy don|huy hang|huy dat|huy giao dich|cancel|\bhuy\b|muon huy)/.test(text)) return 'cancel_order';
  if (/(doi dia chi|doi so dien thoai|sua don|sua dia chi|thay doi dia chi|thay doi thong tin|chinh dia chi|doi thong tin nhan hang|sua thong tin don)/.test(text)) return 'edit_order';

  if (/(ship\s+(?:ra\s+|di\s+)?nuoc ngoai|giao\s+(?:hang\s+)?(?:ra\s+|di\s+)?nuoc ngoai|gui\s+(?:ra\s+|di\s+)?nuoc ngoai|quoc te)/.test(text)) {
    return 'faq_support';
  }

  const orderCode = extractOrderCode(rawMessage);
  const orderSignal = Boolean(orderCode)
    || /(kiem tra don|don hang|don cua toi|don gan nhat|ma don|tinh trang don|van don|\border\b|don toi)/.test(text);
  const shippingSignal = /(phi ship|phi giao hang|ship bao nhieu|giao hang|van chuyen|freeship|mien phi ship|ship toi|ship ve|phi van chuyen|tien ship|ship den|giao toi|giao den|giao ve|ship cho|phi giao|mien ship|thoi gian giao|giao trong bao lau|ship nhanh|ship lien tinh|\bship\b)/.test(text);
  const explicitOrderTracking = /(kiem tra don|trang thai don|tinh trang don|ma don|don hang cua toi|don cua toi|don gan nhat|don toi|van don)/.test(text);
  const paymentSignal = /(thanh toan|cod|momo|vnpay|chuyen khoan|tra gop|the tin dung|the atm)/.test(text);
  const shippingDetailSignal = /(phi|bao nhieu|freeship|mien phi|mien ship|ship ve|ship den|ship toi|ship cho|giao den|giao ve|giao toi|may ngay|bao lau|thoi gian giao)/.test(text);

  if (paymentSignal && !shippingDetailSignal) return 'payment';
  if (shippingSignal && !orderCode && !explicitOrderTracking) return 'policy_shipping';
  if (orderSignal) return 'check_order_status';
  if (shippingSignal) return 'policy_shipping';

  if (/(san pham|hang|mau|do)\b(?:\s+(?:nao|gi|nay))?\s+moi\b|moi ve|moi nhap|moi len ke|new arrival|co gi moi|moi nhat|moi ra|moi ban|hang moi/.test(text)
    || (hasProductKeyword && /\bmoi\b/.test(text))) {
    return 'new_arrivals';
  }

  if (/(ban chay|ban nhieu|mua nhieu|hot nhat|pho bien|duoc yeu thich|top ban chay|\bsold\b|khach mua nhieu)/.test(text)) {
    return 'best_sellers';
  }

  if (/(con hang|het hang|ton kho|con size|con mau|con san(?!\s*pham)|co san(?!\s*pham)|con khong|con ko|check hang|kiem tra hang|bao nhieu cai|bao nhieu san pham|con bao nhieu|(?:co|con)\s+(?:size|sz)\s*(?:xxl|xl|xs|s|m|l)\b|(?:co|con)\s+mau\s+(?:den|trang|do|xanh|xam|be|kem|navy)\b|(?:size|sz)\s*(?:xxl|xl|xs|s|m|l)\b(?:\s+\w+){0,3}\s+(?:con|het|khong|ko|k)\b|size\s*(?:xxl|xl|xs|s|m|l)\s*(?:con|het))/.test(text)) {
    return 'check_stock';
  }

  const fitSignals = /(so rong|so chat|co bi rong|co bi chat|co bi tre|mac co vua|co vua khong|vua khong|co chat khong|co rong khong)/.test(text)
    || (/(form|dang|kieu dang)/.test(text) && /(the nao|sao|khong|ko|vua|co gian|cao|nang|qua)\b/.test(text));
  if (fitSignals) return 'fit_advice';

  const metrics = parseBodyMetrics(rawMessage);
  const priceRange = parsePriceRange(rawMessage);
  const hasPriceRange = Boolean(priceRange.minPrice || priceRange.maxPrice);
  const detailSignals = /(gia bao nhieu|bao nhieu tien|gia cua|gia san pham|gia the nao|gia sao|con mau gi|co mau gi|co size gi|co size nao|nhung mau nao|nhung size nao|co nhung mau|co nhung size|thong tin san pham|mo ta san pham|chat lieu|vai gi|vai nhu the nao|co nhan|co gian|giat may|giat tay|co nong|co mat|day khong|mong khong|co bong|anh that|gui anh|xem anh|hinh anh|anh mau|co anh|san pham nay|ao nay|doi nay|mau nay|(^|\s)(ib|inbox)\s+gia\b|\bbao gia\b|\b(cho|xin)\s+(?:minh\s+)?gia\b)/.test(text);
  const attributeQuestion = hasProductKeyword && /(mau nao|size nao|co mau gi|co size gi|co nhung mau|co nhung size)/.test(text);
  const asksPrice = hasProductKeyword && !hasPriceRange
    && (/(^|\s)gia(\s|$)/.test(text) && !/gia (re|tot|mem|hop ly)/.test(text) || /\bbao nhieu\b/.test(text));
  if ((detailSignals || attributeQuestion || asksPrice) && !(metrics.height || metrics.weight)) {
    return 'product_detail';
  }

  if (/(doi tra|tra hang|hoan hang|hoan tien|bao hanh|doi size|doi mau|doi hang|tra lai|khong vua|doi duoc khong|doi lai|hoan lai)/.test(text)) {
    return 'policy_return';
  }

  if (/(thanh toan|cod|momo|vnpay|chuyen khoan|tra gop|the tin dung|the atm)/.test(text)) {
    return 'payment';
  }

  const sizeSignals = /(tinh size|tu van size|chon size|size nao|mac size|vua size|kich thuoc|chieu cao|can nang|form nhu the nao|cao \d|nang \d|\d+\s*kg|\d+\s*cm|\d\s*m\s*\d)/.test(text);
  if (sizeSignals || ((metrics.height || metrics.weight) && /\bsize\b/.test(text))) {
    return 'consult_size';
  }

  if (/(hoa don|vat|xuat hoa don|mua si|ban si|ban buon|si le|thu do|mac thu|try on|kiem hang|dong kiem|xem hang truoc|hop qua|goi qua|dong goi qua|bao quan|cach giat|giat ui)/.test(text)) {
    return 'faq_support';
  }

  if (/(dat qua|hoi dat|mac qua|giam chut|bot chut|bot gia|bot hon|giam them|re hon duoc|fix gia|gia tot hon|thuong luong|chot gia|giam duoc khong|khong bot|khong giam)/.test(text)) {
    return 'bargain';
  }

  if (/(khuyen mai|giam gia|sale|uu dai|dang giam|giam bao nhieu|deal|chuong trinh)/.test(text)) {
    return 'check_promotion';
  }

  if (/(danh muc|nhung loai|loai san pham|mat hang|ban nhung gi|ban gi|shop co gi|co nhung gi|nganh hang|nhom san pham)/.test(text)) {
    return 'list_categories';
  }

  if (/(dia chi|cua hang|chi nhanh|showroom|so dien thoai|so dt|\bsdt\b|hotline|lien he|nhan vien|mo cua|gio lam|email|o dau|diem ban|co so)/.test(text)) {
    return 'store_info';
  }

  if (/(phoi do|phoi|mix do|\bmix\b|ket hop voi|mac voi|mac cung|di kem voi|quan gi dep|ao gi dep|giay gi dep|the nay dep|phoi sao|mon nao dep)/.test(text)) {
    return 'outfit_suggestion';
  }

  if (/(combo|\bset\b|tron bo|ca bo|nguyen bo|mua bo|bo do|set do|set ao|set quan)/.test(text)) {
    return 'combo_suggestion';
  }

  if (/(di lam|cong so|van phong|di choi|dao pho|hen ho|cafe|di hoc|di tiec|du tiec|dam cuoi|su kien|the thao|gym|tap luyen|chay bo|mac nha|di ngu|mua dong|mua he|mua thu|mua xuan|\btet\b|le hoi|di bien|du lich|di phuot|tre em|tre nho|kids|em be|con nho|cho be|trung nien|cho me|cho ba|cho ong|cho bo|nguoi lon tuoi)/.test(text)) {
    return 'occasion_suggestion';
  }

  if (!hasProductKeyword && !productInquiry && /(dat hang|dat do|dat online|cach mua|mua nhu the nao|lam sao mua|mua sao|muon mua|chot don|mua hang|them vao gio|gio hang)/.test(text)) {
    return 'how_to_order';
  }

  if (hasProductKeyword || productInquiry || /(tim|mua|goi y|san pham|re nhat|moi nhat|ban chay|trang phuc|do mac|do nam|do nu|do dep|thoi trang|co gi dep|dep khong)/.test(text)) {
    return 'recommend_product';
  }

  return 'fallback';
};

const extractFilters = (rawMessage) => ({
  ...parsePriceRange(rawMessage),
  gender: extractGender(rawMessage),
  color: extractColor(rawMessage),
  size: extractSize(rawMessage),
  keyword: extractProductKeyword(rawMessage),
});

module.exports = {
  COLOR_LABELS,
  KEYWORD_LABELS,
  GENDER_LABELS,
  PRODUCT_PATTERNS,
  calculateSize,
  parseBodyMetrics,
  parsePriceRange,
  extractGender,
  extractColor,
  extractSize,
  extractProductKeyword,
  extractCouponCode,
  extractOrderCode,
  extractLocation,
  extractOrderValue,
  extractFilters,
  searchTokens,
  detectIntent,
  buildSearchRegex,
  normalizeText,
};
