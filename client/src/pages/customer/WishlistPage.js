import React from 'react';
import { Container, Row, Col, Button } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import ProductCard from '../../components/ProductCard';

export default function WishlistPage() {
  const { wishlist } = useAuth();

  return (
    <Container className="py-5">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <h2 className="mb-0">Sản phẩm yêu thích</h2>
        {wishlist.length > 0 && (
          <span className="text-muted">{wishlist.length} sản phẩm</span>
        )}
      </div>

      {wishlist.length === 0 ? (
        <div className="text-center bg-light rounded py-5">
          <p className="text-muted mb-3">Bạn chưa lưu sản phẩm yêu thích nào.</p>
          <Button as={Link} to="/" variant="dark">Khám phá sản phẩm</Button>
        </div>
      ) : (
        <Row className="g-4">
          {wishlist.map((product) => (
            <Col key={product._id} xs={6} md={4} lg={3}>
              <ProductCard product={product} />
            </Col>
          ))}
        </Row>
      )}
    </Container>
  );
}
