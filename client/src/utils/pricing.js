export const SHIPPING_FEE = 30000;

const normalizeText = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

export const getDiscountedPrice = (price, discount = 0) => {
  const basePrice = Number(price) || 0;
  const percent = Math.min(100, Math.max(0, Number(discount) || 0));
  return Math.round(basePrice * (1 - percent / 100));
};

export const getTotalStock = (inventory) =>
  (inventory?.stock || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

export const getShippingFee = (itemsPrice, settings = {}, city = '') => {
  const threshold = Math.max(0, Number(settings?.freeShippingThreshold) || 0);
  if (threshold > 0 && (Number(itemsPrice) || 0) >= threshold) return 0;

  const normalizedCity = normalizeText(city);
  const rates = Array.isArray(settings?.shippingRates) ? settings.shippingRates : [];
  if (normalizedCity && rates.length > 0) {
    const keyed = rates
      .filter((rate) => rate?.region)
      .map((rate) => ({ fee: Number(rate.fee) || 0, key: normalizeText(rate.region) }));
    const match =
      keyed.find((item) => item.key === normalizedCity) ||
      keyed.find((item) => item.key.includes(normalizedCity) || normalizedCity.includes(item.key));
    if (match) return Math.max(0, match.fee);
  }
  return Math.max(0, Number(settings?.shippingFee ?? SHIPPING_FEE) || 0);
};
