import React, { useState, useEffect } from 'react';
import { Container, Form, Button, Card, Spinner, Badge, Row, Col, Alert } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../api';
import { toast } from 'sonner';
import { useConfirm } from '../../components/ConfirmDialog';

const EMPTY_ADDRESS = {
  label: '',
  fullName: '',
  phone: '',
  address: '',
  city: '',
};

export default function ProfilePage() {
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { user, updateUser, logout } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [devVerifyUrl, setDevVerifyUrl] = useState('');
  const [exporting, setExporting] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState('');
  const [deleting, setDeleting] = useState(false);

  const [addresses, setAddresses] = useState([]);
  const [loadingAddresses, setLoadingAddresses] = useState(true);
  const [savingAddress, setSavingAddress] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [addressForm, setAddressForm] = useState(EMPTY_ADDRESS);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const fetchAddresses = async () => {
      try {
        setLoadingAddresses(true);
        const config = { headers: { Authorization: `Bearer ${user.token}` } };
        const { data } = await api.get('/auth/addresses', config);
        setAddresses(Array.isArray(data) ? data : []);
      } catch (err) {
        toast.error('Không thể tải sổ địa chỉ.');
      } finally {
        setLoadingAddresses(false);
      }
    };
    fetchAddresses();
  }, [user]);

  const submitHandler = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Họ tên không được để trống.');
      return;
    }
    if (password && password.length < 6) {
      toast.error('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (password && !user?.isGoogleAccount && !currentPassword) {
      toast.error('Vui lòng nhập mật khẩu hiện tại để đổi mật khẩu.');
      return;
    }
    if (password !== confirmPassword) {
      toast.error('Mật khẩu xác nhận không khớp!');
      return;
    }

    try {
      setLoading(true);
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const payload = { name };
      if (password) {
        payload.password = password;
        payload.currentPassword = currentPassword;
      }
      const { data } = await api.put('/auth/profile', payload, config);
      updateUser(data);
      setCurrentPassword('');
      setPassword('');
      setConfirmPassword('');
      toast.success('Cập nhật thông tin thành công!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi cập nhật.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    try {
      setResending(true);
      setDevVerifyUrl('');
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const { data } = await api.post('/auth/resend-verification', {}, config);
      toast.success(data.message);
      if (data.devVerifyUrl) setDevVerifyUrl(data.devVerifyUrl);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể gửi lại email xác thực.');
    } finally {
      setResending(false);
    }
  };

  const handleExportData = async () => {
    try {
      setExporting(true);
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const { data } = await api.get('/auth/export', config);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'lemon-fashion-data.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success('Đã xuất dữ liệu cá nhân.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xuất dữ liệu.');
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    if (!(await confirm('Bạn có chắc chắn muốn xóa tài khoản? Hành động này không thể hoàn tác.'))) {
      return;
    }
    if (!user?.isGoogleAccount && !deletePassword) {
      toast.error('Vui lòng nhập mật khẩu để xác nhận.');
      return;
    }
    if (user?.isGoogleAccount && !deleteConfirmEmail.trim()) {
      toast.error('Vui lòng nhập email để xác nhận.');
      return;
    }
    try {
      setDeleting(true);
      const config = {
        headers: { Authorization: `Bearer ${user.token}` },
        data: user?.isGoogleAccount
          ? { confirmEmail: deleteConfirmEmail.trim() }
          : { password: deletePassword },
      };
      await api.delete('/auth/account', config);
      toast.success('Tài khoản đã được xóa.');
      logout();
      navigate('/');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa tài khoản.');
    } finally {
      setDeleting(false);
    }
  };

  const handleAddressChange = (e) => {
    const { name: field, value } = e.target;
    setAddressForm((prev) => ({ ...prev, [field]: value }));
  };

  const resetAddressForm = () => {
    setAddressForm(EMPTY_ADDRESS);
    setEditingAddressId(null);
  };

  const handleAddressSubmit = async (e) => {
    e.preventDefault();
    try {
      setSavingAddress(true);
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const { data } = editingAddressId
        ? await api.put(`/auth/addresses/${editingAddressId}`, addressForm, config)
        : await api.post('/auth/addresses', addressForm, config);
      setAddresses(data);
      toast.success(editingAddressId ? 'Đã cập nhật địa chỉ.' : 'Đã thêm địa chỉ.');
      resetAddressForm();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể lưu địa chỉ.');
    } finally {
      setSavingAddress(false);
    }
  };

  const handleEditAddress = (address) => {
    setEditingAddressId(address._id);
    setAddressForm({
      label: address.label || '',
      fullName: address.fullName || '',
      phone: address.phone || '',
      address: address.address || '',
      city: address.city || '',
    });
  };

  const handleDeleteAddress = async (addressId) => {
    if (!(await confirm('Bạn có chắc muốn xóa địa chỉ này?'))) return;
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const { data } = await api.delete(`/auth/addresses/${addressId}`, config);
      setAddresses(data);
      if (editingAddressId === addressId) resetAddressForm();
      toast.success('Đã xóa địa chỉ.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa địa chỉ.');
    }
  };

  const handleSetDefaultAddress = async (addressId) => {
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const { data } = await api.put(`/auth/addresses/${addressId}`, { isDefault: true }, config);
      setAddresses(data);
      toast.success('Đã đặt làm địa chỉ mặc định.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể cập nhật địa chỉ mặc định.');
    }
  };

  return (
    <Container className="py-5">
      <Card className="mx-auto mb-4 shadow-sm border-0" style={{ maxWidth: '720px' }}>
        <Card.Header className="bg-white py-3"><h4 className="mb-0">Thông tin Tài khoản</h4></Card.Header>
        <Card.Body>
          <Form onSubmit={submitHandler}>
            <Form.Group className="mb-3" controlId="name">
              <Form.Label>Họ tên</Form.Label>
              <Form.Control
                type="text"
                placeholder="Nhập họ tên"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="email">
              <Form.Label className="d-flex align-items-center gap-2">
                Email
                {user?.emailVerified !== false ? (
                  <Badge bg="success">Đã xác thực</Badge>
                ) : (
                  <Badge bg="warning" text="dark">Chưa xác thực</Badge>
                )}
              </Form.Label>
              <Form.Control
                type="email"
                placeholder="Nhập email"
                value={email}
                disabled
              />
              <Form.Text className="text-muted">Bạn không thể thay đổi email.</Form.Text>
              {user?.emailVerified === false && (
                <div className="mt-2">
                  <Button
                    variant="outline-warning"
                    size="sm"
                    type="button"
                    onClick={handleResendVerification}
                    disabled={resending}
                  >
                    {resending ? <Spinner as="span" animation="border" size="sm" /> : 'Gửi lại email xác thực'}
                  </Button>
                </div>
              )}
              {devVerifyUrl && (
                <Alert variant="warning" className="small mt-2 mb-0">
                  Môi trường phát triển: <a href={devVerifyUrl}>xác thực email ngay</a>
                </Alert>
              )}
            </Form.Group>

            <hr />
            <h6 className="mb-3">Đổi mật khẩu (Bỏ trống nếu không đổi)</h6>

            <Form.Group className="mb-3" controlId="currentPassword">
              <Form.Label>Mật khẩu hiện tại</Form.Label>
              <Form.Control
                type="password"
                placeholder="Nhập mật khẩu hiện tại"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="password">
              <Form.Label>Mật khẩu mới</Form.Label>
              <Form.Control
                type="password"
                placeholder="Nhập mật khẩu mới"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="confirmPassword">
              <Form.Label>Xác nhận mật khẩu</Form.Label>
              <Form.Control
                type="password"
                placeholder="Nhập lại mật khẩu mới"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength={6}
              />
            </Form.Group>

            <Button variant="dark" type="submit" className="w-100" disabled={loading}>
              {loading ? <Spinner as="span" animation="border" size="sm" /> : 'Cập nhật'}
            </Button>
            <div className="text-center mt-3">
              <Link to="/wishlist" className="small">Xem sản phẩm yêu thích của tôi</Link>
            </div>
          </Form>
        </Card.Body>
      </Card>

      <Card className="mx-auto mb-4 shadow-sm border-0" style={{ maxWidth: '720px' }}>
        <Card.Header className="bg-white py-3"><h4 className="mb-0">Dữ liệu &amp; quyền riêng tư</h4></Card.Header>
        <Card.Body>
          <div className="d-flex justify-content-between align-items-center gap-3 flex-wrap mb-4">
            <div>
              <div className="fw-semibold">Xuất dữ liệu cá nhân</div>
              <div className="small text-muted">Tải toàn bộ thông tin tài khoản, đơn hàng, đánh giá dưới dạng JSON.</div>
            </div>
            <Button variant="outline-dark" size="sm" onClick={handleExportData} disabled={exporting}>
              {exporting ? <Spinner as="span" animation="border" size="sm" /> : 'Xuất dữ liệu'}
            </Button>
          </div>
          <hr />
          <Form onSubmit={handleDeleteAccount}>
            <div className="fw-semibold text-danger mb-1">Xóa tài khoản</div>
            <p className="small text-muted">
              Tài khoản sẽ bị khóa vĩnh viễn và dữ liệu cá nhân không thể khôi phục.
            </p>
            {user?.isGoogleAccount ? (
              <Form.Group className="mb-3" controlId="deleteConfirmEmail">
                <Form.Label className="small">Nhập lại email để xác nhận</Form.Label>
                <Form.Control
                  type="email"
                  value={deleteConfirmEmail}
                  onChange={(e) => setDeleteConfirmEmail(e.target.value)}
                  placeholder={user?.email || ''}
                />
              </Form.Group>
            ) : (
              <Form.Group className="mb-3" controlId="deletePassword">
                <Form.Label className="small">Mật khẩu xác nhận</Form.Label>
                <Form.Control
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Nhập mật khẩu của bạn"
                />
              </Form.Group>
            )}
            <Button variant="outline-danger" size="sm" type="submit" disabled={deleting}>
              {deleting ? <Spinner as="span" animation="border" size="sm" /> : 'Xóa tài khoản'}
            </Button>
          </Form>
        </Card.Body>
      </Card>

      <Card className="mx-auto shadow-sm border-0" style={{ maxWidth: '720px' }}>
        <Card.Header className="bg-white py-3"><h4 className="mb-0">Sổ địa chỉ</h4></Card.Header>
        <Card.Body>
          {loadingAddresses ? (
            <div className="text-center py-3"><Spinner animation="border" size="sm" /></div>
          ) : addresses.length === 0 ? (
            <p className="text-muted small">Bạn chưa lưu địa chỉ giao hàng nào.</p>
          ) : (
            addresses.map((address) => (
              <div key={address._id} className="border rounded p-3 mb-3">
                <div className="d-flex justify-content-between align-items-start gap-2 flex-wrap">
                  <div>
                    <div className="fw-bold">
                      {address.label || 'Địa chỉ'}{' '}
                      {address.isDefault && <Badge bg="dark">Mặc định</Badge>}
                    </div>
                    <div>{address.fullName} · {address.phone}</div>
                    <div className="text-muted small">{address.address}, {address.city}</div>
                  </div>
                  <div className="d-flex gap-2">
                    {!address.isDefault && (
                      <Button
                        variant="outline-secondary"
                        size="sm"
                        onClick={() => handleSetDefaultAddress(address._id)}
                      >
                        Đặt mặc định
                      </Button>
                    )}
                    <Button variant="outline-dark" size="sm" onClick={() => handleEditAddress(address)}>
                      Sửa
                    </Button>
                    <Button
                      variant="outline-danger"
                      size="sm"
                      onClick={() => handleDeleteAddress(address._id)}
                    >
                      Xóa
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}

          <hr />
          <h6 className="mb-3">{editingAddressId ? 'Sửa địa chỉ' : 'Thêm địa chỉ mới'}</h6>
          <Form onSubmit={handleAddressSubmit}>
            <Row className="g-3 mb-3">
              <Col md={6}>
                <Form.Group controlId="addressLabel">
                  <Form.Label>Nhãn</Form.Label>
                  <Form.Control
                    type="text"
                    name="label"
                    value={addressForm.label}
                    onChange={handleAddressChange}
                    maxLength={50}
                    placeholder="Nhà riêng, Văn phòng..."
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="addressFullName">
                  <Form.Label>Họ và tên (*)</Form.Label>
                  <Form.Control
                    type="text"
                    name="fullName"
                    value={addressForm.fullName}
                    onChange={handleAddressChange}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="addressPhone">
                  <Form.Label>Số điện thoại (*)</Form.Label>
                  <Form.Control
                    type="tel"
                    name="phone"
                    value={addressForm.phone}
                    onChange={handleAddressChange}
                    required
                    pattern="[0-9+ .-]{8,15}"
                    title="Số điện thoại từ 8 đến 15 chữ số"
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="addressCity">
                  <Form.Label>Tỉnh / Thành (*)</Form.Label>
                  <Form.Control
                    type="text"
                    name="city"
                    value={addressForm.city}
                    onChange={handleAddressChange}
                    required
                  />
                </Form.Group>
              </Col>
              <Col xs={12}>
                <Form.Group controlId="addressDetail">
                  <Form.Label>Địa chỉ (*)</Form.Label>
                  <Form.Control
                    type="text"
                    name="address"
                    value={addressForm.address}
                    onChange={handleAddressChange}
                    required
                    placeholder="Số nhà, tên đường, phường/xã"
                  />
                </Form.Group>
              </Col>
            </Row>
            <div className="d-flex gap-2">
              <Button variant="dark" type="submit" disabled={savingAddress}>
                {savingAddress ? (
                  <Spinner as="span" animation="border" size="sm" />
                ) : editingAddressId ? 'Cập nhật địa chỉ' : 'Thêm địa chỉ'}
              </Button>
              {editingAddressId && (
                <Button variant="outline-secondary" type="button" onClick={resetAddressForm}>
                  Hủy
                </Button>
              )}
            </div>
          </Form>
        </Card.Body>
      </Card>
    </Container>
  );
}
