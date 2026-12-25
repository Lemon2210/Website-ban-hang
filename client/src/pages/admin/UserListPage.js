import React, { useCallback, useEffect, useState } from 'react';
import { Table, Badge, Spinner, Alert, Form, Pagination, Row, Col, InputGroup, FormControl } from 'react-bootstrap';
import { Search } from 'react-bootstrap-icons';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'sonner';
import { useConfirm } from '../../components/ConfirmDialog';

function UserListPage() {
  const confirm = useConfirm();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [lockedFilter, setLockedFilter] = useState('');
  const { user: currentUser } = useAuth();

  const fetchUsers = useCallback(async () => {
    if (!currentUser?.token) return;
    try {
      setLoading(true);
      setError(null);
      const config = { headers: { Authorization: `Bearer ${currentUser.token}` } };
      const { data } = await api.get('/admin/users', {
        ...config,
        params: {
          page,
          limit: 10,
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(roleFilter ? { role: roleFilter } : {}),
          ...(lockedFilter ? { locked: lockedFilter } : {}),
        },
      });
      setUsers(Array.isArray(data) ? data : (data.users || []));
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      setError('Không thể tải danh sách tài khoản.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, page, search, roleFilter, lockedFilter]);

  useEffect(() => {
    const timer = setTimeout(fetchUsers, 300);
    return () => clearTimeout(timer);
  }, [fetchUsers]);

  const handleChangeRole = async (userId, newRole) => {
    if (userId === currentUser._id) {
      toast.error('Bạn không thể tự thay đổi quyền của chính mình!');
      fetchUsers();
      return;
    }
    if (!(await confirm(`Bạn có chắc muốn đổi quyền của tài khoản này thành "${newRole}"?`))) {
      fetchUsers();
      return;
    }
    try {
      const config = { headers: { Authorization: `Bearer ${currentUser.token}` } };
      await api.put(`/admin/users/${userId}/role`, { role: newRole }, config);
      toast.success('Cập nhật quyền thành công!');
      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi khi cập nhật quyền.');
    }
  };

  return (
    <div>
      <h1 className="mb-4">Quản lý Tài khoản</h1>

      <Row className="g-2 mb-3">
        <Col md={6}>
          <InputGroup>
            <InputGroup.Text className="bg-white border-end-0"><Search /></InputGroup.Text>
            <FormControl
              placeholder="Tìm theo tên hoặc email..."
              className="border-start-0 ps-0"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </InputGroup>
        </Col>
        <Col md={3}>
          <Form.Select
            aria-label="Lọc theo vai trò"
            value={roleFilter}
            onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
          >
            <option value="">Tất cả vai trò</option>
            <option value="admin">Admin</option>
            <option value="user">User</option>
          </Form.Select>
        </Col>
        <Col md={3}>
          <Form.Select
            aria-label="Lọc theo trạng thái khóa"
            value={lockedFilter}
            onChange={(e) => { setLockedFilter(e.target.value); setPage(1); }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="false">Đang hoạt động</option>
            <option value="true">Đã khóa</option>
          </Form.Select>
        </Col>
      </Row>

      {error && <Alert variant="danger">{error}</Alert>}
      {loading ? (
        <div className="text-center my-5"><Spinner animation="border" /></div>
      ) : (
        <Table striped bordered hover responsive className="align-middle">
          <thead className="table-dark">
            <tr>
              <th>ID</th>
              <th>Tên người dùng</th>
              <th>Email</th>
              <th>Vai trò hiện tại</th>
              <th>Phân quyền (Thay đổi)</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u._id}>
                <td>{u._id.substring(0, 10)}...</td>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>
                  {u.role === 'admin' ? <Badge bg="danger">Admin</Badge> : <Badge bg="primary">User</Badge>}
                  {u.isLocked && <Badge bg="secondary" className="ms-1">Đã khóa</Badge>}
                </td>
                <td>
                  <Form.Select
                    size="sm"
                    value={u.role}
                    onChange={(e) => handleChangeRole(u._id, e.target.value)}
                    style={{ maxWidth: '150px' }}
                    disabled={u._id === currentUser._id}
                  >
                    <option value="user">User (Khách hàng)</option>
                    <option value="admin">Admin (Quản trị)</option>
                  </Form.Select>
                </td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr><td colSpan="5" className="text-center py-4 text-muted">Không tìm thấy tài khoản nào.</td></tr>
            )}
          </tbody>
        </Table>
      )}

      {totalPages > 1 && (
        <Pagination className="justify-content-center mt-4">
          {Array.from({ length: totalPages }, (_, index) => index + 1).map((p) => (
            <Pagination.Item key={p} active={p === page} onClick={() => setPage(p)}>
              {p}
            </Pagination.Item>
          ))}
        </Pagination>
      )}
    </div>
  );
}

export default UserListPage;
