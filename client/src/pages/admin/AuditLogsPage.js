import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Spinner, Table } from 'react-bootstrap';
import { ClockHistory } from 'react-bootstrap-icons';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';

const ACTION_LABELS = {
  create_product: 'Tạo sản phẩm',
  update_product: 'Cập nhật sản phẩm',
  delete_inventory: 'Xóa biến thể',
  update_order_status: 'Cập nhật trạng thái đơn',
  cancel_order: 'Hủy đơn hàng',
  update_user_role: 'Đổi quyền người dùng',
  lock_user: 'Khóa tài khoản',
  unlock_user: 'Mở khóa tài khoản',
  delete_review: 'Xóa đánh giá',
  hide_review: 'Ẩn đánh giá',
  show_review: 'Hiện đánh giá',
  create_campaign: 'Tạo chiến dịch',
  update_campaign: 'Cập nhật chiến dịch',
  delete_campaign: 'Xóa chiến dịch',
  update_settings: 'Cập nhật vận chuyển',
  approve_return: 'Chấp nhận trả hàng',
  reject_return: 'Từ chối trả hàng',
  bulk_discount: 'Giảm giá hàng loạt',
};

function AuditLogsPage() {
  const { user } = useAuth();
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const { data } = await api.get('/admin/audit-logs', {
        headers: { Authorization: `Bearer ${user.token}` },
        params: { page, limit: 20 },
      });
      setLogs(Array.isArray(data.logs) ? data.logs : []);
      setTotalPages(data.totalPages || 1);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải nhật ký hoạt động.');
    } finally {
      setLoading(false);
    }
  }, [user?.token, page]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div>
      <h2 className="mb-1"><ClockHistory className="me-2" />Nhật ký hoạt động admin</h2>
      <p className="text-muted mb-4">
        Ghi lại các thao tác quan trọng của quản trị viên ({total} bản ghi).
      </p>

      {error && <Alert variant="danger">{error}</Alert>}

      <Card className="shadow-sm border-0">
        <Card.Body className="p-0">
          {loading ? (
            <div className="text-center py-5"><Spinner animation="border" /></div>
          ) : (
            <Table striped hover responsive className="mb-0 align-middle">
              <thead className="bg-light">
                <tr>
                  <th className="ps-4">Thời gian</th>
                  <th>Quản trị viên</th>
                  <th>Hành động</th>
                  <th>Đối tượng</th>
                  <th>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log._id}>
                    <td className="ps-4 small text-nowrap">{new Date(log.createdAt).toLocaleString('vi-VN')}</td>
                    <td>{log.adminName || 'Admin'}</td>
                    <td><Badge bg="dark">{ACTION_LABELS[log.action] || log.action}</Badge></td>
                    <td className="small">
                      {log.targetType || '—'}
                      {log.targetId && <div className="text-muted font-monospace">{String(log.targetId).slice(-8)}</div>}
                    </td>
                    <td className="small text-muted">{log.details || '—'}</td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan="5" className="text-center text-muted py-4">Chưa có hoạt động nào được ghi lại.</td>
                  </tr>
                )}
              </tbody>
            </Table>
          )}
        </Card.Body>
      </Card>

      {totalPages > 1 && (
        <div className="d-flex justify-content-center align-items-center gap-3 mt-3">
          <Button variant="outline-secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Trước
          </Button>
          <span className="small text-muted">Trang {page} / {totalPages}</span>
          <Button variant="outline-secondary" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Sau
          </Button>
        </div>
      )}
    </div>
  );
}

export default AuditLogsPage;
