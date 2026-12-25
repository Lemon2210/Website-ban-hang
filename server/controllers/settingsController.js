const Setting = require('../models/Setting');
const { getStoreSettings, sanitizeRates, clearSettingsCache } = require('../utils/settings');
const { normalizeText } = require('../utils/search');
const { logAdmin } = require('../utils/audit');

const getPublicSettings = async (req, res) => {
  try {
    const settings = await getStoreSettings();
    res.set('Cache-Control', 'public, max-age=30');
    res.status(200).json(settings);
  } catch (error) {
    console.error('Lỗi lấy cấu hình công khai:', error.message);
    res.status(200).json({ shippingFee: 30000, freeShippingThreshold: 0, shippingRates: [] });
  }
};

const getStoreSettingsAdmin = async (req, res) => {
  try {
    const settings = await getStoreSettings();
    res.status(200).json(settings);
  } catch (error) {
    console.error('Lỗi lấy cấu hình cửa hàng:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const parseShippingRates = (raw) => {
  if (raw === undefined) return { rates: [] };
  if (!Array.isArray(raw) || raw.length > 100) {
    return { error: 'Danh sách phí theo khu vực không hợp lệ.' };
  }
  const seen = new Set();
  const rates = [];
  for (const item of raw) {
    const region = String(item?.region || '').trim().slice(0, 100);
    const fee = Number(item?.fee);
    if (!region) return { error: 'Tên tỉnh/thành không được để trống.' };
    if (!Number.isFinite(fee) || fee < 0 || fee > 1000000) {
      return { error: `Phí vận chuyển của "${region}" phải từ 0 đến 1.000.000₫.` };
    }
    const key = normalizeText(region);
    if (seen.has(key)) return { error: `Tỉnh/thành "${region}" bị trùng.` };
    seen.add(key);
    rates.push({ region, fee: Math.round(fee) });
  }
  return { rates: sanitizeRates(rates) };
};

const updateStoreSettings = async (req, res) => {
  try {
    const shippingFee = Number(req.body.shippingFee);
    const freeShippingThreshold = Number(req.body.freeShippingThreshold || 0);
    if (!Number.isFinite(shippingFee) || shippingFee < 0 || shippingFee > 1000000) {
      return res.status(400).json({ message: 'Phí vận chuyển phải từ 0 đến 1.000.000₫.' });
    }
    if (!Number.isFinite(freeShippingThreshold) || freeShippingThreshold < 0 || freeShippingThreshold > 100000000) {
      return res.status(400).json({ message: 'Ngưỡng miễn phí ship không hợp lệ.' });
    }
    const parsedRates = parseShippingRates(req.body.shippingRates);
    if (parsedRates.error) return res.status(400).json({ message: parsedRates.error });

    const setting = await Setting.findOneAndUpdate(
      { key: 'store' },
      {
        $set: {
          shippingFee: Math.round(shippingFee),
          freeShippingThreshold: Math.round(freeShippingThreshold),
          shippingRates: parsedRates.rates,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    clearSettingsCache();
    logAdmin(
      req,
      'update_settings',
      'Setting',
      'store',
      `Phí ship ${setting.shippingFee}₫, miễn phí ship từ ${setting.freeShippingThreshold}₫, ${parsedRates.rates.length} khu vực`
    );
    res.status(200).json({
      message: 'Đã lưu cấu hình vận chuyển.',
      settings: {
        shippingFee: setting.shippingFee,
        freeShippingThreshold: setting.freeShippingThreshold,
        shippingRates: setting.shippingRates || [],
      },
    });
  } catch (error) {
    console.error('Lỗi cập nhật cấu hình:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

module.exports = { getPublicSettings, getStoreSettingsAdmin, updateStoreSettings };
