import { getDiscountedPrice, getShippingFee } from './utils/pricing';

test('getDiscountedPrice applies percent discount', () => {
  expect(getDiscountedPrice(100000, 20)).toBe(80000);
  expect(getDiscountedPrice(100000, 0)).toBe(100000);
});

test('getShippingFee prefers city rate and keeps free-shipping threshold', () => {
  const settings = {
    shippingFee: 30000,
    freeShippingThreshold: 500000,
    shippingRates: [{ region: 'Hà Nội', fee: 15000 }],
  };
  expect(getShippingFee(100000, settings, 'Hà Nội')).toBe(15000);
  expect(getShippingFee(100000, settings, 'Đà Nẵng')).toBe(30000);
  expect(getShippingFee(600000, settings, 'Hà Nội')).toBe(0);
});
