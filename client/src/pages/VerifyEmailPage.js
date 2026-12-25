import React, { useEffect, useRef, useState } from 'react';
import { Container, Row, Col, Card, Button, Alert, Spinner } from 'react-bootstrap';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api';

export default function VerifyEmailPage() {
  const { user, updateUser } = useAuth();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState(token ? 'loading' : 'error');
  const [message, setMessage] = useState(token ? '' : 'Thiếu mã xác thực.');
  const requested = useRef(false);

  useEffect(() => {
    if (!token || requested.current) return;
    requested.current = true;
    const verify = async () => {
      try {
        const { data } = await api.post('/auth/verify-email', { token });
        if (user) updateUser({ ...user, emailVerified: true });
        setStatus('success');
        setMessage(data.message);
      } catch (err) {
        setStatus('error');
        setMessage(err.response?.data?.message || 'Không thể xác thực email.');
      }
    };
    verify();
  }, [token, user, updateUser]);

  return (
    <Container className="my-5">
      <Row className="justify-content-center">
        <Col xs={12} md={7} lg={5}>
          <Card className="shadow-sm border-0 text-center">
            <Card.Body className="p-4">
              <h3 className="mb-3">Xác thực email</h3>
              {status === 'loading' && (
                <>
                  <Spinner animation="border" className="mb-3" />
                  <p className="text-muted">Đang xác thực email...</p>
                </>
              )}
              {status === 'success' && <Alert variant="success">{message}</Alert>}
              {status === 'error' && <Alert variant="danger">{message}</Alert>}
              <div className="d-flex justify-content-center gap-2 mt-3">
                <Button as={Link} to="/login" variant="dark">Đăng nhập</Button>
                <Button as={Link} to="/" variant="outline-secondary">Về trang chủ</Button>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
