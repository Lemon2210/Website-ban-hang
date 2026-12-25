const express = require('express');
const router = express.Router();
const { getActiveCampaignPublic } = require('../controllers/campaignController');

router.get('/active', getActiveCampaignPublic);

module.exports = router;
