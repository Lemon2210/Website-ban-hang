const Setting = require('../models/Setting');
const { SHIPPING_FEE } = require('./pricing');
const { normalizeText } = require('./search');

const DEFAULT_SETTINGS = {
  shippingFee: SHIPPING_FEE,
  freeShippingThreshold: 0,
  shippingRates: [],
};

const CACHE_TTL = 30 * 1000;
let settingsCache = { value: null, expiresAt: 0 };
const clearSettingsCache = () => {
  settingsCache = { value: null, expiresAt: 0 };
};

const getFeeByRegion = (settings, city) => {
  const normalizedCity = normalizeText(city);
  if (normalizedCity && Array.isArray(settings?.shippingRates)) {
    const normalizedRates = settings.shippingRates
      .filter((rate) => rate?.region)
      .map((rate) => ({ rate, key: normalizeText(rate.region) }));
    const match =
      normalizedRates.find((item) => item.key === normalizedCity) ||
      normalizedRates.find(
        (item) => item.key.includes(normalizedCity) || normalizedCity.includes(item.key)
      );
    if (match) return Math.max(0, Number(match.rate.fee) || 0);
  }
  return Math.max(0, Number(settings?.shippingFee ?? DEFAULT_SETTINGS.shippingFee) || 0);
};

const getShippingFeeFor = (itemsPrice, settings = DEFAULT_SETTINGS, city = '') => {
  const threshold = Math.max(0, Number(settings?.freeShippingThreshold) || 0);
  const price = Number(itemsPrice) || 0;
  if (threshold > 0 && price >= threshold) return 0;
  return getFeeByRegion(settings, city);
};

const sanitizeRates = (rates) => {
  if (!Array.isArray(rates)) return [];
  return rates
    .map((rate) => ({
      region: String(rate?.region || '').trim().slice(0, 100),
      fee: Math.round(Number(rate?.fee)),
    }))
    .filter((rate) => rate.region && Number.isFinite(rate.fee) && rate.fee >= 0 && rate.fee <= 1000000)
    .slice(0, 100);
};

const getStoreSettings = async () => {
  if (settingsCache.value && settingsCache.expiresAt > Date.now()) {
    return settingsCache.value;
  }
  try {
    const setting = await Setting.findOne({ key: 'store' }).lean();
    const value = {
      shippingFee: setting?.shippingFee ?? DEFAULT_SETTINGS.shippingFee,
      freeShippingThreshold: setting?.freeShippingThreshold ?? DEFAULT_SETTINGS.freeShippingThreshold,
      shippingRates: sanitizeRates(setting?.shippingRates),
    };
    settingsCache = { value, expiresAt: Date.now() + CACHE_TTL };
    return value;
  } catch (error) {
    console.error('Không thể đọc cấu hình cửa hàng:', error.message);
    return { ...DEFAULT_SETTINGS };
  }
};

module.exports = {
  DEFAULT_SETTINGS,
  getShippingFeeFor,
  getFeeByRegion,
  getStoreSettings,
  clearSettingsCache,
  sanitizeRates,
};
