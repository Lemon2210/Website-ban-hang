import React from 'react';
import { Container, Button } from 'react-bootstrap';
import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <Container className="py-5 text-center" style={{ minHeight: '50vh' }}>
      <h1 className="display-1 fw-bold text-primary mb-3">404</h1>
      <h2 className="fw-bold mb-3">Không tìm thấy trang</h2>
      <p className="text-muted mb-4">
        Đường dẫn bạn truy cập không tồn tại hoặc đã bị thay đổi.
      </p>
      <Button as={Link} to="/" variant="dark" className="rounded-pill px-4">
        Về trang chủ
      </Button>
    </Container>
  );
}
