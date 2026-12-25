const express = require('express');
const router = express.Router();

const {
  getAllOrders,
  exportOrders,
  exportRevenue,
  exportInventory,
  exportLowStock,
  getLowStock,
  getAllProductsAdmin,
  createProduct,
  checkSku,
  deleteInventory,
  updateProduct,
  getStores,
  createStore,
  updateStore,
  deleteStore,
  getAllUsers,
  updateUserRole,
  toggleUserLock,
  getUserHistory,
  getOrderByIdAdmin,
  updateOrderStatus,
  cancelOrderAdmin,
  getAllReviews,
  deleteReview,
  updateReviewVisibility,
  getAuditLogs,
  getDashboardStats,
  updateBulkDiscounts,
} = require('../controllers/adminController');

const { getReturnRequests, updateReturnRequest } = require('../controllers/returnController');
const { getCampaigns, createCampaign, updateCampaign, deleteCampaign } = require('../controllers/campaignController');
const { getStoreSettingsAdmin, updateStoreSettings } = require('../controllers/settingsController');
const { getProductImportPreviews, refreshProductImportPreviews, importProductPreview, importAllProductPreviews } = require('../controllers/productImportPreviewController');
const { protect, admin } = require('../middleware/authMiddleware');
const rateLimit = require('../middleware/rateLimit');
const upload = require('../middleware/uploadMiddleware');

const uploadWithErrorHandling = (req, res, next) => {
  upload.array('images', 20)(req, res, (err) => {
    if (err) {
      console.error('Lỗi upload ảnh:', err);
      return upload.deleteUploadedFiles(req.files).finally(() => res.status(400).json({
        message: 'Upload ảnh thất bại. Vui lòng kiểm tra định dạng và dung lượng ảnh.',
      }));
    }
    next();
  });
};

const exportLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  message: 'Bạn xuất báo cáo quá nhanh, vui lòng thử lại sau.',
});
const adminReturnLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Bạn xử lý yêu cầu trả hàng quá nhanh, vui lòng thử lại sau.',
});
const importPreviewLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 3,
  message: 'Bạn thu thập dữ liệu quá nhanh, vui lòng thử lại sau.',
});

// --- KHO PREVIEW NHẬP SẢN PHẨM (KHÔNG PHẢI CATALOG BÁN HÀNG) ---
router.get('/product-import-previews', protect, admin, getProductImportPreviews);
router.post('/product-import-previews/refresh', protect, admin, importPreviewLimiter, refreshProductImportPreviews);
router.post('/product-import-previews/import-all', protect, admin, importAllProductPreviews);
router.post('/product-import-previews/:id/import', protect, admin, importProductPreview);

// --- QUẢN LÝ SẢN PHẨM ---
router.get('/products', protect, admin, getAllProductsAdmin);
router.post('/products/check-sku', protect, admin, checkSku);
router.put('/products/bulk-discount', protect, admin, updateBulkDiscounts);
router.post('/products', protect, admin, uploadWithErrorHandling, createProduct);
router.put('/products/:id', protect, admin, uploadWithErrorHandling, updateProduct);
router.delete('/products/:id', protect, admin, deleteInventory);

// --- QUẢN LÝ CỬA HÀNG ---
router.get('/stores', protect, admin, getStores);
router.post('/stores', protect, admin, createStore);
router.put('/stores/:id', protect, admin, updateStore);
router.delete('/stores/:id', protect, admin, deleteStore);

// --- QUẢN LÝ ĐƠN HÀNG ---
router.get('/orders', protect, admin, getAllOrders);
router.get('/orders/export', protect, admin, exportLimiter, exportOrders);
router.get('/orders/:id', protect, admin, getOrderByIdAdmin);
router.put('/orders/:id/status', protect, admin, updateOrderStatus);
router.put('/orders/:id/cancel', protect, admin, cancelOrderAdmin);

// --- XUẤT BÁO CÁO CSV ---
router.get('/export/revenue', protect, admin, exportLimiter, exportRevenue);
router.get('/export/inventory', protect, admin, exportLimiter, exportInventory);
router.get('/export/low-stock', protect, admin, exportLimiter, exportLowStock);

// --- CẢNH BÁO TỒN KHO ---
router.get('/inventory/low-stock', protect, admin, getLowStock);

// --- YÊU CẦU TRẢ HÀNG / HOÀN TIỀN ---
router.get('/returns', protect, admin, getReturnRequests);
router.put('/returns/:id', protect, admin, adminReturnLimiter, updateReturnRequest);

// --- QUẢN LÝ TÀI KHOẢN ---
router.get('/users', protect, admin, getAllUsers);
router.put('/users/:id/role', protect, admin, updateUserRole);
router.put('/users/:id/lock', protect, admin, toggleUserLock);
router.get('/users/:id/history', protect, admin, getUserHistory);

// --- QUẢN LÝ ĐÁNH GIÁ ---
router.get('/reviews', protect, admin, getAllReviews);
router.put('/reviews/:id/visibility', protect, admin, updateReviewVisibility);
router.delete('/reviews/:id', protect, admin, deleteReview);

// --- CHIẾN DỊCH / THEME LỄ HỘI ---
router.get('/campaigns', protect, admin, getCampaigns);
router.post('/campaigns', protect, admin, createCampaign);
router.put('/campaigns/:id', protect, admin, updateCampaign);
router.delete('/campaigns/:id', protect, admin, deleteCampaign);

// --- CẤU HÌNH VẬN CHUYỂN ---
router.get('/settings', protect, admin, getStoreSettingsAdmin);
router.put('/settings', protect, admin, updateStoreSettings);

// --- NHẬT KÝ HOẠT ĐỘNG ADMIN ---
router.get('/audit-logs', protect, admin, getAuditLogs);

// --- THỐNG KÊ ---
router.get('/stats', protect, admin, getDashboardStats);

module.exports = router;
