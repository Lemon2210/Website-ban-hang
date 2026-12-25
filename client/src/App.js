import React, { useState } from 'react';
import { Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Container, Button } from 'react-bootstrap';
import { useAuth } from './context/AuthContext';
import { Toaster } from 'sonner'; 
import { CheckCircleFill } from 'react-bootstrap-icons';
import ConfirmDialogProvider from './components/ConfirmDialog';

// Import Bố cục (Layouts)
import Header from './components/Header';
import Footer from './components/Footer';
import ChatbotWidget from './components/ChatbotWidget';
import ScrollToTopButton from './components/ScrollToTopButton';
import MobileBottomNav from './components/MobileBottomNav';
import AdminSidebar from './components/admin/AdminSidebar';

// Import Trang Khách hàng (Client Pages)
import HomePage from './pages/HomePage';
import ProductDetailPage from './pages/ProductDetailPage';
import { LoginPage } from './pages/LoginPage';
import { CartPage } from './pages/CartPage'; 
import { CheckoutPage } from './pages/CheckoutPage';
import ProfilePage from './pages/customer/ProfilePage';
import MyOrdersPage from './pages/customer/MyOrdersPage';
import WishlistPage from './pages/customer/WishlistPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import { CategoryPage } from './pages/customer/CategoryPage'; // Trang danh mục cho khách xem
import SearchResultsPage from './pages/customer/SearchResultsPage';
import PaymentResultPage from './pages/customer/PaymentResultPage';
import SizeGuidePage from './pages/SizeGuidePage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import NotFoundPage from './pages/NotFoundPage';

// Import Trang Admin (Admin Pages)
import DashboardPage from './pages/admin/DashboardPage';
import ProductListPage from './pages/admin/ProductListPage';
import OrderListPage from './pages/admin/OrderListPage';
import ProductCreatePage from './pages/admin/ProductCreatePage'; 
import ProductEditPage from './pages/admin/ProductEditPage'; 
import UserListPage from './pages/admin/UserListPage';
import CustomerListPage from './pages/admin/CustomerListPage';
import CouponManagementPage from './pages/admin/CouponManagementPage';
import ReviewListPage from './pages/admin/ReviewListPage';
import AdminCategoryPage from './pages/admin/CategoryPage'; // <-- IMPORT MỚI: Trang quản lý danh mục (Admin)
import BulkDiscountPage from './pages/admin/BulkDiscountPage';
import ReturnRequestsPage from './pages/admin/ReturnRequestsPage';
import CampaignManagementPage from './pages/admin/CampaignManagementPage';
import ShippingSettingsPage from './pages/admin/ShippingSettingsPage';
import AuditLogsPage from './pages/admin/AuditLogsPage';
import StoreManagementPage from './pages/admin/StoreManagementPage';
import StylePreviewPage from './pages/admin/StylePreviewPage';
import { OutfitMixerPage } from './pages/admin/StylePreviewPage';
import ProductImportPreviewPage from './pages/admin/ProductImportPreviewPage';

// --- "VỆ SĨ" BẢO VỆ ROUTE ---
const UserRoutes = () => {
  const { user } = useAuth();
  return user ? <Outlet /> : <Navigate to="/login" replace />;
};
const AdminRoutes = () => {
  const { user } = useAuth();
  return user && user.role === 'admin' ? (
    <Outlet /> 
  ) : (
    <Navigate to="/" replace /> 
  );
};

// --- BỐ CỤC CHUNG ---
const ClientLayout = () => {
  const location = useLocation();
  const isHome = location.pathname === '/';

  return (
    <div className="site-shell d-flex flex-column min-vh-100">
      <a href="#main-content" className="skip-link">Bỏ qua đến nội dung chính</a>
      <Header />
      <main id="main-content" className={isHome ? 'flex-grow-1' : 'flex-grow-1 py-4'}>
        {isHome ? (
          <Outlet />
        ) : (
          <Container>
            <Outlet />
          </Container>
        )}
      </main>
      <Footer />
      <MobileBottomNav />
      <ChatbotWidget />
      <ScrollToTopButton />
    </div>
  );
};

const AdminContentLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="admin-shell d-flex">
      {sidebarOpen && (
        <div
          className="admin-sidebar-backdrop d-lg-none"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <main className="admin-content">
        <Button
          variant="outline-dark"
          size="sm"
          className="d-lg-none mb-3"
          onClick={() => setSidebarOpen(true)}
          aria-label="Mở menu quản trị"
        >
          ☰ Menu
        </Button>
        <Container fluid>
          <Outlet />
        </Container>
      </main>
    </div>
  );
};

// --- APP CHÍNH ---
function App() {
  const { user } = useAuth();

  return (
    <ConfirmDialogProvider>
      <Routes>
        {/* === 1. Bố cục Client === */}
        <Route path="/" element={<ClientLayout />}>
          <Route index element={<HomePage />} />
          <Route path="outfit-mixer" element={<OutfitMixerPage />} />
          <Route path="product/:id" element={<ProductDetailPage />} />
          
          {/* Các trang danh mục cho khách */}
          <Route path="men" element={<CategoryPage gender="Men" title="Thời Trang Nam" />} />
          <Route path="women" element={<CategoryPage gender="Women" title="Thời Trang Nữ" />} />
          <Route path="size-guide" element={<SizeGuidePage />} />
          <Route path="privacy-policy" element={<PrivacyPolicyPage />} />
          <Route path="accessories" element={<CategoryPage category="Phụ kiện" title="Phụ Kiện" />} />
          
          <Route path="search" element={<SearchResultsPage />} />
          <Route path="payment-result" element={<PaymentResultPage />} />

          <Route 
            path="login" 
            element={!user ? <LoginPage /> : <Navigate to="/" replace />} 
          />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="verify-email" element={<VerifyEmailPage />} />
          
          {/* Route cần đăng nhập */}
          <Route element={<UserRoutes />}>
            <Route path="cart" element={<CartPage />} /> 
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="my-orders" element={<MyOrdersPage />} />
            <Route path="wishlist" element={<WishlistPage />} />
          </Route>
        </Route>

        {/* === 2. Bố cục Admin === */}
        <Route path="/admin" element={<AdminRoutes />}>
          <Route element={<AdminContentLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="style-preview" element={<StylePreviewPage />} />
            <Route path="product-import-preview" element={<ProductImportPreviewPage />} />
            
            {/* Quản lý Sản phẩm */}
            <Route path="products" element={<ProductListPage />} />
            <Route path="products/add" element={<ProductCreatePage />} /> 
            <Route path="products/edit/:id" element={<ProductEditPage />} /> 
            
            {/* Quản lý Danh mục (MỚI THÊM) */}
            <Route path="categories" element={<AdminCategoryPage />} />
            <Route path="stores" element={<StoreManagementPage />} />

            {/* Quản lý Đơn hàng & Khách hàng */}
            <Route path="orders" element={<OrderListPage />} />
            <Route path="returns" element={<ReturnRequestsPage />} />
            <Route path="users" element={<UserListPage />} />
            <Route path="customers" element={<CustomerListPage />} />
            
            {/* Quản lý Marketing & Đánh giá */}
            <Route path="coupons" element={<CouponManagementPage />} />
            <Route path="promotions" element={<BulkDiscountPage />} />
            <Route path="reviews" element={<ReviewListPage />} />
            <Route path="campaigns" element={<CampaignManagementPage />} />
            <Route path="settings" element={<ShippingSettingsPage />} />
            <Route path="audit-logs" element={<AuditLogsPage />} />
          </Route>
        </Route>
        
        {/* Route 404 */}
        <Route path="*" element={<ClientLayout />}>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      
      <Toaster position="top-right" richColors icons={{
        success: <CheckCircleFill className="product-update-check text-success" size={20} aria-hidden="true" />,
      }} />
    </ConfirmDialogProvider>
  );
}

export default App;
