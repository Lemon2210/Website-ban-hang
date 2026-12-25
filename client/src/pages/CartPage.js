import React, { useState, useEffect } from 'react';
import { Container, Row, Col, Card, Button, Image, Spinner, Alert } from 'react-bootstrap';
import { Trash } from 'react-bootstrap-icons';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useConfirm } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import { getDiscountedPrice, getTotalStock, getShippingFee } from '../utils/pricing';
import { useCampaign } from '../context/CampaignContext';

const normalizeCart = (data) =>
  (Array.isArray(data) ? data : []).filter((item) => item?.inventory?.product);

export function CartPage() {
  const confirm = useConfirm();
  const { user } = useAuth();
  const { settings } = useCampaign();
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const getConfig = () => ({
    headers: { Authorization: `Bearer ${user.token}` },
  });

  const calculateSubtotal = () =>
    cartItems.reduce((acc, item) => {
      const unitPrice = getDiscountedPrice(
        item.inventory.price,
        item.inventory.product?.discount
      );
      return acc + unitPrice * item.quantity;
    }, 0);

  const hasStockIssue = cartItems.some(
    (item) => item.quantity > getTotalStock(item.inventory)
  );

  const fetchCart = async () => {
    try {
      setLoading(true);
      setError(null);
      const { data } = await api.get('/cart', getConfig());
      setCartItems(normalizeCart(data));
    } catch (err) {
      setError('Không thể tải giỏ hàng của bạn.');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveFromCart = async (inventoryId) => {
    if (!(await confirm('Bạn có chắc muốn xóa sản phẩm này?'))) {
      return;
    }

    setBusyId(inventoryId);
    try {
      const { data } = await api.delete(`/cart/${inventoryId}`, getConfig());
      setCartItems(normalizeCart(data));
      window.dispatchEvent(new Event('cart-updated'));
      toast.success('Đã xóa sản phẩm khỏi giỏ hàng.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi khi xóa sản phẩm.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateQuantity = async (item, nextQuantity) => {
    const inventoryId = item.inventory._id;
    if (nextQuantity < 1) return;

    setBusyId(inventoryId);
    try {
      const { data } = await api.post(
        '/cart/add',
        { inventoryId, quantity: nextQuantity },
        getConfig()
      );
      setCartItems(normalizeCart(data));
      window.dispatchEvent(new Event('cart-updated'));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể cập nhật số lượng.');
    } finally {
      setBusyId(null);
    }
  };

  useEffect(() => {
    if (user) {
      fetchCart();
    } else {
      setLoading(false);
      setError('Vui lòng đăng nhập để xem giỏ hàng.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (loading) {
    return <div className="text-center my-5"><Spinner animation="border" /></div>;
  }

  if (error) {
    return (
      <Container className="my-5">
        <Alert variant="danger" className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <span>{error}</span>
          {user ? (
            <Button variant="outline-danger" size="sm" onClick={fetchCart}>Thử lại</Button>
          ) : (
            <Button as={Link} to="/login" variant="outline-danger" size="sm">Đăng nhập</Button>
          )}
        </Alert>
      </Container>
    );
  }

  return (
    <Container className="my-5">
      <h1 className="mb-4">Giỏ hàng của bạn</h1>
      <Row className="g-4">
        <Col md={8}>
          {cartItems.length === 0 ? (
            <Card className="border-0 bg-light text-center py-5">
              <Card.Body>
                <p className="text-muted mb-3">Giỏ hàng của bạn đang trống.</p>
                <Button as={Link} to="/" variant="dark">Tiếp tục mua sắm</Button>
              </Card.Body>
            </Card>
          ) : (
            <Card className="shadow-sm border-0">
              <Card.Body>
                {cartItems.map((item) => {
                  const product = item.inventory.product;
                  const originalPrice = Number(item.inventory.price) || 0;
                  const discount = Number(product.discount) || 0;
                  const unitPrice = getDiscountedPrice(originalPrice, discount);
                  const stock = getTotalStock(item.inventory);
                  const lineTotal = unitPrice * item.quantity;
                  const isBusy = busyId === item.inventory._id;

                  return (
                    <Row key={item.inventory._id} className="mb-4 pb-3 border-bottom align-items-center g-3">
                      <Col xs={4} sm={3} md={2}>
                        <Link to={`/product/${product._id}`}>
                          <Image
                            src={item.inventory.imageUrl || product.imageUrl || product.image}
                            alt={product.name}
                            fluid
                            rounded
                            style={{ width: '100%', aspectRatio: '3 / 4', objectFit: 'cover' }}
                          />
                        </Link>
                      </Col>
                      <Col xs={8} sm={9} md={10}>
                        <div className="d-flex justify-content-between align-items-start gap-2">
                          <div>
                            <h5 className="mb-1">
                              <Link to={`/product/${product._id}`} className="text-dark text-decoration-none">
                                {product.name}
                              </Link>
                            </h5>
                            <p className="text-muted small mb-1">
                              {item.inventory.attributes.color} / {item.inventory.attributes.size}
                            </p>
                          </div>
                          <Button
                            variant="outline-danger"
                            size="sm"
                            onClick={() => handleRemoveFromCart(item.inventory._id)}
                            disabled={isBusy}
                            aria-label={`Xóa ${product.name} khỏi giỏ hàng`}
                          >
                            <Trash /> <span className="d-none d-sm-inline">Xóa</span>
                          </Button>
                        </div>

                        <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                          <span className="fw-bold text-danger">{unitPrice.toLocaleString('vi-VN')}₫</span>
                          {discount > 0 && (
                            <>
                              <span className="text-muted text-decoration-line-through small">
                                {originalPrice.toLocaleString('vi-VN')}₫
                              </span>
                              <span className="badge bg-danger">-{discount}%</span>
                            </>
                          )}
                        </div>

                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                          <div className="d-flex align-items-center gap-2">
                            <span className="small text-muted">Số lượng:</span>
                            <div className="btn-group" role="group" aria-label={`Số lượng ${product.name}`}>
                              <Button
                                variant="outline-secondary"
                                size="sm"
                                aria-label="Giảm số lượng"
                                disabled={isBusy || item.quantity <= 1}
                                onClick={() => handleUpdateQuantity(item, item.quantity - 1)}
                              >
                                −
                              </Button>
                              <Button
                                variant="light"
                                size="sm"
                                disabled
                                style={{ minWidth: '42px' }}
                              >
                                {isBusy ? <Spinner as="span" animation="border" size="sm" /> : item.quantity}
                              </Button>
                              <Button
                                variant="outline-secondary"
                                size="sm"
                                aria-label="Tăng số lượng"
                                disabled={isBusy || item.quantity >= stock}
                                onClick={() => handleUpdateQuantity(item, item.quantity + 1)}
                              >
                                +
                              </Button>
                            </div>
                          </div>
                          <div className="fw-bold">{lineTotal.toLocaleString('vi-VN')}₫</div>
                        </div>

                        {item.quantity > stock && (
                          <p className="text-danger small mt-2 mb-0">
                            Chỉ còn {stock} sản phẩm cho lựa chọn này. Vui lòng giảm số lượng.
                          </p>
                        )}
                      </Col>
                    </Row>
                  );
                })}
              </Card.Body>
            </Card>
          )}
        </Col>

        <Col md={4}>
          <Card className="shadow-sm border-0 bg-light">
            <Card.Body>
              <Card.Title>Tổng cộng</Card.Title>
              <h3 className="mb-3">{calculateSubtotal().toLocaleString('vi-VN')}₫</h3>
              <p className="text-muted small mb-2">
                Phí vận chuyển: {getShippingFee(calculateSubtotal(), settings) === 0
                  ? 'Miễn phí'
                  : `${getShippingFee(calculateSubtotal(), settings).toLocaleString('vi-VN')}₫`}. Mã giảm giá được áp dụng ở bước thanh toán.
              </p>
              {Number(settings?.freeShippingThreshold) > 0 && calculateSubtotal() < Number(settings.freeShippingThreshold) && (
                <p className="small text-success mb-2">
                  Mua thêm {(Number(settings.freeShippingThreshold) - calculateSubtotal()).toLocaleString('vi-VN')}₫ để được miễn phí vận chuyển.
                </p>
              )}
              {hasStockIssue && (
                <Alert variant="warning" className="py-2 small">
                  Có sản phẩm vượt quá tồn kho. Vui lòng điều chỉnh trước khi thanh toán.
                </Alert>
              )}
              <Button
                as={Link}
                to="/checkout"
                variant="dark"
                className="w-100"
                disabled={cartItems.length === 0 || hasStockIssue}
                onClick={(e) => {
                  if (cartItems.length === 0 || hasStockIssue) e.preventDefault();
                }}
              >
                Tiến hành Thanh toán
              </Button>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
