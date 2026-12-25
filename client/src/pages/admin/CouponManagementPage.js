import React, { useCallback, useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Row, Col, Spinner, Pagination, InputGroup, FormControl } from 'react-bootstrap';
import { Trash, Plus, Search } from 'react-bootstrap-icons';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'sonner';
import { useConfirm } from '../../components/ConfirmDialog';

const EMPTY_FORM = {
  code: '',
  type: 'percent',
  value: '',
  minOrderValue: 0,
  expirationDate: '',
  usageLimit: '',
  perUserLimit: '',
  applicableCategories: [],
  applicableProducts: [],
};

function CouponManagementPage() {
  const confirm = useConfirm();
  const [coupons, setCoupons] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const { user } = useAuth();

  const [formData, setFormData] = useState(EMPTY_FORM);

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const [catRes, firstProductRes] = await Promise.all([
          api.get('/categories'),
          api.get('/products', { params: { page: 1, limit: 48 } }),
        ]);
        setCategories(Array.isArray(catRes.data) ? catRes.data : []);
        const firstProductPage = firstProductRes.data;
        const allProducts = Array.isArray(firstProductPage)
          ? [...firstProductPage]
          : [...(firstProductPage.products || [])];
        for (let productPage = 2; productPage <= (firstProductPage.totalPages || 1); productPage += 1) {
          const { data } = await api.get('/products', { params: { page: productPage, limit: 48 } });
          allProducts.push(...(Array.isArray(data) ? data : (data.products || [])));
        }
        setProducts(allProducts);
      } catch {
        setCategories([]);
        setProducts([]);
      }
    };
    loadOptions();
  }, []);

  const fetchCoupons = useCallback(async () => {
    if (!user?.token) return;
    try {
      setLoading(true);
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const { data } = await api.get('/coupons', {
        ...config,
        params: {
          page,
          limit: 10,
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
        },
      });
      setCoupons(Array.isArray(data) ? data : (data.coupons || []));
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [user, page, search, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(fetchCoupons, 300);
    return () => clearTimeout(timer);
  }, [fetchCoupons]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const payload = {
        ...formData,
        usageLimit: formData.usageLimit === '' ? null : Number(formData.usageLimit),
        perUserLimit: formData.perUserLimit === '' ? null : Number(formData.perUserLimit),
      };
      await api.post('/coupons', payload, config);
      toast.success('Tạo mã giảm giá thành công!');
      setShowModal(false);
      setFormData(EMPTY_FORM);
      setPage(1);
      fetchCoupons();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi khi tạo mã.');
    }
  };

  const handleDelete = async (id) => {
    if (!(await confirm('Bạn có chắc muốn xóa mã này?'))) return;
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      await api.delete(`/coupons/${id}`, config);
      toast.success('Đã xóa mã.');
      fetchCoupons();
    } catch (err) {
      toast.error('Lỗi xóa mã.');
    }
  };

  const renderPagination = () => {
    if (totalPages <= 1) return null;
    const items = [];
    for (let p = 1; p <= totalPages; p += 1) {
      items.push(
        <Pagination.Item key={p} active={p === page} onClick={() => setPage(p)}>
          {p}
        </Pagination.Item>
      );
    }
    return <Pagination className="justify-content-center mt-4">{items}</Pagination>;
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2>Quản lý Mã Giảm Giá</h2>
        <Button variant="dark" onClick={() => setShowModal(true)}>
          <Plus size={20} className="me-2" /> Thêm Mã Mới
        </Button>
      </div>

      <Row className="g-2 mb-3">
        <Col md={6}>
          <InputGroup>
            <InputGroup.Text className="bg-white border-end-0"><Search /></InputGroup.Text>
            <FormControl
              placeholder="Tìm mã giảm giá..."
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
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Lọc trạng thái mã giảm giá"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="expired">Đã hết hạn</option>
            <option value="inactive">Đang tạm khóa</option>
          </Form.Select>
        </Col>
      </Row>

      {loading ? (
        <div className="text-center my-5"><Spinner animation="border" /></div>
      ) : (
        <Table striped bordered hover responsive>
          <thead className="table-dark">
            <tr>
              <th>Mã Code</th>
              <th>Loại</th>
              <th>Giá trị</th>
              <th>Đơn tối thiểu</th>
              <th>Lượt dùng</th>
              <th>Hết hạn</th>
              <th>Hành động</th>
            </tr>
          </thead>
          <tbody>
            {coupons.length === 0 ? (
              <tr><td colSpan="7" className="text-center">Chưa có mã giảm giá nào.</td></tr>
            ) : (
              coupons.map((c) => (
                <tr key={c._id}>
                  <td className="fw-bold text-primary">{c.code}</td>
                  <td>{c.type === 'percent' ? 'Phần trăm' : 'Số tiền'}</td>
                  <td>{c.type === 'percent' ? `${c.value}%` : `${c.value.toLocaleString()}₫`}</td>
                  <td>{c.minOrderValue.toLocaleString()}₫</td>
                  <td>{c.usedCount || 0}{c.usageLimit ? ` / ${c.usageLimit}` : ''}</td>
                  <td>{new Date(c.expirationDate).toLocaleDateString('vi-VN')}</td>
                  <td>
                    <Button variant="outline-danger" size="sm" onClick={() => handleDelete(c._id)} title="Xóa mã">
                      <Trash />
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      )}

      {renderPagination()}

      <Modal show={showModal} onHide={() => setShowModal(false)} centered size="lg" scrollable>
        <Modal.Header closeButton><Modal.Title>Tạo Mã Giảm Giá</Modal.Title></Modal.Header>
        <Form onSubmit={handleCreate}>
          <Modal.Body>
            <Row className="mb-3">
              <Col>
                <Form.Label>Mã Code (*)</Form.Label>
                <Form.Control
                  required
                  placeholder="VD: SALE50"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                />
              </Col>
              <Col>
                <Form.Label>Ngày hết hạn (*)</Form.Label>
                <Form.Control
                  required
                  type="date"
                  value={formData.expirationDate}
                  onChange={(e) => setFormData({ ...formData, expirationDate: e.target.value })}
                />
              </Col>
            </Row>
            <Row className="mb-3">
              <Col>
                <Form.Label>Loại giảm giá</Form.Label>
                <Form.Select value={formData.type} onChange={(e) => setFormData({ ...formData, type: e.target.value })}>
                  <option value="percent">Theo Phần trăm (%)</option>
                  <option value="fixed">Số tiền cố định (VND)</option>
                </Form.Select>
              </Col>
              <Col>
                <Form.Label>Giá trị giảm (*)</Form.Label>
                <Form.Control
                  required
                  type="number"
                  min="1"
                  placeholder={formData.type === 'percent' ? 'VD: 10' : 'VD: 50000'}
                  value={formData.value}
                  onChange={(e) => setFormData({ ...formData, value: e.target.value })}
                />
              </Col>
            </Row>
            <Row className="mb-3">
              <Col md={4}>
                <Form.Label>Đơn hàng tối thiểu (VND)</Form.Label>
                <Form.Control
                  type="number"
                  min="0"
                  value={formData.minOrderValue}
                  onChange={(e) => setFormData({ ...formData, minOrderValue: e.target.value })}
                />
              </Col>
              <Col md={4}>
                <Form.Label>Tổng lượt dùng</Form.Label>
                <Form.Control
                  type="number"
                  min="1"
                  placeholder="Không giới hạn"
                  value={formData.usageLimit}
                  onChange={(e) => setFormData({ ...formData, usageLimit: e.target.value })}
                />
              </Col>
              <Col md={4}>
                <Form.Label>Lượt dùng / khách</Form.Label>
                <Form.Control
                  type="number"
                  min="1"
                  placeholder="Không giới hạn"
                  value={formData.perUserLimit}
                  onChange={(e) => setFormData({ ...formData, perUserLimit: e.target.value })}
                />
              </Col>
            </Row>
            <Form.Group className="mb-3">
              <Form.Label>Danh mục áp dụng (bỏ trống = tất cả)</Form.Label>
              <Form.Select
                multiple
                size={4}
                value={formData.applicableCategories}
                onChange={(e) => setFormData({
                  ...formData,
                  applicableCategories: Array.from(e.target.selectedOptions, (option) => option.value),
                })}
              >
                {categories.map((cat) => (
                  <option key={cat._id} value={cat._id}>
                    {cat.parent?.name ? `${cat.parent.name} › ` : ''}{cat.name}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
            <Form.Group className="mb-2">
              <Form.Label>Sản phẩm cụ thể (bỏ trống = tất cả)</Form.Label>
              <Form.Select
                multiple
                size={4}
                value={formData.applicableProducts}
                onChange={(e) => setFormData({
                  ...formData,
                  applicableProducts: Array.from(e.target.selectedOptions, (option) => option.value),
                })}
              >
                {products.map((p) => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </Form.Select>
              <Form.Text className="text-muted">Giữ Ctrl/Cmd để chọn nhiều.</Form.Text>
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Hủy</Button>
            <Button variant="dark" type="submit">Tạo Mã</Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
}

export default CouponManagementPage;
