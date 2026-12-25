const SHIPPING_FEE = 30000;

const getDiscountedPrice = (price, discount = 0) => {
  const basePrice = Number(price) || 0;
  const percent = Math.min(100, Math.max(0, Number(discount) || 0));
  return Math.round(basePrice * (1 - percent / 100));
};

const getTotalStock = (inventory) =>
  (inventory?.stock || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

module.exports = { SHIPPING_FEE, getDiscountedPrice, getTotalStock };
