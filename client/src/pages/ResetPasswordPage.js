import React, { useState } from 'react';
import { Container, Row, Col, Card, Form, Button, Alert, Spinner } from 'react-bootstrap';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 6) {
      setError('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api.post('/auth/reset-password', { token, password });
      setSuccess(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể đặt lại mật khẩu.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Container className="my-5">
      <Row className="justify-content-center">
        <Col xs={12} md={7} lg={5}>
          <Card className="shadow-sm border-0">
            <Card.Body className="p-4">
              <h3 className="mb-3">Đặt lại mật khẩu</h3>
              {!token && <Alert variant="danger">Liên kết đặt lại mật khẩu không hợp lệ.</Alert>}
              {error && <Alert variant="danger">{error}</Alert>}
              {success ? (
                <>
                  <Alert variant="success">Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.</Alert>
                  <Button as={Link} to="/login" variant="dark" className="w-100">
                    Đăng nhập
                  </Button>
                </>
              ) : (
                <Form onSubmit={handleSubmit}>
                  <Form.Group className="mb-3" controlId="reset-password">
                    <Form.Label>Mật khẩu mới</Form.Label>
                    <Form.Control
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={6}
                      required
                    />
                  </Form.Group>
                  <Form.Group className="mb-3" controlId="reset-confirm-password">
                    <Form.Label>Xác nhận mật khẩu mới</Form.Label>
                    <Form.Control
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      minLength={6}
                      required
                    />
                  </Form.Group>
                  <Button variant="dark" type="submit" className="w-100" disabled={loading || !token}>
                    {loading ? <Spinner as="span" animation="border" size="sm" /> : 'Đặt lại mật khẩu'}
                  </Button>
                </Form>
              )}
              <div className="text-center mt-3">
                <Link to="/login" className="small">Quay lại đăng nhập</Link>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}
