import React, { useCallback, useEffect, useState } from 'react';
import { Badge, NavDropdown, Spinner } from 'react-bootstrap';
import { Bell, Check2All } from 'react-bootstrap-icons';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api';

const formatTime = (value) =>
  new Date(value).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });

export default function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const token = user?.token;
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const config = useCallback(
    () => ({ headers: { Authorization: `Bearer ${token}` } }),
    [token]
  );

  const loadNotifications = useCallback(
    async (showLoading = false) => {
      if (!token) {
        setNotifications([]);
        setUnreadCount(0);
        return;
      }
      try {
        if (showLoading) setLoading(true);
        const { data } = await api.get('/notifications', config());
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      } catch {
        // Không chặn giao diện nếu tải thông báo lỗi.
      } finally {
        if (showLoading) setLoading(false);
      }
    },
    [token, config]
  );

  useEffect(() => {
    loadNotifications();
    if (!token) return undefined;
    const timer = setInterval(() => loadNotifications(), 30000);
    const handleFocus = () => loadNotifications();
    window.addEventListener('focus', handleFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', handleFocus);
    };
  }, [loadNotifications, token]);

  const handleItemClick = async (item) => {
    if (!token) return;
    if (!item.read) {
      try {
        await api.put(`/notifications/${item._id}/read`, {}, config());
        setNotifications((prev) => prev.map((n) => (n._id === item._id ? { ...n, read: true } : n)));
        setUnreadCount((count) => Math.max(0, count - 1));
      } catch {
        // Vẫn cho phép mở link nếu đánh dấu đã đọc thất bại.
      }
    }
    navigate(item.link || '/my-orders');
  };

  const handleMarkAllRead = async () => {
    if (!token || unreadCount === 0) return;
    try {
      await api.put('/notifications/read-all', {}, config());
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // Bỏ qua lỗi mạng, người dùng có thể thử lại.
    }
  };

  if (!user) return null;

  return (
    <NavDropdown
      id="notification-dropdown"
      align="end"
      onToggle={(isOpen) => {
        if (isOpen) loadNotifications();
      }}
      title={
        <span className="d-inline-flex align-items-center position-relative">
          <Bell aria-hidden="true" />
          <span className="d-lg-none ms-2">Thông báo</span>
          <span className="visually-hidden">Thông báo</span>
          {unreadCount > 0 && (
            <Badge pill bg="danger" className="cart-count-badge">
              {unreadCount > 99 ? '99+' : unreadCount}
            </Badge>
          )}
        </span>
      }
    >
      <div style={{ width: 'min(320px, calc(100vw - 24px))', maxHeight: '420px', overflowY: 'auto' }}>
        {loading ? (
          <div className="text-center py-3">
            <Spinner animation="border" size="sm" />
          </div>
        ) : notifications.length === 0 ? (
          <NavDropdown.Item disabled>Không có thông báo</NavDropdown.Item>
        ) : (
          notifications.map((item) => (
            <NavDropdown.Item
              key={item._id}
              as="button"
              type="button"
              className={`text-start text-wrap ${item.read ? '' : 'bg-light fw-semibold'}`}
              onClick={() => handleItemClick(item)}
            >
              <div className="small">{item.title}</div>
              <div className="small text-muted fw-normal">{item.message}</div>
              <div className="text-muted fw-normal" style={{ fontSize: '0.72rem' }}>
                {formatTime(item.createdAt)}
              </div>
            </NavDropdown.Item>
          ))
        )}
        {notifications.length > 0 && (
          <>
            <NavDropdown.Divider />
            <NavDropdown.Item
              as="button"
              type="button"
              className="text-start small"
              disabled={unreadCount === 0}
              onClick={handleMarkAllRead}
            >
              <Check2All className="me-1" aria-hidden="true" />
              Đánh dấu tất cả đã đọc
            </NavDropdown.Item>
          </>
        )}
      </div>
    </NavDropdown>
  );
}
