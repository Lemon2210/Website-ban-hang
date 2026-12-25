const Campaign = require('../models/Campaign');
const Product = require('../models/Product');

const CAMPAIGN_THEMES = ['default', 'noel', 'tet'];
const ACTIVE_CACHE_TTL = 30 * 1000;
let activeCampaignCache = { value: undefined, expiresAt: 0 };
const clearActiveCampaignCache = () => {
  activeCampaignCache = { value: undefined, expiresAt: 0 };
};

const isCampaignActive = (campaign, now = new Date()) => {
  if (!campaign || !campaign.isActive || !campaign.startAt || !campaign.endAt) return false;
  const time = new Date(now).getTime();
  if (Number.isNaN(time)) return false;
  return new Date(campaign.startAt).getTime() <= time && time <= new Date(campaign.endAt).getTime();
};

const hydrateCampaignProducts = async (productIds = []) => {
  if (!Array.isArray(productIds) || productIds.length === 0) return [];
  const enriched = await Product.aggregate([
    { $match: { _id: { $in: productIds } } },
    {
      $lookup: {
        from: 'inventories',
        localField: '_id',
        foreignField: 'product',
        as: 'inventories',
      },
    },
    {
      $addFields: {
        defaultVariant: { $arrayElemAt: ['$inventories', 0] },
        totalStock: {
          $sum: {
            $map: {
              input: { $ifNull: ['$inventories', []] },
              as: 'inv',
              in: { $sum: { $ifNull: ['$$inv.stock.quantity', []] } },
            },
          },
        },
      },
    },
    {
      $project: {
        name: 1,
        discount: 1,
        rating: 1,
        numReviews: 1,
        price: { $ifNull: ['$defaultVariant.price', '$price'] },
        imageUrl: { $ifNull: ['$defaultVariant.imageUrl', '$image'] },
        image: 1,
        totalStock: 1,
        defaultInventoryId: '$defaultVariant._id',
      },
    },
  ]);

  const byId = new Map(enriched.map((item) => [String(item._id), item]));
  return productIds.map((id) => byId.get(String(id))).filter(Boolean);
};

const getActiveCampaign = async (now) => {
  const useCache = now === undefined;
  if (useCache && activeCampaignCache.value !== undefined && activeCampaignCache.expiresAt > Date.now()) {
    return activeCampaignCache.value;
  }
  const at = useCache ? new Date() : new Date(now);
  const campaign = await Campaign.findOne({
    isActive: true,
    startAt: { $lte: at },
    endAt: { $gte: at },
  })
    .sort({ startAt: -1 })
    .lean();

  let value = null;
  if (campaign) {
    campaign.products = await hydrateCampaignProducts(campaign.products);
    value = campaign;
  }
  if (useCache) {
    activeCampaignCache = { value, expiresAt: Date.now() + ACTIVE_CACHE_TTL };
  }
  return value;
};

module.exports = {
  CAMPAIGN_THEMES,
  isCampaignActive,
  getActiveCampaign,
  clearActiveCampaignCache,
};
