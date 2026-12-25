import React, { useCallback, useEffect, useState } from 'react';
import { Table, Button, Spinner, Alert, Row, Col, InputGroup, FormControl, Card, Badge, Pagination, Image } from 'react-bootstrap';
import { Search, Trash, StarFill, Star, Eye, EyeSlash } from 'react-bootstrap-icons';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { toast } from 'sonner';
import { useConfirm } from '../../components/ConfirmDialog';

function ReviewListPage() {
  const confirm = useConfirm();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const { user } = useAuth();

  // 1. Tải danh sách đánh giá (phân trang + tìm kiếm phía server)
  const fetchReviews = useCallback(async () => {
    if (!user || !user.token) return;
    try {
      setLoading(true);
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const { data } = await api.get('/admin/reviews', {
        ...config,
        params: {
          page,
          limit: 10,
          ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
        },
      });
      setReviews(Array.isArray(data) ? data : (data.reviews || []));
      setTotalPages(data.totalPages || 1);
      setLoading(false);
    } catch (err) {
      setError('Không thể tải danh sách đánh giá.');
      setLoading(false);
    }
  }, [user, page, searchTerm]);

  useEffect(() => {
    const timer = setTimeout(fetchReviews, 300);
    return () => clearTimeout(timer);
  }, [fetchReviews]);

  // 3. Xóa đánh giá
  const handleDelete = async (id) => {
    if (!(await confirm('Bạn có chắc muốn xóa đánh giá này?'))) return;
    try {
        const config = { headers: { Authorization: `Bearer ${user.token}` } };
        await api.delete(`/admin/reviews/${id}`, config);
        toast.success('Đã xóa đánh giá.');
        fetchReviews(); // Reload
    } catch (err) {
        toast.error('Lỗi khi xóa đánh giá.');
    }
  };

  // Ẩn / hiện đánh giá
  const handleToggleVisibility = async (review) => {
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const { data } = await api.put(`/admin/reviews/${review._id}/visibility`, {}, config);
      toast.success(data.message || 'Đã cập nhật trạng thái đánh giá.');
      fetchReviews();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi khi cập nhật đánh giá.');
    }
  };

  // Render Sao
  const renderStars = (rating) => {
    return [...Array(5)].map((_, i) => (
        i < rating 
        ? <StarFill key={i} className="text-warning me-1" size={12} /> 
        : <Star key={i} className="text-warning me-1" size={12} />
    ));
  };

  if (loading) return <div className="text-center my-5"><Spinner animation="border" /></div>;
  if (error) return <Alert variant="danger">{error}</Alert>;

  return (
    <div>
      <Row className="align-items-center mb-4">
        <Col>
          <h2 className="mb-1">Quản lý Đánh giá</h2>
          <p className="text-muted">Xem và quản lý phản hồi của khách hàng</p>
        </Col>
      </Row>

      {/* Thanh Tìm kiếm */}
      <Card className="p-3 mb-4 shadow-sm border-0">
        <InputGroup>
            <InputGroup.Text className="bg-white border-end-0"><Search /></InputGroup.Text>
            <FormControl 
                placeholder="Tìm theo tên khách hàng hoặc tên sản phẩm..." 
                className="border-start-0 ps-0"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
            />
        </InputGroup>
      </Card>

      {/* Bảng Danh sách */}
      <Card className="shadow-sm border-0">
        <Card.Body className="p-0">
            <Table striped hover responsive className="mb-0 align-middle">
                <thead className="bg-light">
                    <tr>
                        <th className="ps-4" style={{width: '15%'}}>Khách hàng</th>
                        <th style={{width: '25%'}}>Sản phẩm</th>
                        <th style={{width: '15%'}}>Đánh giá</th>
                        <th style={{width: '30%'}}>Bình luận</th>
                        <th style={{width: '10%'}}>Ngày</th>
                        <th className="text-center" style={{width: '10%'}}>Hành động</th>
                    </tr>
                </thead>
                <tbody>
                    {reviews.map(review => (
                        <tr key={review._id} className={review.isHidden ? 'opacity-50' : ''}>
                            <td className="ps-4">
                                <div className="fw-bold">{review.user?.name || 'N/A'}</div>
                                <div className="small text-muted">{review.user?.email}</div>
                                {review.isHidden && <Badge bg="secondary" className="mt-1 fw-normal">Đang ẩn</Badge>}
                            </td>
                            <td>{review.product?.name || 'Sản phẩm đã xóa'}</td>
                            <td>
                                <div className="d-flex">{renderStars(review.rating)}</div>
                                {review.verifiedPurchase && (
                                    <Badge bg="success" className="mt-1 fw-normal">Đã mua hàng</Badge>
                                )}
                            </td>
                            <td>
                                <span className="text-muted small fst-italic">"{review.comment}"</span>
                                {Array.isArray(review.images) && review.images.length > 0 && (
                                    <div className="d-flex flex-wrap gap-1 mt-2">
                                        {review.images.map((image, index) => (
                                            <a key={image} href={image} target="_blank" rel="noreferrer">
                                                <Image
                                                    src={image}
                                                    alt={`Ảnh đánh giá ${index + 1}`}
                                                    thumbnail
                                                    style={{ width: '48px', height: '48px', objectFit: 'cover' }}
                                                />
                                            </a>
                                        ))}
                                    </div>
                                )}
                            </td>
                            <td>{new Date(review.createdAt).toLocaleDateString('vi-VN')}</td>
                            <td className="text-center text-nowrap">
                                <Button
                                    variant={review.isHidden ? 'outline-success' : 'outline-secondary'}
                                    size="sm"
                                    className="me-1"
                                    onClick={() => handleToggleVisibility(review)}
                                    title={review.isHidden ? 'Hiện lại đánh giá' : 'Ẩn đánh giá'}
                                    aria-label={review.isHidden ? 'Hiện lại đánh giá' : 'Ẩn đánh giá'}
                                >
                                    {review.isHidden ? <Eye /> : <EyeSlash />}
                                </Button>
                                <Button 
                                    variant="outline-danger" 
                                    size="sm" 
                                    onClick={() => handleDelete(review._id)}
                                    title="Xóa đánh giá"
                                    aria-label="Xóa đánh giá"
                                >
                                    <Trash />
                                </Button>
                            </td>
                        </tr>
                    ))}
                    {reviews.length === 0 && (
                        <tr><td colSpan="6" className="text-center py-4 text-muted">Không tìm thấy đánh giá nào.</td></tr>
                    )}
                </tbody>
            </Table>
        </Card.Body>
      </Card>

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

export default ReviewListPage;
