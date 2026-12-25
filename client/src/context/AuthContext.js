import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '../api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(
    JSON.parse(localStorage.getItem('userInfo')) || null
  );
  const [wishlist, setWishlist] = useState([]);

  const authConfig = () => ({
    headers: { Authorization: `Bearer ${user?.token}` },
  });

  useEffect(() => {
    if (!user?.token) {
      setWishlist([]);
      return undefined;
    }
    let cancelled = false;
    const loadWishlist = async () => {
      try {
        const { data } = await api.get('/auth/wishlist', {
          headers: { Authorization: `Bearer ${user.token}` },
        });
        if (!cancelled) setWishlist(Array.isArray(data) ? data : []);
      } catch {
        if (!cancelled) setWishlist([]);
      }
    };
    loadWishlist();
    return () => {
      cancelled = true;
    };
  }, [user?.token]);

  const login = async (email, password, captchaToken) => {
    try {
      const config = { headers: { 'Content-Type': 'application/json' } };
      const { data } = await api.post(
        '/auth/login',
        { email, password, captchaToken },
        config
      );

      localStorage.setItem('userInfo', JSON.stringify(data));
      setUser(data);
      return { success: true, user: data };
    } catch (error) {
      const message = error.response?.data?.message || "Email hoặc mật khẩu sai";
      return { success: false, message };
    }
  };

  const loginWithGoogle = async (credential) => {
    try {
      const { data } = await api.post(
        '/auth/google',
        { credential },
        { headers: { 'Content-Type': 'application/json' } }
      );
      localStorage.setItem('userInfo', JSON.stringify(data));
      setUser(data);
      return { success: true, user: data };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Đăng nhập Google thất bại.',
      };
    }
  };

  const register = async (name, email, password, captchaToken) => {
    try {
      const config = { headers: { 'Content-Type': 'application/json' } };
      const { data } = await api.post(
        '/auth/register',
        { name, email, password, captchaToken },
        config
      );
      return { success: true, user: data };
    } catch (error) {
      const message =
        error.response && error.response.data.message
          ? error.response.data.message
          : 'Không thể đăng ký. Vui lòng thử lại.';
      return { success: false, message };
    }
  };

  const updateUser = (updatedUser) => {
    localStorage.setItem('userInfo', JSON.stringify(updatedUser));
    setUser(updatedUser);
  };

  const logout = () => {
    localStorage.removeItem('userInfo');
    setUser(null);
    setWishlist([]);
  };

  const isWishlisted = (productId) =>
    wishlist.some((item) => String(item?._id || item) === String(productId));

  const toggleWishlist = async (productId) => {
    if (!user?.token) {
      return { success: false, message: 'Vui lòng đăng nhập để lưu sản phẩm yêu thích.' };
    }
    const wasWishlisted = isWishlisted(productId);
    try {
      const { data } = wasWishlisted
        ? await api.delete(`/auth/wishlist/${productId}`, authConfig())
        : await api.post(`/auth/wishlist/${productId}`, {}, authConfig());
      setWishlist(Array.isArray(data) ? data : []);
      return { success: true, added: !wasWishlisted };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Không thể cập nhật danh sách yêu thích.',
      };
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, login, loginWithGoogle, register, logout, updateUser, wishlist, isWishlisted, toggleWishlist }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  return useContext(AuthContext);
};
