import { getDiscountedPrice, getTotalStock } from '../../utils/pricing';

export const outfitRoles = [
  { key: 'top', label: 'Áo' },
  { key: 'bottom', label: 'Quần / váy' },
  { key: 'outerwear', label: 'Áo khoác' },
  { key: 'accessory', label: 'Phụ kiện' },
];

const normalize = (text) => String(text || '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd');

const rolePatterns = [
  ['accessory', /\b(phu kien|tui|balo|ba lo|vi|mu|non|tat|vo|that lung|giay|dep|accessor\w*|bag)\b/],
  ['outerwear', /\b(ao khoac|khoac|blazer|jacket|cardigan|outerwear)\b/],
  ['bottom', /\b(quan(?! ao\b)|chan vay|shorts?|jeans?|pants|skirt|legging\w*)\b/],
  ['top', /^ao\b|\b(polo|shirt|tee|hoodie|sweatshirt|top)\b/],
];

export function previewCatalog(inventories) {
  return inventories.flatMap((inventory) => {
    const { product, attributes, sku } = inventory;
    if (!inventory._id || !product?._id || getTotalStock(inventory) <= 0) return [];
    const labels = [product.subCategory?.name, product.name, product.category?.name].map(normalize);
    // shortcut: infer roles from existing labels; add explicit roles if catalog naming varies.
    const role = labels.map((label) => rolePatterns.find(([, pattern]) => pattern.test(label))?.[0]).find(Boolean);
    return [{
      id: inventory._id,
      productId: product._id,
      name: product.name,
      image: inventory.imageUrl || product.image || '',
      price: getDiscountedPrice(inventory.price, product.discount),
      color: attributes?.color,
      size: attributes?.size,
      sku,
      role,
      styleText: labels.join(' '),
    }];
  });
}

export function pickAlternative(items, current) {
  const differentProducts = items.filter((item) => item.productId !== current?.productId);
  const options = differentProducts.length > 0 ? uniqueProducts(differentProducts) : items.filter((item) => item.id !== current?.id);
  return options[Math.floor(Math.random() * options.length)] || current;
}

export const uniqueProducts = (items) => [...new Map(items.map((item) => [item.productId, item])).values()];

const moods = [
  { title: 'Gọn gàng khi đi làm', pattern: /\b(polo|so mi|blazer|quan tay|chinos?)\b/ },
  { title: 'Năng động cuối tuần', pattern: /\b(the thao|chay|gym|sport\w*|shorts?|legging\w*)\b/ },
  { title: 'Thoải mái hằng ngày', pattern: /\b(thun|tee|jeans?|hoodie|basic)\b/ },
];

export function spinPreview(items, previous = []) {
  const availableMoods = moods.map(({ title, pattern }) => ({
    title, items: items.filter((item) => pattern.test(item.styleText)),
  })).filter((mood) => mood.items.length > 0);
  availableMoods.push({ title: 'Khám phá trên kệ', items });
  const freshMoods = availableMoods.filter((mood) => mood.items.some((item) => !previous.some((pick) => pick.productId === item.productId)));
  const choices = freshMoods.length ? freshMoods : availableMoods;
  const mood = choices[Math.floor(Math.random() * choices.length)];
  const picks = [];
  const available = uniqueProducts(mood.items);
  while (picks.length < 4 && picks.length < available.length) {
    const remaining = available.filter((item) => !picks.includes(item));
    const fresh = remaining.filter((item) => !previous.some((pick) => pick.productId === item.productId));
    const options = fresh.length ? fresh : remaining;
    const differentRoles = options.filter((item) => !picks.some((pick) => pick.role === item.role));
    picks.push(pickAlternative(differentRoles.length ? differentRoles : options));
  }
  return { title: mood.title, items: picks };
}
