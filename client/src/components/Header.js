import React, { useEffect, useState } from 'react';
import { Navbar, Nav, Container, NavDropdown, Badge } from 'react-bootstrap';
import { Search, Cart, Person, Heart, Sun, Moon } from 'react-bootstrap-icons';
import { LinkContainer } from 'react-router-bootstrap';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import SearchModal from './SearchModal';
import NotificationBell from './NotificationBell';
import { useCampaign } from '../context/CampaignContext';
import { useColorMode } from '../context/ColorModeContext';

function Header() {
  const { user, logout, wishlist } = useAuth();
  const { campaign } = useCampaign();
  const { mode, toggleMode } = useColorMode();
  const [showSearch, setShowSearch] = useState(false);
  const [cartCount, setCartCount] = useState(0);

  useEffect(() => {
    const loadCartCount = async () => {
      if (!user?.token) {
        setCartCount(0);
        return;
      }
      try {
        const { data } = await api.get('/cart', {
          headers: { Authorization: `Bearer ${user.token}` },
        });
        setCartCount(data.reduce((sum, item) => sum + item.quantity, 0));
      } catch {
        setCartCount(0);
      }
    };

    loadCartCount();
    window.addEventListener('cart-updated', loadCartCount);
    return () => window.removeEventListener('cart-updated', loadCartCount);
  }, [user]);

  return (
    <header className="site-header sticky-top">
      {campaign?.announcement && (
        <div className="theme-announcement text-center py-2 px-3 small fw-semibold">
          {campaign.announcement}
        </div>
      )}
      <Navbar expand="lg" className="site-navbar">
        <Container>
          <Navbar.Brand as={NavLink} to="/" end className="brand-wordmark d-flex align-items-center gap-2">
            <span className="brand-mark" aria-hidden="true">L</span>
            <span>
              LEMON <span className="brand-wordmark-sub">FASHION</span>
            </span>
          </Navbar.Brand>

          <div className="d-flex align-items-center gap-1 d-lg-none">
            <button
              type="button"
              className="header-icon-btn"
              onClick={toggleMode}
              aria-label={mode === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              title={mode === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
            >
              {mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <Navbar.Toggle aria-controls="main-navbar" className="border-0 shadow-none" />
          </div>

          <Navbar.Collapse id="main-navbar">
            <Nav className="mx-auto gap-lg-1 site-nav-links">
              <Nav.Link as={NavLink} to="/" end>
                Trang chủ
              </Nav.Link>
              <Nav.Link as={NavLink} to="/men">
                Đồ nam
              </Nav.Link>
              <Nav.Link as={NavLink} to="/women">
                Đồ nữ
              </Nav.Link>
              <Nav.Link as={NavLink} to="/search?sort=newest">
                Mới về
              </Nav.Link>
              <Nav.Link as={NavLink} to="/search?sale=true" className="nav-sale-link">
                Sale hot
              </Nav.Link>
              <Nav.Link as={NavLink} to="/size-guide">
                Chọn size
              </Nav.Link>
              <Nav.Link as={NavLink} to="/outfit-mixer">
                Phối đồ
              </Nav.Link>
            </Nav>

            <Nav className="align-items-lg-center gap-lg-1">
              <button
                type="button"
                className="header-search-trigger d-none d-lg-inline-flex align-items-center gap-2 me-1"
                onClick={() => setShowSearch(true)}
                aria-label="Tìm kiếm sản phẩm"
              >
                <Search size={15} aria-hidden="true" />
                <span>Tìm kiếm...</span>
              </button>

              <Nav.Link
                as="button"
                type="button"
                className="border-0 bg-transparent d-flex d-lg-none align-items-center"
                onClick={() => setShowSearch(true)}
                aria-label="Tìm kiếm sản phẩm"
              >
                <Search className="me-1" aria-hidden="true" />
                <span className="ms-2">Tìm kiếm</span>
              </Nav.Link>

              <button
                type="button"
                className="header-icon-btn d-none d-lg-inline-flex"
                onClick={toggleMode}
                aria-label={mode === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
                title={mode === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              >
                {mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>

              <NavLink
                to="/wishlist"
                className={({ isActive }) =>
                  `nav-link header-icon-link d-flex align-items-center position-relative${isActive ? ' active' : ''}`
                }
                aria-label={
                  wishlist.length > 0
                    ? `Sản phẩm yêu thích, ${wishlist.length} sản phẩm`
                    : 'Sản phẩm yêu thích'
                }
              >
                <Heart size={18} aria-hidden="true" />
                <span className="d-lg-none ms-2">Yêu thích</span>
                {wishlist.length > 0 && (
                  <Badge pill bg="danger" className="cart-count-badge">
                    {wishlist.length > 99 ? '99+' : wishlist.length}
                  </Badge>
                )}
              </NavLink>

              <NavLink
                to="/cart"
                className={({ isActive }) =>
                  `nav-link header-icon-link d-flex align-items-center position-relative${isActive ? ' active' : ''}`
                }
                aria-label={cartCount > 0 ? `Giỏ hàng, ${cartCount} sản phẩm` : 'Giỏ hàng'}
              >
                <Cart size={18} aria-hidden="true" />
                <span className="d-lg-none ms-2">Giỏ hàng</span>
                {cartCount > 0 && (
                  <Badge pill bg="danger" className="cart-count-badge">
                    {cartCount > 99 ? '99+' : cartCount}
                  </Badge>
                )}
              </NavLink>

              {user && <NotificationBell />}

              {user ? (
                <NavDropdown
                  title={<span className="fw-semibold">{user.name}</span>}
                  id="username-dropdown"
                  align="end"
                  className="ms-lg-1"
                >
                  {user.role === 'admin' && (
                    <LinkContainer to="/admin">
                      <NavDropdown.Item>Trang Quản Trị</NavDropdown.Item>
                    </LinkContainer>
                  )}
                  <LinkContainer to="/profile">
                    <NavDropdown.Item>Tài khoản</NavDropdown.Item>
                  </LinkContainer>
                  <LinkContainer to="/my-orders">
                    <NavDropdown.Item>Đơn hàng của tôi</NavDropdown.Item>
                  </LinkContainer>
                  <LinkContainer to="/wishlist">
                    <NavDropdown.Item>Sản phẩm yêu thích</NavDropdown.Item>
                  </LinkContainer>
                  <NavDropdown.Divider />
                  <NavDropdown.Item onClick={logout}>Đăng xuất</NavDropdown.Item>
                </NavDropdown>
              ) : (
                <NavLink
                  to="/login"
                  className="btn header-login-btn rounded-pill d-inline-flex align-items-center gap-1 ms-lg-1"
                  aria-label="Tài khoản / Đăng nhập"
                >
                  <Person size={17} aria-hidden="true" />
                  <span>Đăng nhập</span>
                </NavLink>
              )}
            </Nav>
          </Navbar.Collapse>
        </Container>
      </Navbar>

      <SearchModal show={showSearch} onHide={() => setShowSearch(false)} />
    </header>
  );
}

export default Header;
