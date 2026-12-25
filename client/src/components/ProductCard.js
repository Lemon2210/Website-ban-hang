import React, { useState } from 'react';
import { Button, Card, Spinner } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { CartPlus, Heart, HeartFill, StarFill } from 'react-bootstrap-icons';
import { toast } from 'sonner';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import { getDiscountedPrice } from '../utils/pricing';

const FALLBACK_PRODUCT_IMG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
      <rect width="600" height="800" fill="#e5e7eb"/>
      <g fill="#6b7280" text-anchor="middle" font-family="sans-serif">
        <path d="M235 320l65-35 65 35 20 35-35 20-15-20v125H265V355l-15 20-35-20z" opacity="0.5"/>
        <text x="300" y="530" font-size="26" font-weight="600">Đang cập nhật ảnh</text>
      </g>
    </svg>`
  );

function ProductCard({ product, badgeText }) {
  const { user, isWishlisted, toggleWishlist } = useAuth();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [imgError, setImgError] = useState(false);

  if (!product) return null;

  const originalPrice = Number(product.price) || 0;
  const discount = Number(product.discount) || 0;
  const hasPrice = originalPrice > 0;
  const hasDiscount = hasPrice && discount > 0;
  const finalPrice = hasPrice ? getDiscountedPrice(originalPrice, discount) : 0;
  const outOfStock = typeof product.totalStock === 'number' && product.totalStock <= 0;
  const wishlisted = isWishlisted(product._id);
  const canQuickAdd = Boolean(product.defaultInventoryId);
  const imageSrc = !imgError && (product.imageUrl || product.image)
    ? (product.imageUrl || product.image)
    : FALLBACK_PRODUCT_IMG;

  const handleToggleWishlist = async (e) => {
    e.preventDefault();
    e.stopPropagation();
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

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast.info('Vui lòng đăng nhập để thêm vào giỏ hàng.');
      navigate('/login');
      return;
    }
    if (!canQuickAdd || outOfStock || adding) return;
    try {
      setAdding(true);
      await api.post(
        '/cart/add',
        { inventoryId: product.defaultInventoryId, quantity: 1 },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      window.dispatchEvent(new Event('cart-updated'));
      toast.success('Đã thêm vào giỏ hàng.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Không thể thêm vào giỏ hàng.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <Card className="product-card h-100 border-0 position-relative">
      <div className="product-card-media position-relative overflow-hidden">
        <Link to={`/product/${product._id}`} className="text-decoration-none d-block">
          <Card.Img
            variant="top"
            src={imageSrc}
            alt={product.name}
            loading="lazy"
            className="product-card-img"
            onError={() => setImgError(true)}
          />
        </Link>

        <div className="product-badges">
          {hasDiscount && (
            <span className="product-badge-discount">-{discount}%</span>
          )}
          {badgeText && !outOfStock && (
            <span className="product-badge-tag">{badgeText}</span>
          )}
          {outOfStock && (
            <span className="product-badge-out">Hết hàng</span>
          )}
        </div>

        <button
          type="button"
          className={`wishlist-btn ${wishlisted ? 'is-active' : ''}`}
          onClick={handleToggleWishlist}
          aria-label={wishlisted ? `Bỏ ${product.name} khỏi yêu thích` : `Thêm ${product.name} vào yêu thích`}
          aria-pressed={wishlisted}
        >
          {wishlisted ? <HeartFill aria-hidden="true" /> : <Heart aria-hidden="true" />}
        </button>

        {canQuickAdd && (
          <div className="product-quick-add-wrap">
            <Button
              variant="light"
              size="sm"
              className="product-quick-add-btn w-100 fw-semibold"
              onClick={handleQuickAdd}
              disabled={outOfStock || adding}
            >
              {adding ? (
                <Spinner as="span" animation="border" size="sm" />
              ) : (
                <>
                  <CartPlus className="me-1" aria-hidden="true" />
                  {outOfStock ? 'Hết hàng' : 'Thêm nhanh vào giỏ'}
                </>
              )}
            </Button>
          </div>
        )}
      </div>

      <Card.Body className="d-flex flex-column px-2 pt-3 pb-2">
        {Number(product.numReviews) > 0 && (
          <div className="d-flex align-items-center gap-1 small product-rating-row mb-1">
            <StarFill className="text-warning" size={12} aria-hidden="true" />
            <span className="fw-semibold">{Number(product.rating || 0).toFixed(1)}</span>
            <span className="text-muted">({product.numReviews})</span>
          </div>
        )}

        <Card.Title as="h6" className="product-card-title mb-2" title={product.name}>
          <Link to={`/product/${product._id}`} className="product-card-link text-decoration-none">
            {product.name}
          </Link>
        </Card.Title>

        <div className="mt-auto">
          {hasDiscount ? (
            <div className="d-flex align-items-baseline gap-2 flex-wrap">
              <span className="product-price-sale fw-bold">
                {finalPrice.toLocaleString('vi-VN')}₫
              </span>
              <span className="text-muted text-decoration-line-through small">
                {originalPrice.toLocaleString('vi-VN')}₫
              </span>
            </div>
          ) : (
            <span className="product-price-regular fw-bold">
              {hasPrice ? `${originalPrice.toLocaleString('vi-VN')}₫` : 'Liên hệ'}
            </span>
          )}
        </div>
      </Card.Body>
    </Card>
  );
}

export default ProductCard;
