const Campaign = require('../models/Campaign');
const { CAMPAIGN_THEMES, getActiveCampaign, clearActiveCampaignCache } = require('../utils/campaigns');
const { logAdmin } = require('../utils/audit');

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

const parseCampaignBody = (body = {}) => {
  const name = String(body.name || '').trim().slice(0, 120);
  if (!name) return { error: 'Vui lòng nhập tên chiến dịch.' };

  const startAt = new Date(body.startAt);
  const endAt = new Date(body.endAt);
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
    return { error: 'Thời gian bắt đầu/kết thúc không hợp lệ.' };
  }
  if (endAt <= startAt) {
    return { error: 'Thời gian kết thúc phải sau thời gian bắt đầu.' };
  }

  const products = Array.isArray(body.products)
    ? [...new Set(body.products.map(String).filter((id) => OBJECT_ID.test(id)))]
    : [];

  return {
    data: {
      name,
      theme: CAMPAIGN_THEMES.includes(body.theme) ? body.theme : 'default',
      title: String(body.title || '').trim().slice(0, 160),
      subtitle: String(body.subtitle || '').trim().slice(0, 300),
      announcement: String(body.announcement || '').trim().slice(0, 200),
      ctaText: String(body.ctaText || '').trim().slice(0, 60),
      ctaLink: String(body.ctaLink || '/search').trim().slice(0, 300) || '/search',
      bannerImageUrl: String(body.bannerImageUrl || '').trim().slice(0, 500),
      startAt,
      endAt,
      isActive: body.isActive !== false,
      showCountdown: body.showCountdown !== false,
      products,
    },
  };
};

const getActiveCampaignPublic = async (req, res) => {
  try {
    const campaign = await getActiveCampaign();
    res.set('Cache-Control', 'public, max-age=30');
    res.status(200).json({ campaign, serverTime: new Date().toISOString() });
  } catch (error) {
    console.error('Lỗi khi lấy chiến dịch đang chạy:', error.message);
    res.status(200).json({ campaign: null, serverTime: new Date().toISOString() });
  }
};

const getCampaigns = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const filter = {};
    const search = String(req.query.search || '').trim();
    if (search) {
      filter.name = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    if (req.query.active === 'true') filter.isActive = true;
    if (req.query.active === 'false') filter.isActive = false;

    const [campaigns, total] = await Promise.all([
      Campaign.find(filter)
        .populate('products', 'name')
        .sort({ startAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Campaign.countDocuments(filter),
    ]);
    res.status(200).json({
      campaigns,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const createCampaign = async (req, res) => {
  try {
    const { data, error } = parseCampaignBody(req.body);
    if (error) return res.status(400).json({ message: error });
    const campaign = await Campaign.create(data);
    clearActiveCampaignCache();
    logAdmin(req, 'create_campaign', 'Campaign', campaign._id, `Tạo chiến dịch "${campaign.name}"`);
    res.status(201).json(campaign);
  } catch (error) {
    console.error('Lỗi tạo chiến dịch:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const updateCampaign = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã chiến dịch không hợp lệ.' });
    }
    const { data, error } = parseCampaignBody(req.body);
    if (error) return res.status(400).json({ message: error });
    const campaign = await Campaign.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true,
    });
    if (!campaign) return res.status(404).json({ message: 'Không tìm thấy chiến dịch.' });
    clearActiveCampaignCache();
    logAdmin(req, 'update_campaign', 'Campaign', campaign._id, `Cập nhật chiến dịch "${campaign.name}"`);
    res.status(200).json(campaign);
  } catch (error) {
    console.error('Lỗi cập nhật chiến dịch:', error.message);
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

const deleteCampaign = async (req, res) => {
  try {
    if (!OBJECT_ID.test(String(req.params.id || ''))) {
      return res.status(400).json({ message: 'Mã chiến dịch không hợp lệ.' });
    }
    const campaign = await Campaign.findByIdAndDelete(req.params.id);
    if (!campaign) return res.status(404).json({ message: 'Không tìm thấy chiến dịch.' });
    clearActiveCampaignCache();
    logAdmin(req, 'delete_campaign', 'Campaign', campaign._id, `Xóa chiến dịch "${campaign.name}"`);
    res.status(200).json({ message: 'Đã xóa chiến dịch.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ' });
  }
};

module.exports = {
  getActiveCampaignPublic,
  getCampaigns,
  createCampaign,
  updateCampaign,
  deleteCampaign,
};
