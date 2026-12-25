const axios = require('axios');
const ProductImportPreview = require('../models/ProductImportPreview');

const SOURCES = [
  { source: 'Coolmate', url: 'https://www.coolmate.me/collection/ao-thun-nam', categoryName: 'Áo', subCategoryName: 'Áo thun nam' },
  { source: 'Coolmate', url: 'https://www.coolmate.me/collection/ao-polo-nam', categoryName: 'Áo', subCategoryName: 'Áo polo nam' },
  { source: 'Coolmate', url: 'https://www.coolmate.me/collection/quan-short-nam', categoryName: 'Quần', subCategoryName: 'Quần short nam' },
  { source: 'Yody', url: 'https://yody.vn/category/ao-thun-nam', categoryName: 'Áo', subCategoryName: 'Áo thun nam' },
  { source: 'Yody', url: 'https://yody.vn/category/ao-polo-nam', categoryName: 'Áo', subCategoryName: 'Áo polo nam' },
  { source: 'Yody', url: 'https://yody.vn/category/quan-short-nam', categoryName: 'Quần', subCategoryName: 'Quần short nam' },
];
const LIMIT_PER_CATEGORY = 12;
const VALID_COLORS = ['black', 'white', 'navy', 'red', 'green', 'gray', 'grey', 'beige', 'brown', 'đen', 'trắng', 'xanh navy', 'đỏ', 'xanh lá', 'xám', 'be', 'nâu'];
const htmlEntities = (value) => String(value || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const absolute = (value, base) => { try { return new URL(value, base).href; } catch { return ''; } };
const price = (value) => { const digits = String(value || '').replace(/[^0-9]/g, ''); return digits ? Number(digits) : undefined; };
const text = (html, pattern) => htmlEntities((String(html).match(pattern) || [])[1]);

const productType = (name, category) => /polo/i.test(name) ? 'POLO' : /short|shorts|quần/i.test(`${name} ${category}`) ? 'QS' : /khoác|jacket/i.test(name) ? 'AK' : 'AT';
const material = (name) => {
  const match = String(name).match(/cotton|pima|cafe|polyester|linen|modal|aircool/i);
  return match ? match[0].toUpperCase().slice(0, 6) : '';
};
const year = (name) => (String(name).match(/\b20\d{2}\b/) || [])[0] || '';
const makePreview = ({ source, sourceUrl, categoryName, subCategoryName }, product) => {
  const materialCode = material(product.name);
  const yearCode = year(product.name);
  const typeCode = /polo|thun|t-shirt|short|shorts|quần|khoác|jacket/i.test(`${product.name} ${subCategoryName}`) ? productType(product.name, subCategoryName) : '';
  const missingSkuFields = [!typeCode && 'loại sản phẩm', !materialCode && 'chất liệu', !yearCode && 'năm phát hành'].filter(Boolean);
  const base = missingSkuFields.length ? '' : `${typeCode}-${materialCode}-${yearCode}`;
  const variants = (product.colors.length && product.sizes.length ? product.colors.flatMap((color) => product.sizes.map((size) => ({ color, size }))) : []).map((variant) => ({
    ...variant,
    price: product.price,
    sku: base && variant.color && variant.size ? `${base}-${variant.color.toUpperCase().replace(/\s+/g, '-')}-${variant.size.toUpperCase()}` : undefined,
  }));
  return {
    source, sourceUrl, name: product.name, description: product.description, referencePrice: product.price,
    categoryName, subCategoryName, brandName: source, gender: 'Men', imageUrl: product.imageUrl,
    variants, skuStatus: missingSkuFields.filter((field) => field !== 'năm phát hành').length ? 'missing-data' : 'ready', missingSkuFields,
  };
};

const parseCategory = (html, config) => {
  const links = [...String(html).matchAll(/(?:href|content)=["']([^"']+)["']/gi)]
    .map((match) => absolute(match[1], config.url))
    .filter((url) => url.includes('/product/'));
  return [...new Set(links)].slice(0, LIMIT_PER_CATEGORY);
};

const parseProduct = (html, url) => {
  const json = [...String(html).matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
    .map((match) => { try { return JSON.parse(match[1]); } catch { return null; } }).find((item) => item && (item.name || item['@type'] === 'Product'));
  const name = json?.name || text(html, /<title[^>]*>([\s\S]*?)<\/title>/i) || url.split('/').pop();
  const description = json?.description || text(html, /<meta[^>]+(?:name|property)=["']description["'][^>]+content=["']([^"']*)/i);
  const imageUrl = absolute(Array.isArray(json?.image) ? json.image[0] : json?.image || text(html, /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']*)/i), url);
  const priceValue = json?.offers?.price || json?.offers?.lowPrice || text(html, /(?:price|giá)[^0-9]{0,40}([0-9][0-9.,]{3,})/i);
  const colors = [...new Set([...String(html).matchAll(/\b(black|white|navy|red|green|gray|grey|beige|brown|đen|trắng|xanh navy|đỏ|xanh lá|xám|be|nâu)\b/gi)].map((m) => htmlEntities(m[1]).toLowerCase()).filter((color) => VALID_COLORS.includes(color)))].slice(0, 8);
  const sizes = [...new Set([...String(html).matchAll(/(?:size|kích thước)[^>]{0,100}>?\s*(XS|S|M|L|XL|XXL|3XL)\b/gi)].map((m) => m[1].toUpperCase()))];
  return { name: htmlEntities(name), description: htmlEntities(description), imageUrl, price: price(json?.offers?.price || json?.offers?.lowPrice || priceValue), colors, sizes };
};

const fetchHtml = (url) => axios.get(url, { timeout: 20000, responseType: 'text', headers: { 'User-Agent': 'Mozilla/5.0 product-preview-crawler' } }).then(({ data }) => data);

const scrapeSources = async () => {
  const collected = [];
  for (const config of SOURCES) {
    const categoryHtml = await fetchHtml(config.url);
    for (const sourceUrl of parseCategory(categoryHtml, config)) {
      try {
        const preview = makePreview(config, parseProduct(await fetchHtml(sourceUrl), sourceUrl));
        collected.push(await ProductImportPreview.findOneAndUpdate({ source: config.source, sourceUrl }, preview, { upsert: true, new: true, setDefaultsOnInsert: true }));
      } catch (error) {
        console.warn(`Bỏ qua sản phẩm ${sourceUrl}: ${error.message}`);
      }
    }
  }
  return collected;
};

module.exports = { scrapeSources, LIMIT_PER_CATEGORY, SOURCES };
