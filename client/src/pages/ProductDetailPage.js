import React, { useState, useEffect } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { Container, Row, Col, Image, Button, ButtonGroup, Form, Spinner, Alert, Card, Table, Badge } from 'react-bootstrap';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import { toast } from "sonner";
// --- ĐÃ SỬA LỖI IMPORT ICON ---
import { CheckCircle, X, Star, StarHalf, CircleUser, ChevronLeft, ChevronRight, Info, Heart, Bell } from "lucide-react"; 

import ProductCard from '../components/ProductCard';
import { getDiscountedPrice, getTotalStock } from '../utils/pricing';
import { setPageSeo } from '../utils/seo';

// --- COMPONENT BẢNG SIZE ---
const getVariantStock = getTotalStock;

const buildReviewSummary = (list) => {
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let ratingSum = 0;
  let verifiedCount = 0;
  list.forEach((review) => {
    const star = Math.min(5, Math.max(1, Math.round(review.rating || 0)));
    distribution[star] += 1;
    ratingSum += review.rating || 0;
    if (review.verifiedPurchase) verifiedCount += 1;
  });
  return {
    total: list.length,
    average: list.length ? Math.round((ratingSum / list.length) * 10) / 10 : 0,
    distribution,
    verifiedCount,
  };
};

const SizeGuideTable = () => {
    return (
        <Card className="mb-5 border-0 shadow-sm">
            <Card.Header className="bg-white py-3 border-bottom">
                <h5 className="mb-0 fw-bold text-primary d-flex align-items-center">
                    <Info size={20} className="me-2"/> Hướng dẫn chọn Size
                </h5>
            </Card.Header>
            <Card.Body className="p-0">
                <Table striped bordered hover responsive className="mb-0 text-center align-middle">
                    <thead className="bg-primary text-white">
                        <tr>
                            <th className="py-3">Size</th>
                            <th>Chiều cao (cm)</th>
                            <th>Cân nặng (kg)</th>
                            <th>Vòng ngực (cm)</th>
                            <th>Dài áo gợi ý (cm)</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr><td><strong>XS</strong></td><td>155 - 160</td><td>45 - 50</td><td>82 - 86</td><td>64 - 66</td></tr>
                        <tr><td><strong>S</strong></td><td>160 - 167</td><td>50 - 60</td><td>88 - 94</td><td>66 - 68</td></tr>
                        <tr><td><strong>M</strong></td><td>165 - 170</td><td>60 - 68</td><td>94 - 98</td><td>68 - 70</td></tr>
                        <tr><td><strong>L</strong></td><td>170 - 175</td><td>68 - 76</td><td>98 - 102</td><td>70 - 72</td></tr>
                        <tr><td><strong>XL</strong></td><td>175 - 180</td><td>76 - 84</td><td>102 - 106</td><td>72 - 74</td></tr>
                        <tr><td><strong>XXL</strong></td><td>180 - 185</td><td>84 - 92</td><td>106 - 110</td><td>74 - 76</td></tr>
                    </tbody>
                </Table>
            </Card.Body>
        </Card>
    );
};

function ProductDetailPage() {
  const { id: productId } = useParams();
  const navigate = useNavigate();
  const { user, isWishlisted, toggleWishlist } = useAuth();

  const [product, setProduct] = useState(null); 
  const [variants, setVariants] = useState([]); 
  const [reviews, setReviews] = useState([]); 
  const [reviewSummary, setReviewSummary] = useState(buildReviewSummary([]));
  const [reviewFilter, setReviewFilter] = useState('all');
  const [relatedProducts, setRelatedProducts] = useState([]); 

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedColor, setSelectedColor] = useState(null);
  const [selectedSize, setSelectedSize] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [mainImage, setMainImage] = useState(''); 

  const [availableColors, setAvailableColors] = useState([]);
  const [availableSizes, setAvailableSizes] = useState([]);

  const [reviewPage, setReviewPage] = useState(0);
  const reviewsPerPage = 5;

  const [alertSkus, setAlertSkus] = useState([]);
  const [alertBusy, setAlertBusy] = useState(false);

  useEffect(() => {
    setAlertSkus([]);
  }, [productId]);

  useEffect(() => {
    if (!product) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    setPageSeo({
      title: `${product.name} | LEMON FASHION`,
      description: product.description || `Mua ${product.name} chính hãng tại LEMON FASHION.`,
      image: product.image,
      url: `${origin}/product/${product._id}`,
      type: 'product',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        description: product.description || '',
        image: product.image ? [product.image] : undefined,
        brand: { '@type': 'Brand', name: 'LEMON FASHION' },
        aggregateRating: Number(product.numReviews) > 0
          ? {
              '@type': 'AggregateRating',
              ratingValue: Number(product.rating) || 0,
              reviewCount: Number(product.numReviews),
            }
          : undefined,
      },
    });
  }, [product]);

  // 1. GỌI API CHI TIẾT SẢN PHẨM
  useEffect(() => {
    const fetchProductDetails = async () => {
      try {
        setLoading(true);
        setError(null);
        setRelatedProducts([]);
        setProduct(null);
        
        const [productRes, reviewsRes] = await Promise.all([
            api.get(`/products/${productId}`),
            api.get(`/reviews/${productId}`)
        ]);
        
        const { product: productData, variants: variantsData } = productRes.data;
        
        const reviewPayload = reviewsRes.data;
        const reviewList = Array.isArray(reviewPayload)
          ? reviewPayload
          : (reviewPayload?.reviews || []);
        const summary = Array.isArray(reviewPayload)
          ? buildReviewSummary(reviewList)
          : (reviewPayload?.summary || buildReviewSummary(reviewList));

        setProduct(productData); 
        setVariants(variantsData); 
        setReviews(reviewList); 
        setReviewSummary(summary);
        setReviewFilter('all');
        setReviewPage(0);
        setQuantity(1);

        const colors = [...new Set(variantsData.map(v => v.attributes.color))];
        setAvailableColors(colors);
        
        if (colors.length > 0) {
          const firstAvailableColor = colors.find((color) =>
            variantsData.some((v) => v.attributes.color === color && getVariantStock(v) > 0)
          ) || colors[0];
          setSelectedColor(firstAvailableColor);
          const firstVariantOfColor = variantsData.find(v => v.attributes.color === firstAvailableColor);
          if (firstVariantOfColor) {
            setMainImage(firstVariantOfColor.imageUrl);
          }
        } else {
          setAvailableColors([]);
          setAvailableSizes([]);
          setSelectedColor(null);
          setSelectedSize(null);
          setMainImage('');
        }
        
        setLoading(false);
      } catch (err) {
        setError('Không tìm thấy sản phẩm này.');
        setLoading(false);
      }
    };

    fetchProductDetails();
  }, [productId]); 

  // 2. GỌI API SẢN PHẨM TƯƠNG TỰ
  useEffect(() => {
    if (!product) return; 

    const fetchRelated = async () => {
        try {
            const { data } = await api.get(`/products/related/${product._id}`, { params: { limit: 4 } });
            setRelatedProducts(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error("Lỗi tải sản phẩm tương tự:", err);
        }
    };

    fetchRelated();
  }, [product]); 

  // 3. LOGIC CHỌN MÀU/SIZE
  useEffect(() => {
    if (!selectedColor || variants.length === 0) return;
    const variantsForColor = variants.filter(v => v.attributes.color === selectedColor);
    const sizesForColor = [...new Set(variantsForColor.map(v => v.attributes.size))];
    setAvailableSizes(sizesForColor);

    const firstAvailableSize = variantsForColor.find((v) => getVariantStock(v) > 0)?.attributes.size
      || sizesForColor[0]
      || null;
    setSelectedSize(firstAvailableSize);
    setQuantity(1);

    const variantForImage = variantsForColor.find((v) => v.imageUrl);
    if (variantForImage) setMainImage(variantForImage.imageUrl);
  }, [selectedColor, variants]);

  const selectedVariant = variants.find(
    (v) => v.attributes.color === selectedColor && v.attributes.size === selectedSize
  );
  const selectedStock = getVariantStock(selectedVariant);
  const basePrice = selectedVariant?.price ?? variants[0]?.price ?? product?.price ?? 0;
  const finalPrice = getDiscountedPrice(basePrice, product?.discount || 0);
  const galleryImages = [...new Set(variants.map((v) => v.imageUrl).filter(Boolean))];

  const averageRating = reviews.length > 0 
    ? (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1) 
    : 0;

  const renderStars = (rating) => {
    const stars = [];
    for (let i = 1; i <= 5; i++) {
        if (rating >= i) {
            stars.push(<Star key={i} size={16} className="text-warning" fill="#ffc107" />);
        } else if (rating >= i - 0.5) {
            stars.push(<StarHalf key={i} size={16} className="text-warning" fill="#ffc107" />);
        } else {
            stars.push(<Star key={i} size={16} className="text-warning" />);
        }
    }
    return stars;
  };

  const handleSizeClick = (size) => {
    setSelectedSize(size);
    setQuantity(1);
  };
  
  const handleAddToCart = async () => {
    if (!user) { navigate('/login'); return; }
    if (!selectedVariant) {
      toast.error('Vui lòng chọn màu và kích thước.');
      return;
    }
    if (selectedStock <= 0) {
      toast.error('Biến thể này đã hết hàng.');
      return;
    }
    if (quantity > selectedStock) {
      toast.error(`Chỉ còn ${selectedStock} sản phẩm cho lựa chọn này.`);
      return;
    }

    try {
      const config = { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` } };
      await api.post('/cart/add', { inventoryId: selectedVariant._id, quantity: quantity }, config);
      window.dispatchEvent(new Event('cart-updated'));
      
      toast.custom((t) => (
        <div className="bg-white rounded shadow-lg border p-3" style={{ width: 'min(350px, calc(100vw - 32px))', pointerEvents: 'auto' }}>
          <div className="d-flex justify-content-between align-items-center mb-2">
            <div className="d-flex align-items-center text-success fw-bold" style={{ fontSize: '0.9rem' }}>
              <CheckCircle size={18} className="me-2" />Thêm thành công
            </div>
            <button
              type="button"
              className="btn btn-link p-0 text-muted"
              aria-label="Đóng thông báo"
              onClick={() => toast.dismiss(t)}
            >
              <X size={20} />
            </button>
          </div>
          <div className="d-flex gap-3 mb-3">
            <div style={{ width: '60px', height: '80px', flexShrink: 0 }}>
              <img src={mainImage} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '4px' }} />
            </div>
            <div className="flex-grow-1 overflow-hidden">
              <div className="fw-bold text-truncate" style={{ fontSize: '0.9rem' }}>{product.name}</div>
              <div className="text-muted small mb-1">{selectedColor} / {selectedSize}</div>
              <div className="fw-bold text-dark">
                {finalPrice.toLocaleString('vi-VN')}₫
              </div>
            </div>
          </div>
          <Button variant="outline-dark" size="sm" className="w-100 fw-bold rounded-pill" onClick={() => { toast.dismiss(t); navigate('/cart'); }}>XEM GIỎ HÀNG &rarr;</Button>
        </div>
      ), { duration: 2000 });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi thêm giỏ hàng.');
    }
  };

  const handleStockAlert = async () => {
    if (!user) {
      toast.info('Vui lòng đăng nhập để nhận thông báo khi có hàng.');
      navigate('/login');
      return;
    }
    if (!selectedVariant?.sku || alertBusy) return;
    try {
      setAlertBusy(true);
      await api.post(
        '/products/stock-alerts',
        { productId: product._id, sku: selectedVariant.sku },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      setAlertSkus((prev) => [...new Set([...prev, selectedVariant.sku])]);
      toast.success('Đã đăng ký nhận thông báo khi biến thể này có hàng.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể đăng ký thông báo.');
    } finally {
      setAlertBusy(false);
    }
  };

  const averageRatingValue = Number(reviewSummary.average ?? averageRating) || 0;
  const filteredReviews = reviews.filter((review) => {
    if (reviewFilter === 'all') return true;
    if (reviewFilter === 'verified') return Boolean(review.verifiedPurchase);
    return review.rating === reviewFilter;
  });
  const displayedReviews = filteredReviews.slice(reviewPage * reviewsPerPage, (reviewPage + 1) * reviewsPerPage);
  const totalPages = Math.ceil(filteredReviews.length / reviewsPerPage);
  const wishlisted = product ? isWishlisted(product._id) : false;

  const handleReviewFilterChange = (value) => {
    setReviewFilter((prev) => (prev === value ? 'all' : value));
    setReviewPage(0);
  };

  const handleToggleWishlist = async () => {
    if (!user) {
      toast.info('Vui lòng đăng nhập để lưu sản phẩm yêu thích.');
      navigate('/login');
      return;
    }
    const result = await toggleWishlist(product._id);
    if (result.success) {
      toast.success(result.added ? 'Đã thêm vào yêu thích.' : 'Đã bỏ khỏi yêu thích.');
    } else {
      toast.error(result.message);
    }
  };

  if (loading) return <div className="text-center my-5"><Spinner animation="border" /></div>;
  if (error) return <Alert variant="danger">{error}</Alert>;
  if (!product) return null;

  return (
    <Container className="mt-4 mb-5">
      <Row className="mb-5">
        <Col md={7}>
          <div className="product-main-image-wrap mb-2">
            <Image
              src={mainImage || 'https://via.placeholder.com/600x600'}
              alt={product.name}
              fluid
              className="product-main-image"
            />
          </div>
          {galleryImages.length > 1 && (
            <div className="d-flex flex-wrap gap-2" aria-label="Thư viện ảnh sản phẩm">
              {galleryImages.map((image, index) => (
                <button
                  key={image}
                  type="button"
                  className={`product-thumb${mainImage === image ? ' active' : ''}`}
                  onClick={() => setMainImage(image)}
                  aria-label={`Xem ảnh ${index + 1}`}
                  aria-pressed={mainImage === image}
                >
                  <img src={image} alt={`${product.name} - ảnh ${index + 1}`} />
                </button>
              ))}
            </div>
          )}
        </Col>

        <Col md={5}>
          <h3 className="mb-2">{product.name}</h3>
          
          <div className="d-flex align-items-center mb-3">
              <div className="d-flex me-2">{renderStars(averageRatingValue)}</div>
              <span className="text-muted small">({reviewSummary.total || reviews.length} đánh giá)</span>
          </div>

          <div className="my-3">
            {product.discount > 0 ? (
                <div className="d-flex align-items-center flex-wrap gap-2">
                    <h2 className="text-danger fw-bold mb-0">
                        {finalPrice.toLocaleString('vi-VN')}₫
                    </h2>
                    <span className="text-muted text-decoration-line-through fs-5">
                        {basePrice.toLocaleString('vi-VN')}₫
                    </span>
                    <span className="badge bg-danger fs-6 py-2 px-3 rounded-pill">
                        -{product.discount}%
                    </span>
                </div>
            ) : (
                <h2 className="text-dark fw-bold">{basePrice.toLocaleString('vi-VN')}₫</h2>
            )}
          </div>
          
          <p className="text-muted">{product.description}</p>

          <div className="mb-3">
            <Form.Label className="fw-bold">Màu sắc: {selectedColor}</Form.Label>
            <div className="d-flex gap-2 flex-wrap">
              {availableColors.map(color => {
                const colorStock = variants
                  .filter((v) => v.attributes.color === color)
                  .reduce((sum, v) => sum + getVariantStock(v), 0);
                return (
                  <Button
                    key={color}
                    variant={selectedColor === color ? 'dark' : 'outline-dark'}
                    onClick={() => setSelectedColor(color)}
                    disabled={colorStock <= 0}
                    aria-pressed={selectedColor === color}
                    title={colorStock <= 0 ? 'Màu này đã hết hàng' : color}
                  >
                    {color}
                  </Button>
                );
              })}
            </div>
          </div>
          
          <div className="mb-4">
            <Form.Label className="fw-bold">Kích thước: {selectedSize || '—'}</Form.Label>
            <div className="d-flex gap-2 flex-wrap">
              {availableSizes.map(size => {
                const variant = variants.find(
                  (v) => v.attributes.color === selectedColor && v.attributes.size === size
                );
                const sizeStock = getVariantStock(variant);
                return (
                  <Button
                    key={size}
                    variant={selectedSize === size ? 'dark' : 'outline-dark'}
                    onClick={() => handleSizeClick(size)}
                    aria-pressed={selectedSize === size}
                    title={sizeStock <= 0 ? 'Size này đã hết hàng - bấm để nhận thông báo' : `Còn ${sizeStock} sản phẩm`}
                    className="px-4"
                  >
                    {size}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="mb-3 d-flex align-items-center">
            <span className="fw-bold me-3">Số lượng:</span>
            <ButtonGroup>
              <Button
                variant="outline-secondary"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                disabled={quantity <= 1 || selectedStock <= 0}
                aria-label="Giảm số lượng"
              >
                −
              </Button>
              <Button variant="light" disabled style={{ minWidth: '50px' }}>{quantity}</Button>
              <Button
                variant="outline-secondary"
                onClick={() => setQuantity(Math.min(selectedStock, quantity + 1))}
                disabled={selectedStock <= 0 || quantity >= selectedStock}
                aria-label="Tăng số lượng"
              >
                +
              </Button>
            </ButtonGroup>
          </div>

          <p className={`small fw-semibold ${selectedStock > 0 ? 'text-success' : 'text-danger'}`}>
            {selectedStock > 0 ? `Còn ${selectedStock} sản phẩm` : 'Biến thể này đã hết hàng'}
          </p>

          {selectedStock <= 0 && selectedVariant?.sku && (
            <Button
              variant={alertSkus.includes(selectedVariant.sku) ? 'success' : 'outline-dark'}
              className="w-100 mb-2 fw-semibold"
              onClick={handleStockAlert}
              disabled={alertBusy || alertSkus.includes(selectedVariant.sku)}
            >
              <Bell size={16} className="me-2" aria-hidden="true" />
              {alertSkus.includes(selectedVariant.sku)
                ? 'Đã đăng ký nhận thông báo'
                : 'Thông báo khi có hàng'}
            </Button>
          )}

          <div className="d-flex gap-2">
            <Button
              as={Link}
              to={`/outfit-mixer?productId=${product._id}&variantId=${selectedVariant?._id || ''}`}
              variant="outline-dark"
              className="product-mixer-link d-inline-flex align-items-center justify-content-center"
            >
              Phối món này
            </Button>
            <Button
              variant="dark"
              size="lg"
              className="flex-grow-1 py-3 text-uppercase fw-bold"
              onClick={handleAddToCart}
              disabled={selectedStock <= 0}
            >
              {selectedStock > 0 ? 'Thêm vào giỏ' : 'Hết hàng'}
            </Button>
            <Button
              variant={wishlisted ? 'danger' : 'outline-dark'}
              size="lg"
              onClick={handleToggleWishlist}
              aria-label={wishlisted ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích'}
              aria-pressed={wishlisted}
              title={wishlisted ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích'}
            >
              <Heart size={20} fill={wishlisted ? 'currentColor' : 'none'} />
            </Button>
          </div>
        </Col>
      </Row>

      <Row>
          <Col>
              <SizeGuideTable />
          </Col>
      </Row>

      <Row className="mb-5">
        <Col>
            <h4 className="mb-4 border-bottom pb-2">Đánh giá từ khách hàng ({reviewSummary.total || reviews.length})</h4>
            {reviews.length === 0 ? (
                <p className="text-muted">Chưa có đánh giá nào cho sản phẩm này.</p>
            ) : (
                <div className="review-list">
                    <Card className="border-0 shadow-sm mb-4">
                        <Card.Body>
                            <Row className="g-4 align-items-center">
                                <Col md={4} className="text-center border-end">
                                    <div className="display-5 fw-bold">{averageRatingValue.toFixed(1)}</div>
                                    <div className="d-flex justify-content-center my-1">
                                        {renderStars(averageRatingValue)}
                                    </div>
                                    <div className="text-muted small">{reviewSummary.total || reviews.length} đánh giá</div>
                                    {(reviewSummary.verifiedCount || 0) > 0 && (
                                        <Button
                                            variant={reviewFilter === 'verified' ? 'success' : 'outline-success'}
                                            size="sm"
                                            className="mt-2"
                                            onClick={() => handleReviewFilterChange('verified')}
                                            aria-pressed={reviewFilter === 'verified'}
                                        >
                                            Đã mua hàng ({reviewSummary.verifiedCount})
                                        </Button>
                                    )}
                                </Col>
                                <Col md={8}>
                                    {[5, 4, 3, 2, 1].map((star) => {
                                        const count = reviewSummary.distribution?.[star] || 0;
                                        const total = reviewSummary.total || reviews.length;
                                        const percent = total > 0 ? Math.round((count / total) * 100) : 0;
                                        return (
                                            <button
                                                key={star}
                                                type="button"
                                                className="btn btn-link text-decoration-none text-reset p-0 w-100 mb-1"
                                                onClick={() => handleReviewFilterChange(star)}
                                                aria-pressed={reviewFilter === star}
                                                title={`Lọc đánh giá ${star} sao`}
                                            >
                                                <div className="d-flex align-items-center gap-2">
                                                    <span className="small text-nowrap" style={{ width: '50px' }}>{star} sao</span>
                                                    <div className="progress flex-grow-1" style={{ height: '8px' }}>
                                                        <div
                                                            className={`progress-bar ${reviewFilter === star ? 'bg-dark' : 'bg-warning'}`}
                                                            style={{ width: `${percent}%` }}
                                                        />
                                                    </div>
                                                    <span className="small text-muted text-end" style={{ width: '32px' }}>{count}</span>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </Col>
                            </Row>
                        </Card.Body>
                    </Card>

                    {reviewFilter !== 'all' && (
                        <div className="d-flex justify-content-between align-items-center mb-3">
                            <span className="small text-muted">
                                Đang lọc: {reviewFilter === 'verified' ? 'Đã mua hàng' : `${reviewFilter} sao`}
                            </span>
                            <Button variant="link" size="sm" className="p-0" onClick={() => handleReviewFilterChange(reviewFilter)}>
                                Bỏ lọc
                            </Button>
                        </div>
                    )}

                    {filteredReviews.length === 0 ? (
                        <p className="text-muted">Không có đánh giá phù hợp với bộ lọc.</p>
                    ) : (
                        displayedReviews.map((review) => (
                            <Card key={review._id} className="mb-3 border-0 shadow-sm">
                                <Card.Body>
                                    <div className="d-flex justify-content-between">
                                        <div className="d-flex align-items-center mb-2">
                                            <div className="bg-light rounded-circle p-2 me-2">
                                                <CircleUser size={24} className="text-secondary" />
                                            </div>
                                            <div>
                                                <div className="fw-bold d-flex flex-wrap align-items-center gap-2" style={{fontSize: '0.95rem'}}>
                                                    {review.user?.name || review.name || "Khách hàng"}
                                                    {review.verifiedPurchase && (
                                                        <Badge bg="success" className="fw-normal">Đã mua hàng</Badge>
                                                    )}
                                                </div>
                                                <div className="d-flex text-warning small">
                                                    {renderStars(review.rating)}
                                                </div>
                                            </div>
                                        </div>
                                        <small className="text-muted">{new Date(review.createdAt).toLocaleDateString('vi-VN')}</small>
                                    </div>
                                    <p className="mb-0 mt-2 text-secondary">
                                        {review.comment || <em className="text-muted">Không có lời bình</em>}
                                    </p>
                                    {Array.isArray(review.images) && review.images.length > 0 && (
                                        <div className="d-flex flex-wrap gap-2 mt-2">
                                            {review.images.map((image, index) => (
                                                <a key={image} href={image} target="_blank" rel="noreferrer">
                                                    <Image
                                                        src={image}
                                                        alt={`Ảnh đánh giá ${index + 1}`}
                                                        thumbnail
                                                        style={{ width: '72px', height: '72px', objectFit: 'cover' }}
                                                    />
                                                </a>
                                            ))}
                                        </div>
                                    )}
                                </Card.Body>
                            </Card>
                        ))
                    )}

                    {totalPages > 1 && (
                        <div className="d-flex justify-content-center align-items-center gap-3 mt-4">
                            <Button 
                                variant="outline-secondary" 
                                size="sm"
                                disabled={reviewPage === 0}
                                onClick={() => setReviewPage(p => p - 1)}
                            >
                                <ChevronLeft /> Trước
                            </Button>
                            <span className="small text-muted">Trang {reviewPage + 1} / {totalPages}</span>
                            <Button 
                                variant="outline-secondary" 
                                size="sm"
                                disabled={reviewPage >= totalPages - 1}
                                onClick={() => setReviewPage(p => p + 1)}
                            >
                                Sau <ChevronRight />
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </Col>
      </Row>

      {relatedProducts.length > 0 && (
        <Row className="mt-5">
            <Col>
                <h4 className="mb-4 border-bottom pb-2">Sản phẩm tương tự</h4>
                <Row>
                    {relatedProducts.map((p) => (
                        <Col key={p._id} xs={6} md={4} lg={3} className="mb-4">
                            <ProductCard product={p} />
                        </Col>
                    ))}
                </Row>
            </Col>
        </Row>
      )}

    </Container>
  );
}

export default ProductDetailPage;
