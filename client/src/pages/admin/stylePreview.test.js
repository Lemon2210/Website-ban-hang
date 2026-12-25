import { pickAlternative, previewCatalog, spinPreview } from './stylePreview';

const variant = (id, product, quantity = 1) => ({
  _id: id, product, price: 100000, stock: [{ quantity }],
});

test('preview filters out unavailable variants, classifies Vietnamese labels and applies discounts', () => {
  const jacket = { _id: 'jacket', name: 'Áo khoác gió', category: { name: 'Áo' }, discount: 20 };
  const trousers = { _id: 'trousers', name: 'Quần dài' };
  expect(previewCatalog([variant('a', jacket), variant('b', trousers, 0)])).toEqual([
    expect.objectContaining({ productId: 'jacket', role: 'outerwear', price: 80000 }),
  ]);
});

test('roulette avoids duplicate products and prefers discoveries over the previous result', () => {
  const shirt = { _id: 'shirt', name: 'Áo polo' };
  const trousers = { _id: 'trousers', name: 'Quần tây' };
  const items = previewCatalog([variant('a', shirt), variant('b', shirt), variant('c', trousers)]);
  const result = spinPreview(items, [items[0]]);
  expect(new Set(result.items.map((item) => item.productId)).size).toBe(result.items.length);
  expect(result.items.some((item) => item.productId === 'trousers')).toBe(true);
  expect(items.slice(1)).toContain(pickAlternative(items, items[0]));
  expect(pickAlternative(items.slice(0, 2), items[0])).toBe(items[1]);
});
