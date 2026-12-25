import React, { useCallback, useEffect, useState } from 'react';
import { Table, Button, Badge, Spinner, Alert, Card, Form, Row, Col, Modal, Pagination } from 'react-bootstrap';
import { CheckCircleFill, XCircle } from 'react-bootstrap-icons';
import { toast } from 'sonner';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';

const STATUS_LABELS = {
  Pending: 'Chờ xử lý',
  Approved: 'Đã chấp nhận',
  Rejected: 'Đã từ chối',
};

const STATUS_BG = {
  Pending: 'warning',
  Approved: 'success',
  Rejected: 'danger',
};

export default function ReturnRequestsPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState(null);
  const [adminNote, setAdminNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchRequests = useCallback(async () => {
    if (!user?.token) return;
    try {
      setLoading(true);
      setError(null);
      const { data } = await api.get('/admin/returns', {
        headers: { Authorization: `Bearer ${user.token}` },
        params: {
          page,
          limit: 10,
          ...(statusFilter ? { status: statusFilter } : {}),
        },
      });
      setRequests(Array.isArray(data) ? data : (data.requests || []));
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      setError('Không thể tải danh sách yêu cầu trả hàng.');
    } finally {
      setLoading(false);
    }
  }, [user, statusFilter, page]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const openDecision = (request, status) => {
    setSelected(request);
    setDecision(status);
    setAdminNote(request.adminNote || '');
  };

  const closeDecision = () => {
    if (submitting) return;
    setSelected(null);
    setDecision(null);
    setAdminNote('');
  };

  const submitDecision = async () => {
    if (!selected || !decision || submitting) return;
    try {
      setSubmitting(true);
      await api.put(
        `/admin/returns/${selected._id}`,
        { status: decision, adminNote },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      toast.success(decision === 'Approved' ? 'Đã chấp nhận yêu cầu trả hàng.' : 'Đã từ chối yêu cầu trả hàng.');
      setSelected(null);
      setDecision(null);
      setAdminNote('');
      fetchRequests();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi khi xử lý yêu cầu.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderContent = () => {
    if (loading) {
      return (
        <div className="text-center my-5">
          <Spinner animation="border" />
        </div>
      );
    }
    if (error) return <Alert variant="danger">{error}</Alert>;
    if (requests.length === 0) {
      return <div className="text-center my-5 text-muted">Không có yêu cầu trả hàng nào.</div>;
    }

    return (
      <Card className="shadow-sm border-0">
        <Card.Body className="p-0">
          <Table striped hover responsive className="mb-0 align-middle">
            <thead className="bg-light">
              <tr>
                <th className="ps-4">Đơn hàng</th>
                <th>Khách hàng</th>
                <th>Lý do</th>
                <th>Hoàn tiền</th>
                <th>Trạng thái</th>
                <th className="text-center">Hành động</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((item) => {
                const order = item.order;
                return (
                  <tr key={item._id}>
                    <td className="ps-4">
                      <div className="font-monospace fw-bold text-primary">
                        #{order?._id ? order._id.slice(-6).toUpperCase() : 'N/A'}
                      </div>
                      <div className="small text-muted">
                        {order?.createdAt ? new Date(order.createdAt).toLocaleDateString('vi-VN') : ''}
                      </div>
                    </td>
                    <td>
                      <div className="fw-semibold">{item.user?.name || order?.shippingAddress?.fullName || 'N/A'}</div>
                      <div className="small text-muted">{item.user?.email || ''}</div>
                    </td>
                    <td style={{ maxWidth: 260 }}>
                      <div className="small">{item.reason}</div>
                      {item.adminNote && (
                        <div className="small text-muted fst-italic">Ghi chú: {item.adminNote}</div>
                      )}
                    </td>
                    <td className="fw-semibold">
                      {Number(item.refundAmount || 0).toLocaleString('vi-VN')}₫
                      <div className="small text-muted">
                        {order?.paymentMethod || ''}
                        {order?.paymentStatus === 'Refunded' && (
                          <Badge bg="info" text="dark" className="ms-1">Đã hoàn tiền</Badge>
                        )}
                      </div>
                    </td>
                    <td>
                      <Badge bg={STATUS_BG[item.status] || 'secondary'} text={item.status === 'Pending' ? 'dark' : undefined}>
                        {STATUS_LABELS[item.status] || item.status}
                      </Badge>
                    </td>
                    <td className="text-center">
                      {item.status === 'Pending' ? (
                        <div className="d-flex justify-content-center gap-2">
                          <Button
                            variant="outline-success"
                            size="sm"
                            title="Chấp nhận"
                            aria-label="Chấp nhận yêu cầu trả hàng"
                            onClick={() => openDecision(item, 'Approved')}
                          >
                            <CheckCircleFill />
                          </Button>
                          <Button
                            variant="outline-danger"
                            size="sm"
                            title="Từ chối"
                            aria-label="Từ chối yêu cầu trả hàng"
                            onClick={() => openDecision(item, 'Rejected')}
                          >
                            <XCircle />
                          </Button>
                        </div>
                      ) : (
                        <span className="text-muted small">Đã xử lý</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card.Body>
      </Card>
    );
  };

  return (
    <div>
      <Row className="align-items-center mb-4 gy-2">
        <Col>
          <h2 className="mb-1">Yêu cầu trả hàng / hoàn tiền</h2>
          <p className="text-muted mb-0">Duyệt hoặc từ chối yêu cầu trả hàng từ đơn đã giao.</p>
        </Col>
        <Col sm="auto">
          <Form.Select
            value={statusFilter}
            aria-label="Lọc theo trạng thái yêu cầu"
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            style={{ minWidth: 180 }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="Pending">Chờ xử lý</option>
            <option value="Approved">Đã chấp nhận</option>
            <option value="Rejected">Đã từ chối</option>
          </Form.Select>
        </Col>
      </Row>

      {renderContent()}

      {!loading && !error && totalPages > 1 && (
        <Pagination className="justify-content-center mt-4">
          {Array.from({ length: totalPages }, (_, index) => index + 1).map((p) => (
            <Pagination.Item key={p} active={p === page} onClick={() => setPage(p)}>
              {p}
            </Pagination.Item>
          ))}
        </Pagination>
      )}

      <Modal show={Boolean(selected)} onHide={closeDecision} centered>
        <Modal.Header closeButton className={decision === 'Approved' ? 'bg-success text-white' : 'bg-danger text-white'}>
          <Modal.Title>
            {decision === 'Approved' ? 'Chấp nhận trả hàng' : 'Từ chối yêu cầu trả hàng'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {decision === 'Approved' && (
            <Alert variant="info" className="small">
              Duyệt yêu cầu sẽ hoàn số lượng sản phẩm về kho và chuyển trạng thái thanh toán (nếu đã thanh toán) sang
              hoàn tiền.
            </Alert>
          )}
          <Form.Group>
            <Form.Label>Ghi chú cho khách (tùy chọn)</Form.Label>
            <Form.Control
              as="textarea"
              rows={3}
              maxLength={500}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Nhập ghi chú xử lý..."
            />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={closeDecision} disabled={submitting}>
            Hủy
          </Button>
          <Button
            variant={decision === 'Approved' ? 'success' : 'danger'}
            onClick={submitDecision}
            disabled={submitting}
          >
            {submitting && <Spinner as="span" animation="border" size="sm" className="me-2" />}
            Xác nhận
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
