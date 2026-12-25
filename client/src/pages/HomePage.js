import React, { useCallback, useEffect, useState } from 'react';
import api from '../api';
import { Button, Card, Carousel, Col, Container, Image, Row } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Flame,
  RotateCcw,
  Ruler,
  Shirt,
  Snowflake,
  Tag,
  Zap,
} from 'lucide-react';

import menBanner from '../assets/images/nam.png';
import womenBanner from '../assets/images/nu.png';
import promoBanner from '../assets/images/HomePage/Frame-88072td.png';

import ProductCard from '../components/ProductCard';
import CategoryTabs from '../components/CategoryTabs';
import { StyleRoulette } from './admin/StylePreviewPage';
import CampaignHero from '../components/CampaignHero';
import TrustBar from '../components/TrustBar';
import { useCampaign } from '../context/CampaignContext';
import { setPageSeo } from '../utils/seo';

const STYLE_COLLECTIONS = [
  {
    key: 'daily',
    title: 'Mặc hằng ngày',
    subtitle: 'Tối giản, thoáng mát, dễ phối mọi outfit',
    to: '/search?q=thun',
    icon: Shirt,
    tag: 'Everyday',
  },
  {
    key: 'sport',
    title: 'Thể thao năng động',
    subtitle: 'Co giãn thoải mái, phù hợp vận động mỗi ngày',
    to: '/search?q=short',
    icon: Zap,
    tag: 'Active',
  },
  {
    key: 'work',
    title: 'Đi làm gọn gàng',
    subtitle: 'Polo & sơ mi phom chuẩn, lịch sự cả ngày',
    to: '/search?q=polo',
    icon: Briefcase,
    tag: 'Smart Casual',
  },
  {
    key: 'winter',
    title: 'Ấm áp mùa đông',
    subtitle: 'Hoodie & áo khoác 2 lớp trẻ trung, giữ ấm tốt',
    to: '/search?q=hoodie',
    icon: Snowflake,
    tag: 'Winter Edit',
  },
];

const DEFAULT_HERO_SLIDES = [
  {
    key: 'men',
    badge: 'Bộ sưu tập nam',
    title: 'Thời trang nam mỗi ngày',
    subtitle: 'Áo polo, áo thun, hoodie và quần short tối giản, dễ phối cho mọi hoạt động.',
    ctaLabel: 'Khám phá đồ nam',
    ctaTo: '/men',
    secondaryLabel: 'Xem ưu đãi',
    secondaryTo: '/search?sale=true',
    image: menBanner,
    alt: 'Thời trang Nam LEMON FASHION',
  },
  {
    key: 'women',
    badge: 'Bộ sưu tập nữ',
    title: 'Năng động & gọn gàng',
    subtitle: 'Thiết kế trẻ trung, thoải mái vận động và dễ kết hợp trang phục hằng ngày.',
    ctaLabel: 'Khám phá đồ nữ',
    ctaTo: '/women',
    secondaryLabel: 'Sản phẩm mới',
    secondaryTo: '/search?sort=newest',
    image: womenBanner,
    alt: 'Thời trang Nữ LEMON FASHION',
  },
];

const renderSkeletons = () => [0, 1, 2, 3].map((item) => (
  <Col key={item} xs={6} md={4} lg={3} className="mb-4">
    <Card className="h-100 border-0 overflow-hidden bg-transparent" aria-hidden="true">
      <div className="product-skeleton-img skeleton-shimmer" />
      <Card.Body className="px-2 pt-3 pb-2">
        <div className="skeleton-line skeleton-shimmer mb-2" style={{ width: '85%' }} />
        <div className="skeleton-line skeleton-shimmer mb-2" style={{ width: '55%' }} />
        <div className="skeleton-line skeleton-shimmer" style={{ width: '40%', height: '20px' }} />
      </Card.Body>
    </Card>
  </Col>
));

function SectionHeader({ eyebrow, title, linkTo, linkLabel = 'Xem tất cả', accentClass = '' }) {
  return (
    <div className="section-header d-flex flex-wrap justify-content-between align-items-end gap-2 mb-4">
      <div>
        {eyebrow && (
          <div className={`section-eyebrow mb-1 ${accentClass}`}>{eyebrow}</div>
        )}
        <h2 className="section-title fw-bold mb-0">{title}</h2>
      </div>
      {linkTo && (
        <Link to={linkTo} className="section-view-all fw-semibold text-decoration-none d-inline-flex align-items-center gap-1">
          <span>{linkLabel}</span>
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function HomePage() {
  const { campaign, loading: campaignLoading } = useCampaign();
  const [newArrivals, setNewArrivals] = useState([]);
  const [saleProducts, setSaleProducts] = useState([]);
  const [maxDiscount, setMaxDiscount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setPageSeo({
      title: 'LEMON FASHION – Thời trang nam nữ, phụ kiện & ưu đãi mới nhất',
      description: 'Khám phá thời trang nam nữ, phụ kiện và ưu đãi mới nhất tại LEMON FASHION. Giao hàng toàn quốc, đổi trả dễ dàng.',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'LEMON FASHION',
        url: typeof window !== 'undefined' ? window.location.origin : '',
      },
    });
  }, []);

  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [newestRes, saleRes] = await Promise.all([
        api.get('/products', { params: { page: 1, limit: 12 } }),
        api.get('/products', { params: { page: 1, limit: 4, sale: 'true', sort: 'discount-desc' } }),
      ]);
      const list = Array.isArray(newestRes.data)
        ? newestRes.data
        : (Array.isArray(newestRes.data?.products) ? newestRes.data.products : []);
      const saleList = Array.isArray(saleRes.data)
        ? saleRes.data
        : (Array.isArray(saleRes.data?.products) ? saleRes.data.products : []);

      const sortedByDate = [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      setNewArrivals(sortedByDate.slice(0, 4));

      const discountedItems = [...saleList, ...list.filter((p) => Number(p.discount) > 0)]
        .filter((p, index, array) => array.findIndex((item) => String(item._id) === String(p._id)) === index)
        .sort((a, b) => Number(b.discount) - Number(a.discount)
          || new Date(b.createdAt) - new Date(a.createdAt));
      setSaleProducts(discountedItems.slice(0, 4));
      setMaxDiscount(discountedItems.reduce((max, p) => Math.max(max, Number(p.discount) || 0), 0));
    } catch (err) {
      setError('Không thể tải sản phẩm. Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const featuredProducts = Array.isArray(campaign?.products) ? campaign.products : [];

  const renderProductList = (products, badgeText) => {
    if (loading) return renderSkeletons();
    if (error) {
      return (
        <Col xs={12}>
          <div className="catalog-state-panel text-center p-4 p-md-5" role="alert">
            <span className="catalog-state-icon catalog-state-icon-error mb-3">
              <AlertCircle size={24} aria-hidden="true" />
            </span>
            <h3 className="h6 fw-bold mb-2">Không tải được sản phẩm</h3>
            <p className="text-muted small mb-3">{error}</p>
            <Button
              variant="primary"
              size="sm"
              className="rounded-pill px-4 fw-semibold d-inline-flex align-items-center gap-2"
              onClick={fetchProducts}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Thử lại</span>
            </Button>
          </div>
        </Col>
      );
    }
    if (products.length === 0) {
      return (
        <Col xs={12}>
          <div className="catalog-state-panel text-center p-4">
            <p className="text-muted mb-0">Chưa có sản phẩm nào.</p>
          </div>
        </Col>
      );
    }

    return products.map((productItem) => (
      <Col key={productItem._id} xs={6} md={4} lg={3} className="mb-4">
        <ProductCard product={productItem} badgeText={badgeText} />
      </Col>
    ));
  };

  return (
    <div className="home-page">
      {/* 1. HERO FULL-BLEED */}
      <div className="home-hero-band">
        {campaignLoading ? (
          <div className="campaign-hero campaign-hero-placeholder" aria-hidden="true" />
        ) : campaign ? (
          <CampaignHero campaign={campaign} />
        ) : (
          <Carousel interval={5000} className="hero-carousel" indicators controls>
            {DEFAULT_HERO_SLIDES.map((slide, index) => (
              <Carousel.Item key={slide.key}>
                <section className="hero-default-slide">
                  <img
                    className="hero-default-img"
                    src={slide.image}
                    alt={slide.alt}
                    loading={index === 0 ? 'eager' : 'lazy'}
                    decoding={index === 0 ? 'sync' : 'async'}
                    fetchPriority={index === 0 ? 'high' : 'auto'}
                  />
                  <div className="hero-default-scrim" aria-hidden="true" />
                  <Container className="campaign-hero-content py-5">
                    <div className="campaign-hero-card">
                      <span className="campaign-badge">{slide.badge}</span>
                      <h1 className="campaign-hero-title fw-bold mb-3">{slide.title}</h1>
                      <p className="campaign-hero-subtitle mb-4">{slide.subtitle}</p>
                      <div className="d-flex flex-wrap gap-2">
                        <Button
                          as={Link}
                          to={slide.ctaTo}
                          variant="light"
                          size="lg"
                          className="fw-bold rounded-pill px-4 d-inline-flex align-items-center gap-2"
                        >
                          <span>{slide.ctaLabel}</span>
                          <ArrowRight size={18} aria-hidden="true" />
                        </Button>
                        <Button
                          as={Link}
                          to={slide.secondaryTo}
                          variant="outline-light"
                          size="lg"
                          className="fw-semibold rounded-pill px-4"
                        >
                          {slide.secondaryLabel}
                        </Button>
                      </div>
                    </div>
                  </Container>
                </section>
              </Carousel.Item>
            ))}
          </Carousel>
        )}
      </div>

      {/* 2. DẢI CAM KẾT */}
      <div className="band-surface border-bottom-subtle">
        <TrustBar />
      </div>

      {/* 3. DANH MỤC NỔI BẬT */}
      <section className="band-muted py-5">
        <Container>
          <div className="text-center mb-4">
            <div className="section-eyebrow mb-1">Khám phá nhanh</div>
            <h2 className="section-title fw-bold mb-0">Danh mục sản phẩm</h2>
          </div>
          <CategoryTabs />
        </Container>
      </section>

      <section className="band-muted py-5" aria-label="Khám phá phong cách">
        <Container><StyleRoulette /></Container>
      </section>

      <section className="band-surface py-5 border-bottom-subtle" aria-labelledby="mixer-intro">
        <Container>
          <div className="style-preview-section-heading">
            <div><h2 id="mixer-intro">Phối bộ đồ của bạn</h2><p>Chọn một món bất kỳ rồi thử phối với những món đang có trên kệ.</p></div>
            <Link className="style-preview-ghost-button" to="/outfit-mixer">Bắt đầu phối đồ <ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
        </Container>
      </section>

      {/* 4. SẢN PHẨM NỔI BẬT CHIẾN DỊCH */}
      {featuredProducts.length > 0 && (
        <section className="band-surface py-5">
          <Container>
            <SectionHeader
              eyebrow="Đang diễn ra"
              title={`Sản phẩm nổi bật – ${campaign.name}`}
              linkTo={campaign.ctaLink || '/search'}
              accentClass="campaign-section-title"
            />
            <Row>
              {featuredProducts.slice(0, 4).map((productItem) => (
                <Col key={productItem._id} xs={6} md={4} lg={3} className="mb-4">
                  <ProductCard product={productItem} badgeText="HOT" />
                </Col>
              ))}
            </Row>
          </Container>
        </section>
      )}

      {/* 5. SPLIT BANNERS: ĐỒ NAM / ĐỒ NỮ */}
      <section className={featuredProducts.length > 0 ? 'band-muted py-5' : 'band-surface py-5'}>
        <Container>
          <SectionHeader
            eyebrow="Mua theo giới tính"
            title="Trang phục cho mọi ngày"
          />
          <Row className="g-4">
            <Col md={6}>
              <Link to="/men" className="gender-split-card gender-split-men d-flex text-decoration-none overflow-hidden h-100">
                <div className="gender-split-copy d-flex flex-column justify-content-between p-4">
                  <div>
                    <span className="gender-split-eyebrow d-block mb-1">Menswear</span>
                    <h3 className="fw-bold mb-2">Đồ nam</h3>
                    <p className="small mb-0 gender-split-desc">Áo polo, áo thun, hoodie và quần short hằng ngày.</p>
                  </div>
                  <span className="btn btn-light rounded-pill fw-bold px-3 py-2 align-self-start d-inline-flex align-items-center gap-2 gender-split-btn mt-3">
                    <span>Khám phá đồ nam</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </span>
                </div>
                <div className="gender-split-media">
                  <img src={menBanner} alt="Bộ sưu tập Đồ Nam" loading="lazy" className="gender-split-img" />
                </div>
              </Link>
            </Col>
            <Col md={6}>
              <Link to="/women" className="gender-split-card gender-split-women d-flex text-decoration-none overflow-hidden h-100">
                <div className="gender-split-copy d-flex flex-column justify-content-between p-4">
                  <div>
                    <span className="gender-split-eyebrow d-block mb-1">Womenswear</span>
                    <h3 className="fw-bold mb-2">Đồ nữ</h3>
                    <p className="small mb-0 gender-split-desc">Thiết kế gọn gàng, năng động và dễ phối đồ mỗi ngày.</p>
                  </div>
                  <span className="btn btn-dark rounded-pill fw-bold px-3 py-2 align-self-start d-inline-flex align-items-center gap-2 gender-split-btn mt-3">
                    <span>Khám phá đồ nữ</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </span>
                </div>
                <div className="gender-split-media">
                  <img src={womenBanner} alt="Bộ sưu tập Đồ Nữ" loading="lazy" className="gender-split-img" />
                </div>
              </Link>
            </Col>
          </Row>
        </Container>
      </section>

      {/* 6. SẢN PHẨM MỚI */}
      <section className={featuredProducts.length > 0 ? 'band-surface py-5' : 'band-muted py-5'}>
        <Container>
          <SectionHeader
            eyebrow="Vừa lên kệ"
            title="Sản phẩm mới về"
            linkTo="/search?sort=newest"
          />
          <Row>
            {renderProductList(newArrivals, 'MỚI')}
          </Row>
        </Container>
      </section>

      {/* 7. KHUYẾN MÃI HOT */}
      {saleProducts.length > 0 && (
        <section className="band-muted py-5 border-top-subtle">
          <Container>
            <div className="sale-header-banner p-4 mb-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div className="d-flex align-items-center gap-3">
                <span className="sale-header-icon">
                  <Flame size={24} aria-hidden="true" />
                </span>
                <div>
                  <div className="small text-uppercase fw-bold opacity-75">Ưu đãi đang diễn ra</div>
                  <h2 className="fw-bold mb-0 h3">
                    Khuyến mãi hot {maxDiscount > 0 ? `– Giảm đến ${maxDiscount}%` : ''}
                  </h2>
                </div>
              </div>
              <Link to="/search?sale=true" className="btn btn-light rounded-pill fw-bold px-4 d-inline-flex align-items-center gap-2">
                <span>Xem ưu đãi</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <Row>
              {renderProductList(saleProducts)}
            </Row>
          </Container>
        </section>
      )}

      {/* 8. BỘ SƯU TẬP THEO NHU CẦU (flat solid bordered cards, zero gradients) */}
      <section className="band-surface py-5 border-top-subtle">
        <Container>
          <SectionHeader
            eyebrow="Gợi ý phối đồ"
            title="Chọn đồ theo phong cách sống"
            linkTo="/search"
            linkLabel="Tất cả sản phẩm"
          />
          <Row className="g-3">
            {STYLE_COLLECTIONS.map((col) => {
              const Icon = col.icon;
              return (
                <Col key={col.key} xs={6} lg={3}>
                  <Link
                    to={col.to}
                    className="collection-card d-flex flex-column justify-content-between h-100 text-decoration-none p-4"
                  >
                    <div className="d-flex justify-content-between align-items-start gap-2 mb-4">
                      <span className="collection-tag">{col.tag}</span>
                      <span className="collection-icon flex-shrink-0">
                        <Icon size={19} aria-hidden="true" />
                      </span>
                    </div>
                    <div>
                      <h3 className="h6 fw-bold mb-1">{col.title}</h3>
                      <p className="small text-muted mb-3">{col.subtitle}</p>
                      <span className="collection-link small fw-semibold d-inline-flex align-items-center gap-1">
                        Khám phá <ArrowRight size={14} aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                </Col>
              );
            })}
          </Row>
        </Container>
      </section>

      {/* 9. BANNER SIÊU SALE */}
      <section className="band-muted py-5">
        <Container>
          <Link to="/search?sale=true" title="Xem tất cả sản phẩm khuyến mãi" className="text-decoration-none d-block">
            <div className="promo-banner position-relative overflow-hidden">
              <Image src={promoBanner} fluid className="promo-banner-img w-100" alt="Siêu sale tại LEMON FASHION" />
              <div className="promo-banner-overlay d-flex align-items-center p-3 p-md-4">
                <div className="promo-banner-panel text-white">
                  <span className="campaign-badge mb-2">
                    <Tag size={13} aria-hidden="true" />
                    <span>Ưu đãi mùa này</span>
                  </span>
                  <h2 className="fw-bold display-6 mb-2">SIÊU SALE</h2>
                  <p className="fs-6 mb-4 opacity-90">
                    {maxDiscount > 0
                      ? `Giảm giá lên đến ${maxDiscount}% cho các sản phẩm đang khuyến mãi tại LEMON FASHION.`
                      : 'Khám phá loạt ưu đãi hấp dẫn đang có mặt tại LEMON FASHION.'}
                  </p>
                  <span className="btn btn-light fw-bold px-4 rounded-pill d-inline-flex align-items-center gap-2">
                    Xem ưu đãi <ArrowRight size={15} aria-hidden="true" />
                  </span>
                </div>
              </div>
            </div>
          </Link>
        </Container>
      </section>

      {/* 10. HƯỚNG DẪN CHỌN SIZE + THÀNH VIÊN */}
      <section className="band-surface py-5">
        <Container>
          <Row className="g-4">
            <Col lg={7}>
              <div className="feature-callout-card feature-callout-primary p-4 p-md-5 h-100 d-flex flex-column justify-content-between">
                <div>
                  <span className="feature-callout-icon mb-3">
                    <Ruler size={22} aria-hidden="true" />
                  </span>
                  <h3 className="fw-bold mb-2">Chưa chắc chắn về size?</h3>
                  <p className="opacity-90 mb-4" style={{ maxWidth: '460px' }}>
                    Đối chiếu chiều cao & cân nặng theo bảng size chuẩn phom người Việt để chọn vừa vặn ngay từ lần đặt đầu tiên.
                  </p>
                </div>
                <div>
                  <Button
                    variant="light"
                    className="fw-bold px-4 py-2 rounded-pill d-inline-flex align-items-center gap-2"
                    as={Link}
                    to="/size-guide"
                  >
                    <span>Xem bảng hướng dẫn size</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </Col>
            <Col lg={5}>
              <div className="feature-callout-card feature-callout-neutral p-4 p-md-5 h-100 d-flex flex-column justify-content-between">
                <div>
                  <span className="section-eyebrow mb-2 d-inline-block">Thành viên Lemon</span>
                  <h3 className="fw-bold mb-2">Mua sắm nhanh & tiện hơn</h3>
                  <p className="text-muted mb-4">
                    Lưu sản phẩm yêu thích, nhận thông báo khi hàng về lại, theo dõi đơn hàng và áp mã giảm giá dễ dàng.
                  </p>
                </div>
                <div className="d-flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    className="fw-bold px-4 py-2 rounded-pill"
                    as={Link}
                    to="/login?tab=register"
                  >
                    Đăng ký ngay
                  </Button>
                  <Button
                    variant="outline-secondary"
                    className="fw-semibold px-4 py-2 rounded-pill"
                    as={Link}
                    to="/search"
                  >
                    Dạo cửa hàng
                  </Button>
                </div>
              </div>
            </Col>
          </Row>
        </Container>
      </section>
    </div>
  );
}

export default HomePage;
