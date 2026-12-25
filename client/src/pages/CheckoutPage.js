import React, { useState, useEffect } from 'react';
import { Container, Row, Col, Card, Form, Button, Spinner, Image, InputGroup, Alert } from 'react-bootstrap';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import { toast } from 'sonner';
import { getShippingFee, getDiscountedPrice } from '../utils/pricing';
import { useCampaign } from '../context/CampaignContext';

export function CheckoutPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { settings } = useCampaign();

  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [ordering, setOrdering] = useState(false);

  const [formData, setFormData] = useState({
    fullName: user?.name || '',
    phone: '',
    address: '',
    city: '',
    note: '',
  });

  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('new');
  const [saveNewAddress, setSaveNewAddress] = useState(true);

  const [paymentMethod, setPaymentMethod] = useState('COD');

  const [couponCode, setCouponCode] = useState('');
  const [discount, setDiscount] = useState(0);
  const [couponApplied, setCouponApplied] = useState(null);
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }

    const fetchCheckoutData = async () => {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      try {
        setLoading(true);
        setLoadError('');
        const { data: cartData } = await api.get('/cart', config);
        const validCart = (Array.isArray(cartData) ? cartData : []).filter(
          (item) => item?.inventory?.product
        );
        if (validCart.length === 0) {
          toast.info('Giỏ hàng của bạn đang trống.');
          navigate('/cart');
          return;
        }
        setCartItems(validCart);

        const [addressRes, couponRes] = await Promise.all([
          api.get('/auth/addresses', config).catch(() => ({ data: [] })),
          api.get('/coupons/available', config).catch(() => ({ data: [] })),
        ]);

        const addressList = Array.isArray(addressRes.data) ? addressRes.data : [];
        setAddresses(addressList);
        const defaultAddress = addressList.find((item) => item.isDefault) || addressList[0];
        if (defaultAddress) {
          setSelectedAddressId(defaultAddress._id);
        } else {
          setSelectedAddressId('new');
        }
        setAvailableCoupons(Array.isArray(couponRes.data) ? couponRes.data : []);
      } catch (err) {
        setLoadError('Không thể tải thông tin giỏ hàng.');
      } finally {
        setLoading(false);
      }
    };

    fetchCheckoutData();
  }, [user, navigate]);

  const subtotal = cartItems.reduce((acc, item) => {
    const unitPrice = getDiscountedPrice(
      item.inventory.price,
      item.inventory.product?.discount
    );
    return acc + unitPrice * item.quantity;
  }, 0);
  const selectedAddress = addresses.find((item) => item._id === selectedAddressId) || null;
  const isUsingNewAddress = !selectedAddress;
  const shippingCity = selectedAddress?.city || formData.city.trim();
  const shippingFee = getShippingFee(subtotal, settings, shippingCity);
  const freeShippingThreshold = Number(settings?.freeShippingThreshold) || 0;
  const remainingForFreeShip = freeShippingThreshold > 0 ? Math.max(0, freeShippingThreshold - subtotal) : 0;
  const total = Math.max(0, subtotal + shippingFee - discount);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleApplyCoupon = async (codeOverride) => {
    const code = String(codeOverride ?? couponCode).trim();
    if (!code) return;

    try {
      setApplyingCoupon(true);
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const { data } = await api.post(
        '/coupons/validate',
        {
          code,
          orderTotal: subtotal,
          items: cartItems.map((item) => {
            const product = item.inventory.product || {};
            return {
              productId: product._id,
              categoryId: product.category,
              subCategoryId: product.subCategory,
              brandId: product.brand,
              price: getDiscountedPrice(item.inventory.price, product.discount),
              quantity: item.quantity,
            };
          }),
        },
        config
      );
      setDiscount(data.discountAmount);
      setCouponApplied(data.couponCode);
      setCouponCode(data.couponCode);
      toast.success(data.message);
    } catch (err) {
      setDiscount(0);
      setCouponApplied(null);
      toast.error(err.response?.data?.message || 'Mã không hợp lệ');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setDiscount(0);
    setCouponApplied(null);
    setCouponCode('');
  };

  const buildShippingAddress = () => {
    if (selectedAddress) {
      return {
        fullName: selectedAddress.fullName,
        phone: selectedAddress.phone,
        address: [selectedAddress.address, selectedAddress.city].filter(Boolean).join(', '),
        city: selectedAddress.city,
      };
    }
    const address = formData.address.trim();
    const city = formData.city.trim();
    return {
      fullName: formData.fullName.trim(),
      phone: formData.phone.trim(),
      address: [address, city].filter(Boolean).join(', '),
      city,
    };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (ordering) return;
    if (user?.emailVerified === false) {
      toast.error('Vui lòng xác thực email trước khi đặt hàng.');
      return;
    }
    setOrdering(true);

    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const { data: order } = await api.post(
        '/orders',
        {
          shippingAddress: buildShippingAddress(),
          paymentMethod,
          couponCode: couponApplied,
          note: formData.note.trim(),
        },
        config
      );

      if (isUsingNewAddress && saveNewAddress) {
        try {
          await api.post(
            '/auth/addresses',
            {
              label: 'Địa chỉ giao hàng',
              fullName: formData.fullName.trim(),
              phone: formData.phone.trim(),
              address: formData.address.trim(),
              city: formData.city.trim(),
              isDefault: addresses.length === 0,
            },
            config
          );
        } catch (addressError) {
          console.error('Không thể lưu địa chỉ:', addressError);
        }
      }

      window.dispatchEvent(new Event('cart-updated'));

      if (paymentMethod === 'MOMO') {
        try {
          const { data: paymentData } = await api.post('/payment/create_payment_url', {
            orderId: order._id,
            amount: order.totalPrice,
            language: 'vn',
          });
          window.location.href = paymentData.url;
          return;
        } catch (paymentError) {
          console.error('Lỗi tạo thanh toán MoMo:', paymentError);
          toast.error('Đơn hàng đã được tạo nhưng chưa thể kết nối MoMo. Vui lòng thanh toán lại trong đơn hàng.');
          navigate('/my-orders');
          return;
        }
      }

      toast.success('Đặt hàng thành công! Cảm ơn bạn đã mua sắm.');
      navigate('/my-orders');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Đặt hàng thất bại. Vui lòng thử lại.');
    } finally {
      setOrdering(false);
    }
  };

  if (loading) return <div className="text-center my-5"><Spinner animation="border" /></div>;

  if (loadError) {
    return (
      <Container className="py-5">
        <Alert variant="danger" className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <span>{loadError}</span>
          <Button as={Link} to="/cart" variant="outline-danger" size="sm">Về giỏ hàng</Button>
        </Alert>
      </Container>
    );
  }

  return (
    <Container className="py-5">
      <h2 className="mb-4">Thanh Toán</h2>
      {user?.emailVerified === false && (
        <Alert variant="warning">
          Bạn cần xác thực email trước khi đặt hàng.{' '}
          <Alert.Link as={Link} to="/profile">Gửi lại email xác thực</Alert.Link>
        </Alert>
      )}
      <Form onSubmit={handleSubmit}>
        <Row className="g-4">
          {/* === CỘT TRÁI: THÔNG TIN GIAO HÀNG === */}
          <Col md={7}>
            <Card className="shadow-sm border-0">
              <Card.Header className="bg-white py-3">
                <h5 className="mb-0">Thông tin giao hàng</h5>
              </Card.Header>
              <Card.Body>
                {addresses.length > 0 && (
                  <Form.Group className="mb-4">
                    <Form.Label className="fw-bold">Chọn địa chỉ giao hàng</Form.Label>
                    {addresses.map((address) => (
                      <div
                        key={address._id}
                        className={`border rounded p-3 mb-2 ${
                          selectedAddressId === address._id ? 'border-dark bg-light' : ''
                        }`}
                      >
                        <Form.Check
                          type="radio"
                          id={`address-${address._id}`}
                          name="savedAddress"
                          checked={selectedAddressId === address._id}
                          onChange={() => setSelectedAddressId(address._id)}
                          label={
                            <span>
                              <strong>{address.fullName}</strong>
                              {address.isDefault && (
                                <span className="badge bg-secondary ms-2">Mặc định</span>
                              )}
                              <br />
                              <span className="small text-muted">
                                {address.phone} · {address.address}, {address.city}
                              </span>
                            </span>
                          }
                        />
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant={selectedAddressId === 'new' ? 'dark' : 'outline-dark'}
                      size="sm"
                      onClick={() => setSelectedAddressId('new')}
                    >
                      + Thêm địa chỉ khác
                    </Button>
                  </Form.Group>
                )}

                {isUsingNewAddress && (
                  <>
                    <Row className="mb-3">
                      <Col md={6}>
                        <Form.Group controlId="fullName">
                          <Form.Label>Họ và tên (*)</Form.Label>
                          <Form.Control
                            type="text"
                            name="fullName"
                            value={formData.fullName}
                            onChange={handleChange}
                            required
                            placeholder="Nguyễn Văn A"
                          />
                        </Form.Group>
                      </Col>
                      <Col md={6}>
                        <Form.Group controlId="phone">
                          <Form.Label>Số điện thoại (*)</Form.Label>
                          <Form.Control
                            type="tel"
                            name="phone"
                            value={formData.phone}
                            onChange={handleChange}
                            required
                            pattern="[0-9+ .-]{8,15}"
                            title="Số điện thoại từ 8 đến 15 chữ số"
                            placeholder="0901234567"
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <Form.Group className="mb-3" controlId="email">
                      <Form.Label>Email</Form.Label>
                      <Form.Control
                        type="email"
                        value={user?.email || ''}
                        disabled
                      />
                    </Form.Group>

                    <Row className="mb-3">
                      <Col md={8}>
                        <Form.Group controlId="address">
                          <Form.Label>Địa chỉ nhận hàng (*)</Form.Label>
                          <Form.Control
                            type="text"
                            name="address"
                            value={formData.address}
                            onChange={handleChange}
                            required
                            placeholder="Số nhà, tên đường, phường/xã"
                          />
                        </Form.Group>
                      </Col>
                      <Col md={4}>
                        <Form.Group controlId="city">
                          <Form.Label>Tỉnh / Thành (*)</Form.Label>
                          <Form.Control
                            type="text"
                            name="city"
                            value={formData.city}
                            onChange={handleChange}
                            required
                            placeholder="Hồ Chí Minh"
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <Form.Check
                      type="checkbox"
                      id="saveNewAddress"
                      className="mb-3"
                      label="Lưu địa chỉ này vào sổ địa chỉ"
                      checked={saveNewAddress}
                      onChange={(e) => setSaveNewAddress(e.target.checked)}
                    />
                  </>
                )}

                <Form.Group controlId="note">
                  <Form.Label>Ghi chú đơn hàng (Tùy chọn)</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={2}
                    name="note"
                    maxLength={500}
                    value={formData.note}
                    onChange={handleChange}
                    placeholder="Ví dụ: Giao giờ hành chính..."
                  />
                </Form.Group>
              </Card.Body>
            </Card>

            <Card className="mt-4 shadow-sm border-0">
              <Card.Header className="bg-white py-3">
                <h5 className="mb-0">Phương thức thanh toán</h5>
              </Card.Header>
              <Card.Body>
                <Form.Check
                  type="radio"
                  id="cod"
                  label="Thanh toán khi nhận hàng (COD)"
                  name="paymentMethod"
                  value="COD"
                  checked={paymentMethod === 'COD'}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="mb-3"
                />
                <Form.Check
                  type="radio"
                  id="momo"
                  label={
                    <div className="d-flex align-items-center">
                      <span>Ví MoMo</span>
                      <img
                        src="https://upload.wikimedia.org/wikipedia/vi/f/fe/MoMo_Logo.png"
                        alt="MoMo"
                        height="24"
                        className="ms-2"
                      />
                    </div>
                  }
                  name="paymentMethod"
                  value="MOMO"
                  checked={paymentMethod === 'MOMO'}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                />
              </Card.Body>
            </Card>
          </Col>

          {/* === CỘT PHẢI: TÓM TẮT ĐƠN HÀNG === */}
          <Col md={5}>
            <Card className="shadow-sm border-0 bg-light">
              <Card.Body>
                <h4 className="mb-4">Đơn hàng của bạn</h4>

                <div className="mb-4" style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  {cartItems.map((item) => {
                    const unitPrice = getDiscountedPrice(
                      item.inventory.price,
                      item.inventory.product?.discount
                    );
                    return (
                      <div key={item.inventory._id} className="d-flex gap-3 mb-3 align-items-center">
                        <div style={{ width: '60px', height: '60px', flexShrink: 0 }}>
                          <Image
                            src={item.inventory.imageUrl}
                            alt={item.inventory.product.name}
                            fluid
                            rounded
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        </div>
                        <div className="flex-grow-1 overflow-hidden">
                          <div className="fw-bold text-truncate">{item.inventory.product.name}</div>
                          <div className="text-muted small">
                            {item.inventory.attributes.color} / {item.inventory.attributes.size}
                            <span className="mx-1">|</span> x{item.quantity}
                          </div>
                        </div>
                        <div className="fw-bold text-nowrap">
                          {(unitPrice * item.quantity).toLocaleString('vi-VN')}₫
                        </div>
                      </div>
                    );
                  })}
                </div>

                <hr />

                <InputGroup className="mb-2">
                  <Form.Control
                    placeholder="Nhập mã giảm giá"
                    aria-label="Mã giảm giá"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    disabled={!!couponApplied || applyingCoupon}
                  />
                  <Button
                    type="button"
                    variant="outline-secondary"
                    onClick={() => handleApplyCoupon()}
                    disabled={!!couponApplied || !couponCode.trim() || applyingCoupon}
                  >
                    {applyingCoupon ? <Spinner as="span" animation="border" size="sm" /> : 'Áp dụng'}
                  </Button>
                </InputGroup>

                {couponApplied && (
                  <Alert variant="success" className="py-2 small mb-3">
                    Đã dùng mã: <strong>{couponApplied}</strong>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="p-0 ms-2 align-baseline"
                      onClick={handleRemoveCoupon}
                    >
                      Bỏ mã
                    </Button>
                    <span className="float-end fw-bold">-{discount.toLocaleString('vi-VN')}₫</span>
                  </Alert>
                )}

                {!couponApplied && availableCoupons.length > 0 && (
                  <div className="mb-3">
                    <div className="small fw-bold text-muted mb-2">MÃ GIẢM GIÁ ĐANG CÓ</div>
                    {availableCoupons.map((coupon) => {
                      const eligible = subtotal >= (coupon.minOrderValue || 0);
                      const benefit = coupon.type === 'percent'
                        ? `Giảm ${coupon.value}%`
                        : `Giảm ${Number(coupon.value).toLocaleString('vi-VN')}₫`;
                      return (
                        <button
                          key={coupon.code}
                          type="button"
                          className="btn btn-sm btn-outline-secondary w-100 text-start d-flex justify-content-between align-items-center gap-2 mb-2"
                          disabled={!eligible || applyingCoupon}
                          onClick={() => handleApplyCoupon(coupon.code)}
                        >
                          <span>
                            <strong>{coupon.code}</strong>{' '}
                            <span className="small">{benefit}</span>
                            <br />
                            <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                              Đơn từ {Number(coupon.minOrderValue || 0).toLocaleString('vi-VN')}₫
                              {' · '}HS {new Date(coupon.expirationDate).toLocaleDateString('vi-VN')}
                            </span>
                          </span>
                          <span className="small text-nowrap">{eligible ? 'Dùng' : 'Chưa đủ'}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="d-flex justify-content-between mb-2">
                  <span className="text-muted">Tạm tính:</span>
                  <span className="fw-bold">{subtotal.toLocaleString('vi-VN')}₫</span>
                </div>
                <div className="d-flex justify-content-between mb-2">
                  <span className="text-muted">Phí vận chuyển:</span>
                  <span className="fw-bold">
                    {shippingFee === 0 ? 'Miễn phí' : `${shippingFee.toLocaleString('vi-VN')}₫`}
                  </span>
                </div>
                {freeShippingThreshold > 0 && remainingForFreeShip > 0 && (
                  <p className="small text-muted mb-2">
                    Mua thêm {remainingForFreeShip.toLocaleString('vi-VN')}₫ để được miễn phí vận chuyển.
                  </p>
                )}

                {discount > 0 && (
                  <div className="d-flex justify-content-between mb-2 text-success">
                    <span>Giảm giá:</span>
                    <span>-{discount.toLocaleString('vi-VN')}₫</span>
                  </div>
                )}

                <hr />

                <div className="d-flex justify-content-between align-items-center mb-4">
                  <span className="h5 mb-0">Tổng cộng:</span>
                  <span className="h4 text-primary mb-0">{total.toLocaleString('vi-VN')}₫</span>
                </div>

                <Button
                  variant="dark"
                  size="lg"
                  type="submit"
                  className="w-100 py-3 fw-bold"
                  disabled={ordering || user?.emailVerified === false}
                >
                  {ordering ? <Spinner as="span" animation="border" size="sm" /> : 'ĐẶT HÀNG NGAY'}
                </Button>

                <div className="text-center mt-3">
                  <Link to="/cart" className="text-decoration-none text-muted small">
                    &larr; Quay lại giỏ hàng
                  </Link>
                </div>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </Form>
    </Container>
  );
}
