import React from 'react';
import { Container, Row, Col, Nav } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';

function Footer() {
  return (
    <footer className="site-footer mt-auto pt-5 pb-4">
      <Container>
        <Row className="gy-4 pb-4">
          <Col md={6} lg={4}>
            <div className="d-flex align-items-center gap-2 mb-3">
              <span className="brand-mark" aria-hidden="true">L</span>
              <span className="fw-bold fs-5 tracking-tight">LEMON FASHION</span>
            </div>
            <p className="footer-muted mb-3" style={{ maxWidth: '320px' }}>
              Thời trang năng động, tối giản và thoải mái mỗi ngày dành cho giới trẻ Việt Nam.
            </p>
            <div className="d-flex align-items-center gap-2 small footer-muted">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>Thanh toán an toàn · Đổi trả dễ dàng</span>
            </div>
          </Col>

          <Col xs={6} md={6} lg={2}>
            <h6 className="footer-heading">Mua sắm</h6>
            <Nav className="flex-column gap-2">
              <Nav.Link as={Link} to="/men" className="footer-link p-0">
                Đồ nam
              </Nav.Link>
              <Nav.Link as={Link} to="/women" className="footer-link p-0">
                Đồ nữ
              </Nav.Link>
              <Nav.Link as={Link} to="/search?sort=newest" className="footer-link p-0">
                Sản phẩm mới
              </Nav.Link>
              <Nav.Link as={Link} to="/search?sale=true" className="footer-link p-0">
                Khuyến mãi hot
              </Nav.Link>
            </Nav>
          </Col>

          <Col xs={6} md={6} lg={3}>
            <h6 className="footer-heading">Hỗ trợ khách hàng</h6>
            <Nav className="flex-column gap-2">
              <Nav.Link as={Link} to="/size-guide" className="footer-link p-0">
                Hướng dẫn chọn size
              </Nav.Link>
              <Nav.Link as={Link} to="/privacy-policy" className="footer-link p-0">
                Chính sách bảo mật
              </Nav.Link>
              <Nav.Link as={Link} to="/my-orders" className="footer-link p-0">
                Theo dõi đơn hàng
              </Nav.Link>
              <Nav.Link as={Link} to="/login?tab=register" className="footer-link p-0">
                Đăng ký thành viên
              </Nav.Link>
            </Nav>
          </Col>

          <Col md={6} lg={3}>
            <h6 className="footer-heading">Liên hệ</h6>
            <ul className="list-unstyled footer-muted small d-flex flex-column gap-2 mb-0">
              <li className="d-flex align-items-start gap-2">
                <MapPin size={15} className="mt-1 flex-shrink-0" aria-hidden="true" />
                <span>180 Cao Lỗ, phường 4, quận 8, TP.HCM</span>
              </li>
              <li className="d-flex align-items-center gap-2">
                <Phone size={15} className="flex-shrink-0" aria-hidden="true" />
                <span>Hỗ trợ đặt hàng & tư vấn size qua Chatbot</span>
              </li>
              <li className="d-flex align-items-center gap-2">
                <Mail size={15} className="flex-shrink-0" aria-hidden="true" />
                <span>support@lemonfashion.vn</span>
              </li>
            </ul>
          </Col>
        </Row>

        <div className="footer-bottom pt-3 d-flex flex-column flex-sm-row justify-content-between align-items-center gap-2 small footer-muted">
          <span>&copy; {new Date().getFullYear()} LEMON FASHION · CÔNG TY TNHH STU</span>
          <span>Thiết kế năng động cho thế hệ trẻ Việt</span>
        </div>
      </Container>
    </footer>
  );
}

export default Footer;
