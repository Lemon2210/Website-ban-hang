// Chuẩn hóa tiếng Việt không dấu + tạo regex tìm kiếm không phân biệt dấu.
const normalizeText = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Gom các biến thể có/không dấu của từng nguyên âm tiếng Việt.
const LETTER_GROUPS = {
  a: 'aàáảãạăằắẳẵặâầấẩẫậ',
  e: 'eèéẻẽẹêềếểễệ',
  i: 'iìíỉĩị',
  o: 'oòóỏõọôồốổỗộơờớởỡợ',
  u: 'uùúủũụưừứửữự',
  y: 'yỳýỷỹỵ',
  d: 'dđ',
};

// Xây regex khớp tên có dấu hoặc không dấu.
const buildSearchRegex = (query) => {
  const normalized = normalizeText(query);
  if (!normalized) return null;
  const pattern = normalized
    .split('')
    .map((char) => {
      const group = LETTER_GROUPS[char];
      if (group) return `[${group}]`;
      return escapeRegex(char);
    })
    .join('\\s*');
  return new RegExp(pattern, 'i');
};

module.exports = { normalizeText, buildSearchRegex, escapeRegex };
