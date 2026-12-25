import React, { useCallback, useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Spinner, Alert } from 'react-bootstrap';
import { PlusLg, PencilSquare, Trash } from 'react-bootstrap-icons';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'sonner';
import { useConfirm } from '../../components/ConfirmDialog';

const EMPTY_FORM = { name: '', address: '', phone: '' };

function StoreManagementPage() {
  const confirm = useConfirm();
  const { user } = useAuth();
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const fetchStores = useCallback(async () => {
    if (!user?.token) return;
    try {
      setLoading(true);
      const { data } = await api.get('/admin/stores', {
        headers: { Authorization: `Bearer ${user.token}` },
      });
      setStores(Array.isArray(data) ? data : []);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách cửa hàng.');
    } finally {
      setLoading(false);
    }
  }, [user?.token]);

  useEffect(() => {
    fetchStores();
  }, [fetchStores]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEdit = (store) => {
    setEditingId(store._id);
    setForm({ name: store.name || '', address: store.address || '', phone: store.phone || '' });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    try {
      setSaving(true);
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      if (editingId) {
        await api.put(`/admin/stores/${editingId}`, form, config);
        toast.success('Cập nhật cửa hàng thành công!');
      } else {
        await api.post('/admin/stores', form, config);
        toast.success('Tạo cửa hàng thành công!');
      }
      setShowModal(false);
      fetchStores();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể lưu cửa hàng.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (store) => {
    if (!(await confirm(`Bạn có chắc muốn xóa cửa hàng "${store.name}"?`))) return;
    try {
      await api.delete(`/admin/stores/${store._id}`, {
        headers: { Authorization: `Bearer ${user.token}` },
      });
      toast.success('Đã xóa cửa hàng.');
      fetchStores();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa cửa hàng.');
    }
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="mb-0">Quản lý Cửa hàng / Kho</h2>
        <Button variant="dark" onClick={openCreate}>
          <PlusLg className="me-2" /> Thêm cửa hàng
        </Button>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      {loading ? (
        <div className="text-center my-5"><Spinner animation="border" /></div>
      ) : (
        <Table striped bordered hover responsive className="align-middle">
          <thead className="table-dark">
            <tr>
              <th>Tên cửa hàng</th>
              <th>Địa chỉ</th>
              <th>Số điện thoại</th>
              <th className="text-center">Hành động</th>
            </tr>
          </thead>
          <tbody>
            {stores.length === 0 ? (
              <tr><td colSpan="4" className="text-center py-4 text-muted">Chưa có cửa hàng nào.</td></tr>
            ) : stores.map((store) => (
              <tr key={store._id}>
                <td className="fw-semibold">{store.name}</td>
                <td>{store.address}</td>
                <td>{store.phone || '—'}</td>
                <td className="text-center">
                  <Button variant="outline-primary" size="sm" className="me-2" onClick={() => openEdit(store)} title="Sửa">
                    <PencilSquare />
                  </Button>
                  <Button variant="outline-danger" size="sm" onClick={() => handleDelete(store)} title="Xóa">
                    <Trash />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <Modal show={showModal} onHide={() => setShowModal(false)} centered>
        <Form onSubmit={handleSubmit}>
          <Modal.Header closeButton>
            <Modal.Title>{editingId ? 'Sửa cửa hàng' : 'Thêm cửa hàng'}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3">
              <Form.Label>Tên cửa hàng (*)</Form.Label>
              <Form.Control
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label>Địa chỉ (*)</Form.Label>
              <Form.Control
                required
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </Form.Group>
            <Form.Group>
              <Form.Label>Số điện thoại</Form.Label>
              <Form.Control
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="VD: 0901234567"
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Hủy</Button>
            <Button variant="dark" type="submit" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
}

export default StoreManagementPage;
