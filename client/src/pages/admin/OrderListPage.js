import React, { useCallback, useEffect, useState } from 'react';
import {
  Table,
  Button,
  Badge,
  Spinner,
  Alert,
  Row,
  Col,
  InputGroup,
  FormControl,
  Card,
  Form,
  Modal,
  Image,
  Pagination,
} from 'react-bootstrap';
import { Search, Download, Eye, XCircle } from 'react-bootstrap-icons';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'sonner';
import { SHIPPING_FEE } from '../../utils/pricing';

const STATUS_LABELS = {
  Pending: 'Chờ xử lý',
  Processing: 'Đang chuẩn bị',
  Shipping: 'Đang giao',
  Delivered: 'Đã giao',
  Cancelled: 'Đã hủy',
};

const PAYMENT_STATUS_LABELS = {
  Unpaid: 'Chưa thanh toán',
  Paid: 'Đã thanh toán',
  Refunded: 'Đã hoàn tiền',
  Failed: 'Thanh toán lỗi',
};

const EMPTY_FILTERS = {
  status: '',
  paymentMethod: '',
  paymentStatus: '',
  from: '',
  to: '',
};

function OrderListPage() {
  const { user } = useAuth();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [exporting, setExporting] = useState(false);

  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [orderToCancel, setOrderToCancel] = useState(null);

  const buildParams = useCallback(
    (includePaging) => {
      const params = {};
      if (searchTerm.trim()) params.search = searchTerm.trim();
      if (filters.status) params.status = filters.status;
      if (filters.paymentMethod) params.paymentMethod = filters.paymentMethod;
      if (filters.paymentStatus) params.paymentStatus = filters.paymentStatus;
      if (filters.from) params.from = filters.from;
      if (filters.to) params.to = filters.to;
      if (includePaging) {
        params.page = page;
        params.limit = 10;
      }
      return params;
    },
    [searchTerm, filters, page]
  );

  const fetchOrders = useCallback(async () => {
    if (!user || !user.token) return;
    try {
      setLoading(true);
      setError(null);
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const { data } = await api.get('/admin/orders', { ...config, params: buildParams(true) });
      setOrders(data.orders || []);
      setPagination({ total: data.total || 0, totalPages: data.totalPages || 1 });
    } catch (err) {
      console.error(err);
      setError('Không thể tải danh sách đơn hàng.');
    } finally {
      setLoading(false);
    }
  }, [user, buildParams]);

  useEffect(() => {
    const timer = setTimeout(fetchOrders, 300);
    return () => clearTimeout(timer);
  }, [fetchOrders]);

  const updateFilter = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
    setPage(1);
  };

  const resetFilters = () => {
    setSearchTerm('');
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(searchTerm.trim()) || Object.values(filters).some((value) => Boolean(value));

  const handleStatusChange = async (orderId, newStatus) => {
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      await api.put(`/admin/orders/${orderId}/status`, { status: newStatus }, config);
      toast.success(`Đã cập nhật trạng thái đơn hàng thành: ${STATUS_LABELS[newStatus] || newStatus}`);

      setOrders((prevOrders) =>
        prevOrders.map((order) => {
          if (order._id !== orderId) return order;
          return {
            ...order,
            status: newStatus,
            paymentStatus:
              newStatus === 'Delivered' && order.paymentMethod !== 'MOMO'
                ? 'Paid'
                : order.paymentStatus,
          };
        })
      );
      if (filters.status && filters.status !== newStatus) {
        fetchOrders();
      }
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Lỗi khi cập nhật trạng thái.');
      fetchOrders();
    }
  };

  const handleViewDetails = async (orderId) => {
    setShowDetailModal(true);
    setLoadingDetails(true);
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const { data } = await api.get(`/admin/orders/${orderId}`, config);
      setSelectedOrder(data);
    } catch (err) {
      toast.error('Không thể tải chi tiết đơn hàng.');
      setShowDetailModal(false);
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleCancelClick = (orderId) => {
    setOrderToCancel(orderId);
    setShowCancelModal(true);
  };

  const confirmCancelOrder = async () => {
    if (!orderToCancel) return;
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      await api.put(`/admin/orders/${orderToCancel}/cancel`, {}, config);
      toast.success('Đã hủy đơn hàng thành công.');
      setShowCancelModal(false);
      fetchOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi khi hủy đơn.');
      setShowCancelModal(false);
    }
  };

  const handleExport = async () => {
    if (exporting) return;
    try {
      setExporting(true);
      const { data, headers: responseHeaders } = await api.get('/admin/orders/export', {
        headers: { Authorization: `Bearer ${user.token}` },
        params: buildParams(false),
        responseType: 'blob',
      });
      const disposition = responseHeaders?.['content-disposition'] || '';
      const match = disposition.match(/filename="?([^";]+)"?/i);
      const filename = match?.[1] || `don-hang-${new Date().toISOString().slice(0, 10)}.csv`;
      const url = window.URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success('Đã xuất danh sách đơn hàng (CSV).');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xuất danh sách đơn hàng.');
    } finally {
      setExporting(false);
    }
  };

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const renderContent = () => {
    if (loading) {
      return (
        <div className="text-center my-5">
          <Spinner animation="border" />
        </div>
      );
    }
    if (error) return <Alert variant="danger">{error}</Alert>;
    if (orders.length === 0) {
      return (
        <div className="text-center my-5 text-muted">
          Không tìm thấy đơn hàng nào{hasActiveFilters ? ' khớp với bộ lọc.' : '.'}
        </div>
      );
    }

    return (
      <Card className="shadow-sm border-0">
        <Card.Body className="p-0">
          <Table striped hover responsive className="mb-0 align-middle">
            <thead className="bg-light">
              <tr>
                <th className="py-3 ps-4">Mã đơn hàng</th>
                <th>Khách hàng</th>
                <th>Ngày đặt</th>
                <th>Tổng tiền</th>
                <th>Thanh toán</th>
                <th>Trạng thái (Admin)</th>
                <th className="text-center">Hành động</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order._id}>
                  <td className="ps-4 font-monospace fw-bold text-primary">
                    #{order._id.substring(order._id.length - 6).toUpperCase()}
                  </td>
                  <td>
                    <div className="fw-bold">{order.user?.name || order.shippingAddress?.fullName || 'Khách vãng lai'}</div>
                    <div className="small text-muted">{order.user?.email}</div>
                  </td>
                  <td>{formatDate(order.createdAt)}</td>
                  <td className="fw-bold">{order.totalPrice.toLocaleString('vi-VN')}₫</td>
                  <td>
                    <Badge bg="light" text="dark" className="border me-1">
                      {order.paymentMethod}
                    </Badge>
                    <Badge
                      bg={
                        order.paymentStatus === 'Paid'
                          ? 'success'
                          : order.paymentStatus === 'Refunded'
                            ? 'info'
                            : order.paymentStatus === 'Failed'
                              ? 'danger'
                              : 'secondary'
                      }
                    >
                      {order.paymentStatus === 'Paid'
                        ? 'Đã TT'
                        : PAYMENT_STATUS_LABELS[order.paymentStatus] || order.paymentStatus}
                    </Badge>
                  </td>
                  <td style={{ width: '160px' }}>
                    <Form.Select
                      size="sm"
                      value={order.status}
                      onChange={(e) => handleStatusChange(order._id, e.target.value)}
                      aria-label={`Trạng thái đơn ${order._id.slice(-6)}`}
                      style={{
                        fontWeight: '500',
                        borderColor: order.status === 'Cancelled' ? '#dc3545' : '#ced4da',
                        color: order.status === 'Cancelled' ? '#dc3545' : '#212529',
                      }}
                      disabled={order.status === 'Cancelled' || order.status === 'Delivered'}
                    >
                      {Object.entries(STATUS_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Form.Select>
                  </td>
                  <td className="text-center">
                    <div className="d-flex justify-content-center gap-2">
                      <Button
                        variant="outline-dark"
                        size="sm"
                        title="Xem chi tiết"
                        aria-label="Xem chi tiết đơn hàng"
                        onClick={() => handleViewDetails(order._id)}
                      >
                        <Eye />
                      </Button>
                      {order.status !== 'Cancelled' && order.status !== 'Delivered' && (
                        <Button
                          variant="outline-danger"
                          size="sm"
                          title="Hủy đơn hàng"
                          aria-label="Hủy đơn hàng"
                          onClick={() => handleCancelClick(order._id)}
                        >
                          <XCircle />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card.Body>
      </Card>
    );
  };

  return (
    <div>
      <Row className="align-items-center mb-4">
        <Col>
          <h2 className="mb-1">Quản lý Đơn hàng</h2>
          <p className="text-muted mb-0">Theo dõi và xử lý các đơn hàng từ khách</p>
        </Col>
      </Row>

      <Row className="g-2 align-items-end mb-2">
        <Col lg={4}>
          <Form.Label className="small text-muted mb-1">Tìm kiếm</Form.Label>
          <InputGroup>
            <InputGroup.Text className="bg-white border-end-0">
              <Search className="text-muted" aria-hidden="true" />
            </InputGroup.Text>
            <FormControl
              placeholder="Mã đơn, tên khách, email, SĐT..."
              aria-label="Tìm kiếm đơn hàng"
              className="border-start-0 ps-0"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
            />
          </InputGroup>
        </Col>
        <Col sm={6} lg={2}>
          <Form.Label className="small text-muted mb-1">Trạng thái đơn</Form.Label>
          <Form.Select
            value={filters.status}
            aria-label="Lọc theo trạng thái đơn"
            onChange={(e) => updateFilter('status', e.target.value)}
          >
            <option value="">Tất cả</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Form.Select>
        </Col>
        <Col sm={6} lg={2}>
          <Form.Label className="small text-muted mb-1">Phương thức TT</Form.Label>
          <Form.Select
            value={filters.paymentMethod}
            aria-label="Lọc theo phương thức thanh toán"
            onChange={(e) => updateFilter('paymentMethod', e.target.value)}
          >
            <option value="">Tất cả</option>
            <option value="COD">COD</option>
            <option value="MOMO">MOMO</option>
          </Form.Select>
        </Col>
        <Col sm={6} lg={2}>
          <Form.Label className="small text-muted mb-1">TT thanh toán</Form.Label>
          <Form.Select
            value={filters.paymentStatus}
            aria-label="Lọc theo trạng thái thanh toán"
            onChange={(e) => updateFilter('paymentStatus', e.target.value)}
          >
            <option value="">Tất cả</option>
            {Object.entries(PAYMENT_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Form.Select>
        </Col>
        <Col sm={6} lg={2}>
          <Form.Label className="small text-muted mb-1">Từ ngày</Form.Label>
          <Form.Control
            type="date"
            value={filters.from}
            aria-label="Lọc từ ngày"
            onChange={(e) => updateFilter('from', e.target.value)}
          />
        </Col>
        <Col sm={6} lg={2}>
          <Form.Label className="small text-muted mb-1">Đến ngày</Form.Label>
          <Form.Control
            type="date"
            value={filters.to}
            aria-label="Lọc đến ngày"
            onChange={(e) => updateFilter('to', e.target.value)}
          />
        </Col>
      </Row>

      <Row className="g-2 align-items-center mb-4">
        <Col>
          <span className="text-muted small">
            Tìm thấy <strong>{pagination.total}</strong> đơn hàng
          </span>
        </Col>
        <Col xs="auto" className="d-flex gap-2">
          {hasActiveFilters && (
            <Button variant="outline-secondary" onClick={resetFilters}>
              Xóa bộ lọc
            </Button>
          )}
          <Button variant="dark" onClick={handleExport} disabled={exporting}>
            {exporting ? (
              <Spinner as="span" animation="border" size="sm" className="me-2" />
            ) : (
              <Download className="me-2" aria-hidden="true" />
            )}
            Xuất Excel
          </Button>
        </Col>
      </Row>

      {renderContent()}

      {!loading && !error && pagination.totalPages > 1 && (
        <div className="d-flex justify-content-center mt-3">
          <Pagination className="mb-0">
            <Pagination.Prev
              disabled={page <= 1}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            />
            <Pagination.Item active>{`Trang ${page} / ${pagination.totalPages}`}</Pagination.Item>
            <Pagination.Next
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((prev) => Math.min(pagination.totalPages, prev + 1))}
            />
          </Pagination>
        </div>
      )}

      <Modal show={showDetailModal} onHide={() => setShowDetailModal(false)} size="lg" centered scrollable>
        <Modal.Header closeButton>
          <Modal.Title>Chi tiết đơn hàng</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {loadingDetails ? (
            <div className="text-center py-5">
              <Spinner animation="border" />
            </div>
          ) : selectedOrder ? (
            <>
              <Row className="mb-4">
                <Col md={6}>
                  <h6 className="fw-bold">Thông tin người nhận</h6>
                  <p className="mb-1">Tên: {selectedOrder.shippingAddress.fullName}</p>
                  <p className="mb-1">SĐT: {selectedOrder.shippingAddress.phone}</p>
                  <p className={selectedOrder.note ? 'mb-1' : 'mb-0'}>
                    Đ/c: {selectedOrder.shippingAddress.address}, {selectedOrder.shippingAddress.city}
                  </p>
                  {selectedOrder.note && <p className="mb-0">Ghi chú: {selectedOrder.note}</p>}
                </Col>
                <Col md={6} className="text-md-end">
                  <h6 className="fw-bold">Thông tin đơn hàng</h6>
                  <p className="mb-1">
                    Mã: #{selectedOrder._id.substring(selectedOrder._id.length - 6).toUpperCase()}
                  </p>
                  <p className="mb-1">Ngày: {new Date(selectedOrder.createdAt).toLocaleString('vi-VN')}</p>
                  <p className="mb-0">
                    TT:{' '}
                    <span
                      className={
                        selectedOrder.paymentStatus === 'Paid'
                          ? 'text-success fw-bold'
                          : selectedOrder.paymentStatus === 'Failed'
                            ? 'text-danger fw-bold'
                            : 'text-warning fw-bold'
                      }
                    >
                      {PAYMENT_STATUS_LABELS[selectedOrder.paymentStatus] || selectedOrder.paymentStatus}
                    </span>
                  </p>
                </Col>
              </Row>

              <div className="table-responsive">
                <Table size="sm" bordered>
                  <thead className="table-light">
                    <tr>
                      <th>Sản phẩm</th>
                      <th className="text-center">SL</th>
                      <th className="text-end">Đơn giá</th>
                      <th className="text-end">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedOrder.orderItems.map((item, idx) => (
                      <tr key={idx}>
                        <td>
                          <div className="d-flex align-items-center">
                            <Image
                              src={item.imageUrl}
                              width={40}
                              height={40}
                              rounded
                              className="me-2 object-fit-cover"
                              alt={item.name}
                            />
                            <div>
                              <div>{item.name}</div>
                            </div>
                          </div>
                        </td>
                        <td className="text-center align-middle">{item.quantity}</td>
                        <td className="text-end align-middle">{item.price.toLocaleString('vi-VN')}₫</td>
                        <td className="text-end align-middle">
                          {(item.price * item.quantity).toLocaleString('vi-VN')}₫
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>

              <div className="text-end">
                <p className="mb-1">
                  Tạm tính:{' '}
                  {(
                    selectedOrder.itemsPrice ??
                    Math.max(
                      0,
                      selectedOrder.totalPrice -
                        (selectedOrder.shippingPrice ?? SHIPPING_FEE) +
                        (selectedOrder.discountAmount || 0)
                    )
                  ).toLocaleString('vi-VN')}
                  ₫
                </p>
                <p className="mb-1">
                  Phí vận chuyển: {(selectedOrder.shippingPrice ?? SHIPPING_FEE).toLocaleString('vi-VN')}₫
                </p>
                {selectedOrder.discountAmount > 0 && (
                  <p className="mb-1 text-success">
                    Giảm giá: -{selectedOrder.discountAmount.toLocaleString('vi-VN')}₫
                  </p>
                )}
                <h4 className="text-primary mt-2">
                  Tổng cộng: {selectedOrder.totalPrice.toLocaleString('vi-VN')}₫
                </h4>
              </div>
            </>
          ) : (
            <p>Không có dữ liệu.</p>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowDetailModal(false)}>
            Đóng
          </Button>
        </Modal.Footer>
      </Modal>

      <Modal show={showCancelModal} onHide={() => setShowCancelModal(false)} centered>
        <Modal.Header closeButton className="bg-warning border-0">
          <Modal.Title>Xác nhận Hủy đơn</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p>Bạn có chắc chắn muốn hủy đơn hàng này không?</p>
          <p className="text-muted small">Hành động này sẽ hoàn trả số lượng sản phẩm về kho.</p>
        </Modal.Body>
        <Modal.Footer className="border-0">
          <Button variant="secondary" onClick={() => setShowCancelModal(false)}>
            Không
          </Button>
          <Button variant="danger" onClick={confirmCancelOrder}>
            Đồng ý Hủy
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

export default OrderListPage;
