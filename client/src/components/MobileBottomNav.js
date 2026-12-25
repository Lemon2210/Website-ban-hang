import React from 'react';
import { NavLink } from 'react-router-dom';
import { Cart, Grid, Heart, HouseDoor, Person } from 'react-bootstrap-icons';
import { useAuth } from '../context/AuthContext';

function MobileBottomNav() {
  const { user } = useAuth();

  const navClass = ({ isActive }) => `mobile-bottom-nav-link${isActive ? ' active' : ''}`;

  return (
    <nav className="mobile-bottom-nav d-lg-none" aria-label="Điều hướng nhanh trên điện thoại">
      <NavLink to="/" end className={navClass}>
        <HouseDoor size={20} aria-hidden="true" />
        <span>Trang chủ</span>
      </NavLink>
      <NavLink to="/search" className={navClass}>
        <Grid size={20} aria-hidden="true" />
        <span>Sản phẩm</span>
      </NavLink>
      <NavLink to="/cart" className={navClass}>
        <Cart size={20} aria-hidden="true" />
        <span>Giỏ hàng</span>
      </NavLink>
      <NavLink to="/wishlist" className={navClass}>
        <Heart size={20} aria-hidden="true" />
        <span>Yêu thích</span>
      </NavLink>
      <NavLink to={user ? '/profile' : '/login'} className={navClass}>
        <Person size={20} aria-hidden="true" />
        <span>Tài khoản</span>
      </NavLink>
    </nav>
  );
}

export default MobileBottomNav;
