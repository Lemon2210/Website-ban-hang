import React, { useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  Offcanvas,
  Row,
} from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  FilterX,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import api from '../api';
import ProductCard from './ProductCard';
import { setPageSeo } from '../utils/seo';

const PAGE_SIZE = 12;

const SIZE_OPTIONS = ['S', 'M', 'L', 'XL', 'XXL'];

const COLOR_OPTIONS = [
  { value: 'Black', label: 'Đen' },
  { value: 'White', label: 'Trắng' },
  { value: 'Navy', label: 'Xanh navy' },
  { value: 'Xanh', label: 'Xanh' },
  { value: 'Gray', label: 'Xám' },
  { value: 'Red', label: 'Đỏ' },
];

const SORT_OPTIONS = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'price-asc', label: 'Giá: Thấp đến cao' },
  { value: 'price-desc', label: 'Giá: Cao đến thấp' },
  { value: 'discount-desc', label: 'Giảm giá nhiều nhất' },
  { value: 'name-asc', label: 'Tên A → Z' },
];

const VALID_SORTS = new Set(SORT_OPTIONS.map((item) => item.value));

const getColorLabel = (value) => {
  const found = COLOR_OPTIONS.find((item) => item.value === value);
  return found ? found.label : value;
};

const formatVnd = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return value;
  return `${num.toLocaleString('vi-VN')}₫`;
};

const getPageNumbers = (current, totalPages) => {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = new Set([1, totalPages, current, current - 1, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const result = [];
  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) result.push('...');
    result.push(sorted[i]);
  }
  return result;
};

function ProductSkeletonGrid() {
  return (
    <Row className="g-3 g-md-4" aria-label="Đang tải danh sách sản phẩm" aria-busy="true">
      {[0, 1, 2, 3, 4, 5, 6, 7].map((item) => (
        <Col key={item} xs={6} md={4} lg={3}>
          <Card className="h-100 border-0 overflow-hidden bg-transparent" aria-hidden="true">
            <div className="product-skeleton-img skeleton-shimmer" />
            <Card.Body className="px-2 pt-3 pb-2">
              <div className="skeleton-line skeleton-shimmer mb-2" style={{ width: '85%' }} />
              <div className="skeleton-line skeleton-shimmer mb-2" style={{ width: '55%' }} />
              <div className="skeleton-line skeleton-shimmer" style={{ width: '42%', height: '20px' }} />
            </Card.Body>
          </Card>
        </Col>
      ))}
    </Row>
  );
}

function ProductCatalogView({
  title,
  eyebrow,
  breadcrumbLabel,
  gender = '',
  category = '',
  subCategory = '',
  keyword = '',
  isSale = false,
  initialSort = 'newest',
  emptyFallbackLink = '/search',
  emptyFallbackLabel = 'Xem tất cả sản phẩm',
}) {
  const navigate = useNavigate();
  const normalizedInitialSort = VALID_SORTS.has(initialSort) ? initialSort : 'newest';

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filters, setFilters] = useState({
    sort: normalizedInitialSort,
    size: '',
    color: '',
    minPrice: '',
    maxPrice: '',
  });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  // Reset filters when primary listing route/context changes
  useEffect(() => {
    setPage(1);
    setFilters({
      sort: VALID_SORTS.has(initialSort) ? initialSort : 'newest',
      size: '',
      color: '',
      minPrice: '',
      maxPrice: '',
    });
  }, [gender, category, subCategory, keyword, isSale, initialSort]);

  useEffect(() => {
    setPageSeo({
      title: `${title} – LEMON FASHION`,
      description: `Khám phá ${title.toLowerCase()} tại LEMON FASHION. Lọc nhanh theo kích thước, màu sắc và mức giá.`,
    });
  }, [title]);

  useEffect(() => {
    let active = true;
    const fetchProducts = async () => {
      try {
        setLoading(true);
        setError(null);
        const params = {
          page,
          limit: PAGE_SIZE,
          sort: filters.sort,
        };
        if (gender) params.gender = gender;
        if (category) params.category = category;
        if (subCategory) params.subCategory = subCategory;
        if (keyword.trim()) params.q = keyword.trim();
        if (isSale) params.sale = 'true';
        if (filters.size) params.size = filters.size;
        if (filters.color) params.color = filters.color;
        if (filters.minPrice !== '') params.minPrice = filters.minPrice;
        if (filters.maxPrice !== '') params.maxPrice = filters.maxPrice;

        const { data } = await api.get('/products', { params });
        if (!active) return;
        if (Array.isArray(data)) {
          setProducts(data);
          setTotal(data.length);
          setTotalPages(1);
        } else {
          setProducts(Array.isArray(data.products) ? data.products : []);
          setTotal(Number(data.total) || 0);
          setTotalPages(Math.max(1, Number(data.totalPages) || 1));
        }
      } catch (err) {
        if (!active) return;
        setError('Không thể tải danh sách sản phẩm. Vui lòng kiểm tra kết nối và thử lại.');
        setProducts([]);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchProducts();
    return () => {
      active = false;
    };
  }, [gender, category, subCategory, keyword, isSale, filters, page, reloadKey]);

  const updateFilter = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
    setPage(1);
  };

  const clearFilters = () => {
    setFilters({
      sort: 'newest',
      size: '',
      color: '',
      minPrice: '',
      maxPrice: '',
    });
    setPage(1);
  };

  const handlePageChange = (nextPage) => {
    setPage(nextPage);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const activeChips = useMemo(() => {
    const chips = [];
    if (filters.size) {
      chips.push({ key: 'size', label: `Size: ${filters.size}`, onRemove: () => updateFilter('size', '') });
    }
    if (filters.color) {
      chips.push({
        key: 'color',
        label: `Màu: ${getColorLabel(filters.color)}`,
        onRemove: () => updateFilter('color', ''),
      });
    }
    if (filters.minPrice !== '') {
      chips.push({
        key: 'minPrice',
        label: `Từ: ${formatVnd(filters.minPrice)}`,
        onRemove: () => updateFilter('minPrice', ''),
      });
    }
    if (filters.maxPrice !== '') {
      chips.push({
        key: 'maxPrice',
        label: `Đến: ${formatVnd(filters.maxPrice)}`,
        onRemove: () => updateFilter('maxPrice', ''),
      });
    }
    return chips;
  }, [filters.size, filters.color, filters.minPrice, filters.maxPrice]);

  const activeFilterCount = activeChips.length;
  const hasAnyFilterOrSort = activeFilterCount > 0 || filters.sort !== 'newest';
  const invalidPriceRange =
    filters.minPrice !== '' &&
    filters.maxPrice !== '' &&
    Number(filters.minPrice) > Number(filters.maxPrice);

  const renderFilterFields = (idPrefix) => (
    <>
      <Form.Group controlId={`${idPrefix}-size`}>
        <Form.Label className="catalog-filter-label">Kích thước</Form.Label>
        <Form.Select
          size="sm"
          value={filters.size}
          onChange={(e) => updateFilter('size', e.target.value)}
        >
          <option value="">Tất cả size</option>
          {SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>{size}</option>
          ))}
        </Form.Select>
      </Form.Group>

      <Form.Group controlId={`${idPrefix}-color`}>
        <Form.Label className="catalog-filter-label">Màu sắc</Form.Label>
        <Form.Select
          size="sm"
          value={filters.color}
          onChange={(e) => updateFilter('color', e.target.value)}
        >
          <option value="">Tất cả màu</option>
          {COLOR_OPTIONS.map((color) => (
            <option key={color.value} value={color.value}>{color.label}</option>
          ))}
        </Form.Select>
      </Form.Group>

      <Form.Group controlId={`${idPrefix}-min-price`}>
        <Form.Label className="catalog-filter-label">Giá từ (₫)</Form.Label>
        <Form.Control
          size="sm"
          type="number"
          min="0"
          step="10000"
          placeholder="0"
          value={filters.minPrice}
          onChange={(e) => updateFilter('minPrice', e.target.value)}
          isInvalid={invalidPriceRange}
        />
      </Form.Group>

      <Form.Group controlId={`${idPrefix}-max-price`}>
        <Form.Label className="catalog-filter-label">Giá đến (₫)</Form.Label>
        <Form.Control
          size="sm"
          type="number"
          min="0"
          step="10000"
          placeholder="Không giới hạn"
          value={filters.maxPrice}
          onChange={(e) => updateFilter('maxPrice', e.target.value)}
          isInvalid={invalidPriceRange}
        />
      </Form.Group>
    </>
  );

  const pageNumbers = getPageNumbers(page, totalPages);

  return (
    <section className="catalog-page pb-4">
      <Breadcrumb className="catalog-breadcrumb mb-3 small">
        <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/' }}>
          Trang chủ
        </Breadcrumb.Item>
        <Breadcrumb.Item active>{breadcrumbLabel || title}</Breadcrumb.Item>
      </Breadcrumb>

      {/* Header */}
      <div className="catalog-header mb-4 pb-3 border-bottom">
        {eyebrow && <div className="section-eyebrow mb-1">{eyebrow}</div>}
        <div className="d-flex flex-wrap align-items-baseline justify-content-between gap-2">
          <h1 className="section-title fw-bold mb-0 catalog-title">{title}</h1>
          {!loading && !error && (
            <span className="catalog-count-pill small fw-semibold">
              {total} sản phẩm
            </span>
          )}
        </div>
      </div>

      {/* Desktop Filter Toolbar */}
      <div className="catalog-toolbar d-none d-lg-block p-3 mb-3">
        <div className="catalog-toolbar-grid align-items-end">
          {renderFilterFields('desktop')}

          <Form.Group controlId="desktop-sort">
            <Form.Label className="catalog-filter-label">Sắp xếp</Form.Label>
            <Form.Select
              size="sm"
              value={filters.sort}
              onChange={(e) => updateFilter('sort', e.target.value)}
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </Form.Select>
          </Form.Group>

          <Button
            variant="outline-secondary"
            size="sm"
            className="catalog-reset-btn w-100 d-inline-flex align-items-center justify-content-center gap-1"
            onClick={clearFilters}
            disabled={!hasAnyFilterOrSort}
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Đặt lại</span>
          </Button>
        </div>

        {invalidPriceRange && (
          <p className="small text-danger mb-0 mt-2">
            Giá từ đang lớn hơn Giá đến. Vui lòng kiểm tra lại khoảng giá.
          </p>
        )}
      </div>

      {/* Mobile / Tablet Compact Toolbar */}
      <div className="catalog-mobile-bar d-flex d-lg-none align-items-center gap-2 mb-3">
        <Button
          variant="outline-secondary"
          size="sm"
          className="catalog-mobile-filter-btn d-inline-flex align-items-center gap-2 flex-shrink-0 rounded-pill px-3"
          onClick={() => setShowMobileFilters(true)}
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
          <span>Bộ lọc</span>
          {activeFilterCount > 0 && (
            <Badge pill bg="primary">{activeFilterCount}</Badge>
          )}
        </Button>

        <Form.Select
          size="sm"
          aria-label="Sắp xếp sản phẩm"
          value={filters.sort}
          onChange={(e) => updateFilter('sort', e.target.value)}
          className="flex-grow-1 min-w-0 rounded-pill"
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </Form.Select>
      </div>

      {/* Active filter chips */}
      {activeChips.length > 0 && (
        <div className="d-flex flex-wrap align-items-center gap-2 mb-4" aria-label="Bộ lọc đang áp dụng">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className="catalog-chip d-inline-flex align-items-center gap-1 rounded-pill"
              onClick={chip.onRemove}
              aria-label={`Bỏ lọc ${chip.label}`}
            >
              <span>{chip.label}</span>
              <X size={13} aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            className="btn btn-link btn-sm p-0 ms-1 text-decoration-none fw-semibold"
            onClick={clearFilters}
          >
            Xóa tất cả
          </button>
        </div>
      )}

      {/* Main Content States */}
      {loading ? (
        <ProductSkeletonGrid />
      ) : error ? (
        <div className="catalog-state-panel text-center p-4 p-md-5" role="alert">
          <span className="catalog-state-icon catalog-state-icon-error mb-3">
            <AlertCircle size={28} aria-hidden="true" />
          </span>
          <h2 className="h5 fw-bold mb-2">Không tải được sản phẩm</h2>
          <p className="text-muted mb-4">{error}</p>
          <div className="d-flex flex-wrap justify-content-center gap-2">
            <Button
              variant="primary"
              className="rounded-pill px-4 fw-semibold d-inline-flex align-items-center gap-2"
              onClick={() => setReloadKey((k) => k + 1)}
            >
              <RotateCcw size={15} aria-hidden="true" />
              <span>Thử lại</span>
            </Button>
            <Button
              variant="outline-secondary"
              className="rounded-pill px-4"
              onClick={() => navigate('/')}
            >
              Về trang chủ
            </Button>
          </div>
        </div>
      ) : products.length === 0 ? (
        <div className="catalog-state-panel text-center p-4 p-md-5">
          <span className="catalog-state-icon mb-3">
            <FilterX size={28} aria-hidden="true" />
          </span>
          <h2 className="h5 fw-bold mb-2">Chưa có sản phẩm phù hợp</h2>
          <p className="text-muted mb-4 mx-auto" style={{ maxWidth: '440px' }}>
            {activeFilterCount > 0
              ? 'Không tìm thấy sản phẩm khớp với bộ lọc hiện tại. Hãy thử bỏ bớt điều kiện lọc.'
              : keyword
                ? `Không tìm thấy kết quả nào cho "${keyword}". Bạn có thể thử từ khóa ngắn hơn.`
                : 'Danh mục này hiện chưa có sản phẩm nào.'}
          </p>
          <div className="d-flex flex-wrap justify-content-center gap-2">
            {activeFilterCount > 0 && (
              <Button
                variant="primary"
                className="rounded-pill px-4 fw-semibold"
                onClick={clearFilters}
              >
                Xóa bộ lọc
              </Button>
            )}
            <Link
              to={emptyFallbackLink}
              className="btn btn-outline-secondary rounded-pill px-4 fw-semibold"
            >
              {emptyFallbackLabel}
            </Link>
          </div>
        </div>
      ) : (
        <>
          <Row className="g-3 g-md-4">
            {products.map((product) => (
              <Col key={product._id} xs={6} md={4} lg={3}>
                <ProductCard
                  product={product}
                  badgeText={filters.sort === 'newest' && !product.discount ? 'MỚI' : undefined}
                />
              </Col>
            ))}
          </Row>

          {totalPages > 1 && (
            <nav
              className="catalog-pagination d-flex flex-wrap justify-content-center align-items-center gap-2 mt-5"
              aria-label="Phân trang sản phẩm"
            >
              <Button
                variant="outline-secondary"
                size="sm"
                className="rounded-pill px-3 d-inline-flex align-items-center gap-1"
                disabled={page <= 1}
                onClick={() => handlePageChange(Math.max(1, page - 1))}
              >
                <ChevronLeft size={15} aria-hidden="true" />
                <span>Trước</span>
              </Button>

              {pageNumbers.map((item, idx) =>
                item === '...' ? (
                  <span key={`ellipsis-${idx}`} className="px-1 text-muted small" aria-hidden="true">
                    …
                  </span>
                ) : (
                  <Button
                    key={item}
                    variant={item === page ? 'primary' : 'outline-secondary'}
                    size="sm"
                    className="catalog-page-btn rounded-circle fw-semibold"
                    aria-current={item === page ? 'page' : undefined}
                    onClick={() => handlePageChange(item)}
                  >
                    {item}
                  </Button>
                )
              )}

              <Button
                variant="outline-secondary"
                size="sm"
                className="rounded-pill px-3 d-inline-flex align-items-center gap-1"
                disabled={page >= totalPages}
                onClick={() => handlePageChange(Math.min(totalPages, page + 1))}
              >
                <span>Sau</span>
                <ChevronRight size={15} aria-hidden="true" />
              </Button>
            </nav>
          )}
        </>
      )}

      {/* Mobile Filter Drawer */}
      <Offcanvas
        show={showMobileFilters}
        onHide={() => setShowMobileFilters(false)}
        placement="end"
        className="catalog-filter-drawer"
      >
        <Offcanvas.Header closeButton>
          <Offcanvas.Title className="fw-bold fs-5 d-flex align-items-center gap-2">
            <SlidersHorizontal size={18} aria-hidden="true" />
            <span>Bộ lọc sản phẩm</span>
          </Offcanvas.Title>
        </Offcanvas.Header>
        <Offcanvas.Body className="d-flex flex-column gap-3">
          {renderFilterFields('mobile')}
          {invalidPriceRange && (
            <p className="small text-danger mb-0">
              Giá từ đang lớn hơn Giá đến. Vui lòng kiểm tra lại khoảng giá.
            </p>
          )}
          <div className="mt-auto pt-3 border-top d-grid gap-2">
            <Button
              variant="primary"
              className="rounded-pill fw-semibold"
              onClick={() => setShowMobileFilters(false)}
            >
              Xem {loading ? '...' : `${total} sản phẩm`}
            </Button>
            <Button
              variant="outline-secondary"
              className="rounded-pill"
              onClick={clearFilters}
              disabled={!hasAnyFilterOrSort}
            >
              Đặt lại bộ lọc
            </Button>
          </div>
        </Offcanvas.Body>
      </Offcanvas>
    </section>
  );
}

export default ProductCatalogView;
