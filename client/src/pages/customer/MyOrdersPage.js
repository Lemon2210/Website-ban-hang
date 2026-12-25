import React, { useState, useEffect } from 'react';
import { Container, Table, Button, Badge, Spinner, Alert, Modal, Form, Image, InputGroup, FormControl, Row, Col, Card } from 'react-bootstrap';
import { useAuth } from '../../context/AuthContext';
import api from '../../api';
import { Link } from 'react-router-dom';
import { Eye, XCircle, StarFill, Star, CheckCircleFill, Search } from 'react-bootstrap-icons';
import { toast } from 'sonner';
import { SHIPPING_FEE } from '../../utils/pricing';

const ORDER_TIMELINE = [
  { key: 'Pending', label: 'Chờ xác nhận' },
  { key: 'Processing', label: 'Đang chuẩn bị hàng' },
  { key: 'Shipping', label: 'Đang giao hàng' },
  { key: 'Delivered', label: 'Đã giao hàng' },
];

export default function MyOrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  // --- STATE CHO CÁC MODAL ---
  const [showModal, setShowModal] = useState(false); // Modal Chi tiết
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [showCancelModal, setShowCancelModal] = useState(false); // Modal Hủy
  const [orderToCancel, setOrderToCancel] = useState(null);

  const [showReviewModal, setShowReviewModal] = useState(false); // Modal Đánh giá
  const [reviewItem, setReviewItem] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewImages, setReviewImages] = useState([]);

  const [showSuccessModal, setShowSuccessModal] = useState(false); // Modal Thành công

  const [showReturnModal, setShowReturnModal] = useState(false); // Modal Trả hàng
  const [orderToReturn, setOrderToReturn] = useState(null);
  const [returnReason, setReturnReason] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  // --- 1. TẢI DANH SÁCH ĐƠN HÀNG ---
  const fetchMyOrders = async () => {
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const { data } = await api.get('/orders/myorders', config);
      setOrders(data);
      setLoading(false);
    } catch (err) {
      console.error("Lỗi tải đơn hàng:", err);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMyOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // --- 2. LOGIC TÌM KIẾM REALTIME ---
  const filteredOrders = orders.filter(order => 
    order._id.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // --- 3. XỬ LÝ XEM CHI TIẾT (GỌI API LẤY REVIEW) ---
  const handleViewDetails = async (orderId) => {
      setShowModal(true);
      setLoadingDetails(true);
      try {
          const config = { headers: { Authorization: `Bearer ${user.token}` } };
          // Gọi API lấy chi tiết đơn hàng (bao gồm reviews)
          const { data } = await api.get(`/orders/${orderId}`, config);
          setSelectedOrder(data);
      } catch (err) {
          toast.error('Không thể tải chi tiết đơn hàng.');
          setShowModal(false);
      } finally {
          setLoadingDetails(false);
      }
  };

  // Helper: Tìm review của sản phẩm trong đơn hàng này
  const getReviewForProduct = (productId) => {
      if (!selectedOrder || !selectedOrder.reviews) return null;
      // productId là ID của Product Gốc
      return selectedOrder.reviews.find(r => String(r.product) === String(productId));
  };

  // --- 4. XỬ LÝ HỦY ĐƠN ---
  const handleCancelClick = (orderId) => {
    setOrderToCancel(orderId);
    setShowCancelModal(true);
  };

  const confirmCancelOrder = async () => {
    if (!orderToCancel) return;
    try {
        const config = { headers: { Authorization: `Bearer ${user.token}` } };
        await api.put(`/orders/${orderToCancel}/cancel`, {}, config);
        toast.success('Đã hủy đơn hàng thành công.');
        fetchMyOrders(); 
        setShowCancelModal(false); 
    } catch (err) {
        toast.error(err.response?.data?.message || 'Lỗi khi hủy đơn.');
        setShowCancelModal(false);
    }
  };

  // --- 4b. XỬ LÝ YÊU CẦU TRẢ HÀNG ---
  const openReturnModal = (orderId) => {
    setOrderToReturn(orderId);
    setReturnReason('');
    setShowModal(false);
    setShowReturnModal(true);
  };

  const submitReturnRequest = async () => {
    if (!orderToReturn) return;
    if (!returnReason.trim()) {
      toast.error('Vui lòng nhập lý do trả hàng.');
      return;
    }
    try {
      setSubmittingReturn(true);
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      await api.post(`/orders/${orderToReturn}/return`, { reason: returnReason.trim() }, config);
      toast.success('Đã gửi yêu cầu trả hàng.');
      setShowReturnModal(false);
      fetchMyOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể gửi yêu cầu trả hàng.');
    } finally {
      setSubmittingReturn(false);
    }
  };

  const RETURN_STATUS_LABELS = {
    Pending: 'Chờ xử lý',
    Approved: 'Đã chấp nhận',
    Rejected: 'Đã từ chối',
  };
  const getReturnAlertVariant = (status) => {
    if (status === 'Approved') return 'success';
    if (status === 'Rejected') return 'danger';
    return 'warning';
  };
  const getReturnBadgeBg = (status) => {
    if (status === 'Approved') return 'success';
    if (status === 'Rejected') return 'danger';
    return 'warning';
  };

  // --- 5. XỬ LÝ ĐÁNH GIÁ ---
  const openReviewModal = (item) => {
      setReviewItem(item);
      setRating(5);
      setComment('');
      setReviewImages([]);
      setShowReviewModal(true);
  };

  const submitReview = async (e) => {
      e.preventDefault();
      if (rating === 0) { toast.error("Vui lòng chọn số sao!"); return; }

      try {
          const config = { headers: { Authorization: `Bearer ${user.token}` } };
          // Xử lý ID an toàn
          const invId = (reviewItem.inventory && reviewItem.inventory._id) ? reviewItem.inventory._id : reviewItem.inventory;
          const formData = new FormData();
          formData.append('rating', rating);
          formData.append('comment', comment);
          formData.append('inventoryId', invId);
          formData.append('orderId', selectedOrder._id);
          reviewImages.forEach((file) => formData.append('images', file));

          await api.post('/reviews', formData, config);

          // Thành công -> Reload lại chi tiết đơn hàng để cập nhật giao diện ngay lập tức
          await handleViewDetails(selectedOrder._id);

          setShowReviewModal(false);
          setShowSuccessModal(true);
          
      } catch (err) {
          toast.error(err.response?.data?.message || 'Lỗi khi gửi đánh giá.');
      }
  };

  // --- UI HELPERS ---
  const getStatusBadge = (status) => {
    switch (status) {
        case 'Pending': return <Badge bg="warning" text="dark">Chờ xử lý</Badge>;
        case 'Processing': return <Badge bg="info" text="dark">Đang chuẩn bị</Badge>;
        case 'Shipping': return <Badge bg="primary">Đang giao</Badge>;
        case 'Delivered': return <Badge bg="success">Đã giao</Badge>;
        case 'Cancelled': return <Badge bg="danger">Đã hủy</Badge>;
        default: return <Badge bg="secondary">{status}</Badge>;
    }
  };

  const getOrderSummary = (order) => {
    const shipping = order.shippingPrice ?? SHIPPING_FEE;
    const items = order.itemsPrice ?? Math.max(0, order.totalPrice - shipping + (order.discountAmount || 0));
    return { items, shipping };
  };
  const selectedOrderSummary = selectedOrder ? getOrderSummary(selectedOrder) : null;

  if (loading) return <div className="text-center my-5"><Spinner animation="border" /></div>;

  return (
    <Container className="py-5">
      <h2 className="mb-4">Đơn hàng của tôi</h2>

      {/* Thanh tìm kiếm */}
      <Card className="mb-4 shadow-sm border-0">
        <InputGroup>
            <InputGroup.Text className="bg-white border-end-0"><Search /></InputGroup.Text>
            <FormControl 
                placeholder="Tìm theo mã đơn hàng..." 
                className="border-start-0 ps-0"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
            />
        </InputGroup>
      </Card>
      
      {filteredOrders.length === 0 ? (
        <Alert variant="info">Không tìm thấy đơn hàng nào. <Link to="/">Mua sắm ngay</Link></Alert>
      ) : (
        <Table striped hover responsive className="align-middle shadow-sm">
          <thead className="table-dark">
            <tr>
              <th>Mã Đơn</th>
              <th>Ngày đặt</th>
              <th>Tổng tiền</th>
              <th>Trạng thái</th>
              <th className="text-center">Hành động</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.map((order) => (
              <tr key={order._id}>
                <td className="fw-bold text-primary">#{order._id.substring(order._id.length - 6).toUpperCase()}</td>
                <td>{new Date(order.createdAt).toLocaleDateString('vi-VN')}</td>
                <td className="fw-bold">{order.totalPrice.toLocaleString('vi-VN')}₫</td>
                <td>
                  {getStatusBadge(order.status)}
                  {order.paymentStatus === 'Refunded' && (
                    <Badge bg="info" text="dark" className="ms-1">Đã hoàn tiền</Badge>
                  )}
                  {order.returnRequest && (
                    <div className="mt-1">
                      <Badge
                        bg={getReturnBadgeBg(order.returnRequest.status)}
                        text={order.returnRequest.status === 'Pending' ? 'dark' : undefined}
                      >
                        Trả hàng: {RETURN_STATUS_LABELS[order.returnRequest.status] || order.returnRequest.status}
                      </Badge>
                    </div>
                  )}
                </td>
                <td className="text-center">
                    <Button 
                        variant="outline-info" 
                        size="sm" 
                        className="me-2"
                        onClick={() => handleViewDetails(order._id)}
                        title="Xem chi tiết"
                    >
                        <Eye />
                    </Button>

                    {order.status === 'Pending' && (
                        <Button variant="outline-danger" size="sm" onClick={() => handleCancelClick(order._id)}><XCircle /></Button>
                    )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      {/* --- MODAL CHI TIẾT ĐƠN HÀNG --- */}
      <Modal show={showModal} onHide={() => setShowModal(false)} size="lg" centered scrollable>
        <Modal.Header closeButton>
            <Modal.Title>Chi tiết đơn hàng</Modal.Title>
        </Modal.Header>
        <Modal.Body>
            {loadingDetails ? (
                <div className="text-center py-5"><Spinner animation="border" /></div>
            ) : selectedOrder ? (
                <>
                    <div className="mb-4 p-3 bg-light rounded border">
                        <Row>
                             <Col md={6}>
                                <p className="mb-1"><strong>Mã đơn:</strong> #{selectedOrder._id.substring(selectedOrder._id.length - 6).toUpperCase()}</p>
                                <p className="mb-1"><strong>Ngày đặt:</strong> {new Date(selectedOrder.createdAt).toLocaleString('vi-VN')}</p>
                                <p className="mb-0"><strong>Trạng thái:</strong> {getStatusBadge(selectedOrder.status)}</p>
                             </Col>
                             <Col md={6}>
                                <p className="mb-1"><strong>Người nhận:</strong> {selectedOrder.shippingAddress.fullName}</p>
                                <p className="mb-1"><strong>SĐT:</strong> {selectedOrder.shippingAddress.phone}</p>
                                <p className={selectedOrder.note ? 'mb-1' : 'mb-0'}><strong>Địa chỉ:</strong> {selectedOrder.shippingAddress.address}</p>
                                {selectedOrder.note && (
                                    <p className="mb-0"><strong>Ghi chú:</strong> {selectedOrder.note}</p>
                                )}
                             </Col>
                        </Row>
                    </div>

                    <div className="mb-4">
                        <h6 className="mb-3">Trạng thái đơn hàng</h6>
                        {selectedOrder.status === 'Cancelled' ? (
                            <Alert variant="danger" className="mb-0">
                                <strong>Đơn hàng đã bị hủy.</strong>{' '}
                                {new Date(
                                    (selectedOrder.statusHistory || []).find((item) => item.status === 'Cancelled')?.changedAt
                                    || selectedOrder.updatedAt
                                ).toLocaleString('vi-VN')}
                            </Alert>
                        ) : (
                            <ul className="order-timeline">
                                {ORDER_TIMELINE.map((step, index) => {
                                    const currentIndex = ORDER_TIMELINE.findIndex((item) => item.key === selectedOrder.status);
                                    const done = currentIndex >= index;
                                    const history = (selectedOrder.statusHistory || []).find((item) => item.status === step.key);
                                    const changedAt = history?.changedAt
                                        || (step.key === 'Pending' ? selectedOrder.createdAt : null)
                                        || (step.key === selectedOrder.status ? selectedOrder.updatedAt : null);
                                    return (
                                        <li key={step.key} className={`${done ? 'done' : ''} ${currentIndex === index ? 'current' : ''}`}>
                                            <span className="order-timeline-dot" aria-hidden="true">{done ? '✓' : index + 1}</span>
                                            <div className="fw-semibold small">{step.label}</div>
                                            <div className="small text-muted">
                                                {done
                                                    ? (changedAt ? new Date(changedAt).toLocaleString('vi-VN') : 'Đã cập nhật')
                                                    : 'Đang chờ'}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>

                    {selectedOrder.status === 'Delivered' && (
                        <div className="mb-4">
                            <h6 className="mb-3">Trả hàng / hoàn tiền</h6>
                            {selectedOrder.returnRequest ? (
                                <Alert variant={getReturnAlertVariant(selectedOrder.returnRequest.status)} className="mb-0">
                                    <div>
                                        <strong>Trạng thái yêu cầu:</strong>{' '}
                                        {RETURN_STATUS_LABELS[selectedOrder.returnRequest.status] || selectedOrder.returnRequest.status}
                                    </div>
                                    <div className="small">Lý do: {selectedOrder.returnRequest.reason}</div>
                                    {selectedOrder.returnRequest.adminNote && (
                                        <div className="small">Phản hồi từ cửa hàng: {selectedOrder.returnRequest.adminNote}</div>
                                    )}
                                    {selectedOrder.returnRequest.status === 'Approved' && (
                                        <div className="small">
                                            Số tiền hoàn: {Number(selectedOrder.returnRequest.refundAmount || 0).toLocaleString('vi-VN')}₫
                                        </div>
                                    )}
                                </Alert>
                            ) : selectedOrder.paymentStatus !== 'Refunded' ? (
                                <Button variant="outline-danger" size="sm" onClick={() => openReturnModal(selectedOrder._id)}>
                                    Yêu cầu trả hàng / hoàn tiền
                                </Button>
                            ) : null}
                        </div>
                    )}

                    <h6 className="mb-3">Sản phẩm</h6>
                    <div>
                        {selectedOrder.orderItems.map((item, index) => {
                            // Tìm review của sản phẩm này (nếu có)
                            const productId = item.inventory?.product?._id || item.inventory?.product;
                            const userReview = productId ? getReviewForProduct(productId) : null;

                            return (
                                <div key={index} className="mb-3 border-bottom pb-3">
                                    <div className="d-flex align-items-center mb-2">
                                        <Image src={item.imageUrl} rounded style={{width: '60px', height: '60px', objectFit: 'cover', marginRight: '15px'}} />
                                        <div className="flex-grow-1">
                                            <div className="fw-bold">{item.name}</div>
                                            <div className="text-muted small">x{item.quantity}</div>
                                        </div>
                                        <div className="text-end">
                                            <div className="fw-bold mb-1">{(item.price * item.quantity).toLocaleString('vi-VN')}₫</div>
                                        </div>
                                    </div>

                                    {/* LOGIC HIỂN THỊ ĐÁNH GIÁ */}
                                    {selectedOrder.status === 'Delivered' && (
                                        <div className="ms-5 ps-4">
                                            {userReview ? (
                                                // ĐÃ ĐÁNH GIÁ
                                                <div className="bg-light p-2 rounded border border-warning bg-opacity-10">
                                                    <div className="d-flex align-items-center mb-1 text-warning">
                                                        <span className="me-2 fw-bold text-dark" style={{fontSize:'0.85rem'}}>Đánh giá của bạn:</span>
                                                        {[...Array(5)].map((_, i) => (
                                                            i < userReview.rating ? <StarFill key={i} size={12}/> : <Star key={i} size={12}/>
                                                        ))}
                                                    </div>
                                                    {userReview.comment ? (
                                                        <p className="mb-0 small text-muted fst-italic">"{userReview.comment}"</p>
                                                    ) : (
                                                        <p className="mb-0 small text-muted fst-italic">(Không có lời bình)</p>
                                                    )}
                                                    {Array.isArray(userReview.images) && userReview.images.length > 0 && (
                                                        <div className="d-flex flex-wrap gap-2 mt-2">
                                                            {userReview.images.map((image, i) => (
                                                                <Image
                                                                    key={image}
                                                                    src={image}
                                                                    alt={`Ảnh đánh giá ${i + 1}`}
                                                                    thumbnail
                                                                    style={{ width: '60px', height: '60px', objectFit: 'cover' }}
                                                                />
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            ) : (
                                                // CHƯA ĐÁNH GIÁ -> NÚT ĐÁNH GIÁ
                                                <div className="text-end">
                                                    <Button 
                                                        variant="warning" 
                                                        size="sm" 
                                                        style={{fontSize: '0.8rem'}}
                                                        onClick={() => openReviewModal(item)}
                                                    >
                                                        <StarFill className="me-1 mb-1" size={12}/>Đánh giá ngay
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                    
                    <div className="text-end mt-3">
                         <p className="mb-1">Tạm tính: {selectedOrderSummary.items.toLocaleString('vi-VN')}₫</p>
                         {selectedOrder.discountAmount > 0 && <p className="mb-1 text-success">Giảm giá: -{selectedOrder.discountAmount.toLocaleString('vi-VN')}₫</p>}
                         <p className="mb-1">Phí ship: {selectedOrderSummary.shipping.toLocaleString('vi-VN')}₫</p>
                        <h4 className="text-primary mt-2">Tổng cộng: {selectedOrder.totalPrice.toLocaleString('vi-VN')}₫</h4>
                    </div>
                </>
            ) : <p className="text-center py-4">Không có dữ liệu.</p>}
        </Modal.Body>
        <Modal.Footer>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Đóng</Button>
            {selectedOrder?.status === 'Pending' && (
                <Button variant="danger" onClick={() => { setShowModal(false); handleCancelClick(selectedOrder._id); }}>
                    Hủy Đơn Hàng
                </Button>
            )}
        </Modal.Footer>
      </Modal>

      {/* --- MODAL NHẬP ĐÁNH GIÁ --- */}
      <Modal show={showReviewModal} onHide={() => setShowReviewModal(false)} centered backdrop="static" style={{zIndex: 1060}}>
        <Modal.Header closeButton><Modal.Title>Đánh giá sản phẩm</Modal.Title></Modal.Header>
        <Modal.Body>
            <div className="text-center mb-4">
                <p className="fw-bold mb-2">{reviewItem?.name}</p>
                <div className="fs-1 text-warning">
                    {[1, 2, 3, 4, 5].map((star) => (
                        <button
                            key={star}
                            type="button"
                            className="btn btn-link text-warning p-0 mx-1"
                            onClick={() => setRating(star)}
                            aria-label={`${star} sao`}
                            aria-pressed={rating === star}
                        >
                            {star <= rating ? <StarFill /> : <Star />}
                        </button>
                    ))}
                </div>
                <p className="text-muted small mt-2">{rating === 5 ? "Tuyệt vời!" : rating >= 4 ? "Hài lòng" : "Bình thường"}</p>
            </div>
            <Form onSubmit={submitReview}>
                <Form.Group className="mb-3">
                    <Form.Label>Nhận xét (Tùy chọn)</Form.Label>
                    <Form.Control as="textarea" rows={3} maxLength={1000} placeholder="Chia sẻ trải nghiệm..." value={comment} onChange={(e) => setComment(e.target.value)} />
                </Form.Group>
                <Form.Group className="mb-3">
                    <Form.Label>Ảnh thực tế (tối đa 5 ảnh)</Form.Label>
                    <Form.Control
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => setReviewImages(Array.from(e.target.files || []).slice(0, 5))}
                    />
                    {reviewImages.length > 0 && (
                        <div className="small text-muted mt-1">Đã chọn {reviewImages.length} ảnh.</div>
                    )}
                </Form.Group>
                <div className="d-flex justify-content-end gap-2">
                    <Button variant="secondary" onClick={() => setShowReviewModal(false)}>Hủy</Button>
                    <Button variant="primary" type="submit">Gửi Đánh Giá</Button>
                </div>
            </Form>
        </Modal.Body>
      </Modal>

      {/* --- MODAL THÀNH CÔNG --- */}
      <Modal show={showSuccessModal} onHide={() => setShowSuccessModal(false)} centered style={{zIndex: 1070}}>
        <Modal.Body className="text-center py-5">
            <div className="text-success mb-3"><CheckCircleFill size={60} /></div>
            <h4 className="mb-3">Đánh giá thành công!</h4>
            <p className="text-muted">Cảm ơn bạn đã dành thời gian.</p>
            <Button variant="success" onClick={() => setShowSuccessModal(false)}>Đóng</Button>
        </Modal.Body>
      </Modal>

      {/* Modal Yêu cầu trả hàng */}
      <Modal
        show={showReturnModal}
        onHide={() => { if (!submittingReturn) setShowReturnModal(false); }}
        centered
        backdrop="static"
      >
        <Modal.Header closeButton>
            <Modal.Title>Yêu cầu trả hàng / hoàn tiền</Modal.Title>
        </Modal.Header>
        <Modal.Body>
            <p className="small text-muted">
                Chỉ áp dụng cho đơn đã giao. Cửa hàng sẽ xem xét yêu cầu và phản hồi cho bạn.
            </p>
            <Form.Group>
                <Form.Label>Lý do trả hàng</Form.Label>
                <Form.Control
                    as="textarea"
                    rows={3}
                    maxLength={500}
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    placeholder="Ví dụ: Sản phẩm bị lỗi, không đúng size..."
                />
            </Form.Group>
        </Modal.Body>
        <Modal.Footer className="border-0">
            <Button variant="secondary" onClick={() => setShowReturnModal(false)} disabled={submittingReturn}>
                Hủy
            </Button>
            <Button variant="danger" onClick={submitReturnRequest} disabled={submittingReturn}>
                {submittingReturn && <Spinner as="span" animation="border" size="sm" className="me-2" />}
                Gửi yêu cầu
            </Button>
        </Modal.Footer>
      </Modal>

      {/* Modal Hủy */}
      <Modal show={showCancelModal} onHide={() => setShowCancelModal(false)} centered>
        <Modal.Header closeButton className="bg-warning border-0"><Modal.Title>Xác nhận Hủy đơn</Modal.Title></Modal.Header>
        <Modal.Body><p>Bạn có chắc chắn muốn hủy đơn hàng này không?</p></Modal.Body>
        <Modal.Footer className="border-0">
            <Button variant="secondary" onClick={() => setShowCancelModal(false)}>Không</Button>
            <Button variant="danger" onClick={confirmCancelOrder}>Đồng ý Hủy</Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
}