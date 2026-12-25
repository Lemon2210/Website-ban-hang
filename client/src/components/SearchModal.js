import React, { useState, useEffect } from 'react';
import { Modal, InputGroup, Form, Button, Row, Col, Card, Spinner } from 'react-bootstrap';
import { Search, X } from 'react-bootstrap-icons';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';

function SearchModal({ show, onHide }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [results, setResults] = useState([]);
  const [total, setTotal] = useState(0);
  const [suggestions, setSuggestions] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [searchHistory, setSearchHistory] = useState([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const navigate = useNavigate();

  useEffect(() => {
    if (!show) return;
    const history = JSON.parse(localStorage.getItem('searchHistory')) || [];
    setSearchHistory(history);
    setSearchTerm('');
    setResults([]);
    setTotal(0);
    setSuggestions([]);
    setActiveIndex(-1);
  }, [show]);

  useEffect(() => {
    if (!show) return undefined;
    const term = searchTerm.trim();
    if (!term) {
      setResults([]);
      setTotal(0);
      setSuggestions([]);
      setLoadingProducts(false);
      return undefined;
    }
    let cancelled = false;
    setLoadingProducts(true);
    const timer = setTimeout(async () => {
      try {
        const [prodRes, sugRes] = await Promise.all([
          api.get('/products', { params: { q: term, page: 1, limit: 8 } }),
          api.get('/products/suggestions', { params: { q: term } }).catch(() => ({ data: [] })),
        ]);
        if (cancelled) return;
        const payload = prodRes.data;
        setResults(Array.isArray(payload) ? payload : (payload.products || []));
        setTotal(Array.isArray(payload) ? payload.length : (payload.total || 0));
        setSuggestions(Array.isArray(sugRes.data) ? sugRes.data : []);
      } catch (error) {
        if (!cancelled) {
          setResults([]);
          setTotal(0);
          setSuggestions([]);
        }
      } finally {
        if (!cancelled) setLoadingProducts(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchTerm, show]);

  const visibleProducts = results;

  useEffect(() => {
    setActiveIndex(-1);
  }, [searchTerm]);

  const handleSearchSubmit = (e) => {
    e?.preventDefault();
    if (!searchTerm.trim()) return;

    let newHistory = [searchTerm, ...searchHistory.filter((h) => h !== searchTerm)];
    if (newHistory.length > 5) newHistory = newHistory.slice(0, 5);
    setSearchHistory(newHistory);
    localStorage.setItem('searchHistory', JSON.stringify(newHistory));

    navigate(`/search?q=${encodeURIComponent(searchTerm)}`);
    onHide();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown' && visibleProducts.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % visibleProducts.length);
    } else if (e.key === 'ArrowUp' && visibleProducts.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? visibleProducts.length - 1 : prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && visibleProducts[activeIndex]) {
        navigate(`/product/${visibleProducts[activeIndex]._id}`);
        onHide();
      } else {
        handleSearchSubmit(e);
      }
    }
  };

  const removeHistoryItem = (e, term) => {
    e.stopPropagation();
    const newHistory = searchHistory.filter((h) => h !== term);
    setSearchHistory(newHistory);
    localStorage.setItem('searchHistory', JSON.stringify(newHistory));
  };

  return (
    <Modal show={show} onHide={onHide} size="lg" centered className="search-modal">
      <Modal.Header className="border-bottom-0 pb-0">
        <InputGroup className="mb-2">
          <InputGroup.Text className="bg-white border-0 ps-0">
            <Search size={20} aria-hidden="true" />
          </InputGroup.Text>
          <Form.Control
            placeholder="Tìm kiếm sản phẩm..."
            aria-label="Tìm kiếm sản phẩm"
            className="border-0 shadow-none fs-5 ps-2"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={handleKeyDown}
            autoFocus
          />
          <Button
            variant="link"
            className="text-dark text-decoration-none pe-0"
            onClick={onHide}
            aria-label="Đóng tìm kiếm"
          >
            <X size={28} aria-hidden="true" />
          </Button>
        </InputGroup>
      </Modal.Header>

      <Modal.Body className="pt-0 pb-4 px-4">
        <hr className="mt-0 mb-4" />

        {!searchTerm && (
          <div>
            <h6 className="text-muted mb-3 small fw-bold">LỊCH SỬ TÌM KIẾM</h6>
            <div className="d-flex flex-wrap gap-2">
              {searchHistory.length === 0 && <p className="text-muted small">Chưa có lịch sử tìm kiếm.</p>}
              {searchHistory.map((term, index) => (
                <div key={index} className="d-inline-flex align-items-center rounded-pill border bg-light">
                  <Button
                    variant="link"
                    className="text-dark text-decoration-none rounded-pill px-3 py-1"
                    style={{ fontSize: '0.9rem' }}
                    onClick={() => setSearchTerm(term)}
                  >
                    {term}
                  </Button>
                  <Button
                    variant="link"
                    className="text-muted p-1 me-1"
                    onClick={(e) => removeHistoryItem(e, term)}
                    aria-label={`Xóa lịch sử tìm kiếm ${term}`}
                  >
                    <X size={14} aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {searchTerm && (
          <div>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="text-muted mb-0 small fw-bold">KẾT QUẢ TÌM KIẾM</h6>
              {!loadingProducts && (
                <span className="small text-muted">
                  {total} kết quả
                </span>
              )}
            </div>

            {suggestions.length > 0 && (
              <div className="d-flex flex-wrap gap-2 mb-3">
                {suggestions.map((label) => (
                  <Button
                    key={label}
                    variant="outline-secondary"
                    size="sm"
                    className="rounded-pill"
                    onClick={() => setSearchTerm(label)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            )}

            {loadingProducts ? (
              <div className="text-center text-muted py-4">
                <Spinner animation="border" size="sm" className="me-2" />
                Đang tải sản phẩm...
              </div>
            ) : visibleProducts.length === 0 ? (
              <p className="text-center text-muted py-4">Không tìm thấy sản phẩm nào phù hợp.</p>
            ) : (
              <>
                <Row className="g-3" role="listbox" aria-label="Kết quả tìm kiếm">
                  {visibleProducts.map((product, index) => (
                    <Col xs={6} md={3} key={product._id}>
                      <Link
                        to={`/product/${product._id}`}
                        onClick={onHide}
                        className="text-decoration-none text-dark d-block rounded"
                        style={activeIndex === index ? { outline: '2px solid var(--brand-accent)', outlineOffset: '2px' } : undefined}
                        role="option"
                        aria-selected={activeIndex === index}
                        onMouseEnter={() => setActiveIndex(index)}
                      >
                        <Card className="border-0 h-100">
                          <div className="position-relative bg-light rounded overflow-hidden" style={{ paddingTop: '125%' }}>
                            <Card.Img
                              src={product.imageUrl || product.image || 'https://via.placeholder.com/300x400?text=No+Image'}
                              alt={product.name}
                              variant="top"
                              className="position-absolute top-0 start-0 w-100 h-100"
                              style={{ objectFit: 'cover' }}
                            />
                          </div>
                          <Card.Body className="px-0 py-2">
                            <Card.Title className="text-truncate" style={{ fontSize: '0.9rem' }}>
                              {product.name}
                            </Card.Title>
                            <Card.Text className="fw-bold small mb-0">
                              {(product.price || 0).toLocaleString('vi-VN')}₫
                            </Card.Text>
                          </Card.Body>
                        </Card>
                      </Link>
                    </Col>
                  ))}
                </Row>

                <div className="text-center mt-4">
                  <Button variant="dark" className="rounded-pill px-4" onClick={handleSearchSubmit}>
                    Xem tất cả {total} kết quả "{searchTerm}"
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </Modal.Body>
    </Modal>
  );
}

export default SearchModal;
