import React from 'react';
import { Nav } from 'react-bootstrap';
import { LinkContainer } from 'react-router-bootstrap'; 
import { 
  HouseDoor, 
  BoxSeam, 
  ListCheck, 
  People, 
  PersonBadge, 
  Star, 
  Tags, 
  BoxArrowRight, 
  BarChartLine, 
  Grid,
  Percent,
  ArrowReturnLeft,
  CalendarEvent,
  Truck,
  JournalText,
  Shop,
   Shuffle,
   CloudDownload
} from 'react-bootstrap-icons'; 
import { Button } from 'react-bootstrap';
import { useAuth } from '../../context/AuthContext';

function AdminSidebar({ open = false, onClose = () => {} }) {
  const { logout } = useAuth();

  return (
    <aside className={`admin-sidebar bg-dark text-white p-3 d-flex flex-column${open ? ' show' : ''}`}>
      <Button
        variant="outline-light"
        size="sm"
        className="d-lg-none align-self-end mb-2"
        onClick={onClose}
        aria-label="Đóng menu quản trị"
      >
        Đóng
      </Button>
      <h4 className="text-center mb-4 mt-2">Admin Panel</h4>
      
      <Nav className="admin-sidebar-menu flex-column flex-nowrap flex-grow-1" onClick={onClose}>
        
        <LinkContainer to="/admin/dashboard">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <BarChartLine size={20} className="me-2" />
            Thống kê
          </Nav.Link>
        </LinkContainer>

        <LinkContainer to="/admin/products">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <BoxSeam size={20} className="me-2" />
            Quản lý Sản phẩm
          </Nav.Link>
        </LinkContainer>

        <LinkContainer to="/admin/style-preview">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <Shuffle size={20} className="me-2" aria-hidden="true" />
            Phòng thử nghiệm
          </Nav.Link>
        </LinkContainer>
        <LinkContainer to="/admin/product-import-preview">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <CloudDownload size={20} className="me-2" aria-hidden="true" />
            Kho sản phẩm chờ duyệt
          </Nav.Link>
        </LinkContainer>

        {/* --- 2. THÊM MỤC QUẢN LÝ DANH MỤC TẠI ĐÂY --- */}
        <LinkContainer to="/admin/categories">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <Grid size={20} className="me-2" />
            Quản lý Danh mục
          </Nav.Link>
        </LinkContainer>
        <LinkContainer to="/admin/stores">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <Shop size={20} className="me-2" />
            Quản lý Cửa hàng
          </Nav.Link>
        </LinkContainer>

        {/* ------------------------------------------- */}

        <LinkContainer to="/admin/orders">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <ListCheck size={20} className="me-2" />
            Quản lý Đơn hàng
          </Nav.Link>
        </LinkContainer>

        <LinkContainer to="/admin/returns">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <ArrowReturnLeft size={20} className="me-2" />
            Yêu cầu trả hàng
          </Nav.Link>
        </LinkContainer>

        <LinkContainer to="/admin/users">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <People size={20} className="me-2" />
            Quản lý tài khoản
          </Nav.Link>
        </LinkContainer>

        <LinkContainer to="/admin/customers">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <PersonBadge size={20} className="me-2" />
            Quản lý khách hàng
          </Nav.Link>
        </LinkContainer>

        <LinkContainer to="/admin/promotions">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <Percent size={20} className="me-2" />
            Quản lý Khuyến mãi
          </Nav.Link>
        </LinkContainer>

        <LinkContainer to="/admin/coupons">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <Tags size={20} className="me-2" />
            Quản lý mã giảm giá
          </Nav.Link>
        </LinkContainer>
        
        <LinkContainer to="/admin/reviews">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <Star size={20} className="me-2" />
            Quản lý đánh giá
          </Nav.Link>
        </LinkContainer>

        <LinkContainer to="/admin/campaigns">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <CalendarEvent size={20} className="me-2" />
            Chiến dịch & Theme
          </Nav.Link>
        </LinkContainer>

        <LinkContainer to="/admin/settings">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <Truck size={20} className="me-2" />
            Cấu hình vận chuyển
          </Nav.Link>
        </LinkContainer>

        <LinkContainer to="/admin/audit-logs">
          <Nav.Link className="text-white d-flex align-items-center mb-2">
            <JournalText size={20} className="me-2" />
            Nhật ký Admin
          </Nav.Link>
        </LinkContainer>

      </Nav>

      <div className="flex-shrink-0 pt-2 border-top border-secondary">
        <LinkContainer to="/">
          <Nav.Link className="text-white d-flex align-items-center px-3 py-2 mb-1" onClick={onClose}>
            <HouseDoor size={20} className="me-2" aria-hidden="true" />
            Về trang chủ
          </Nav.Link>
        </LinkContainer>
        <Button 
          variant="outline-light" 
          className="w-100 d-flex align-items-center justify-content-center border-0"
          onClick={logout}
        >
          <BoxArrowRight size={20} className="me-2" />
          Đăng xuất
        </Button>
      </div>
    </aside>
  );
}

export default AdminSidebar;
