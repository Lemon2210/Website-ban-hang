import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { Truck } from 'react-bootstrap-icons';
import { toast } from 'sonner';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useCampaign } from '../../context/CampaignContext';
import { DEFAULT_STORE_SETTINGS } from '../../context/CampaignContext';

function ShippingSettingsPage() {
  const { user } = useAuth();
  const { refresh } = useCampaign();
  const [form, setForm] = useState({ shippingFee: 30000, freeShippingThreshold: 0, shippingRates: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const { data } = await api.get('/admin/settings', {
          headers: { Authorization: `Bearer ${user.token}` },
        });
        setForm({
          shippingFee: data.shippingFee ?? DEFAULT_STORE_SETTINGS.shippingFee,
          freeShippingThreshold: data.freeShippingThreshold ?? 0,
          shippingRates: Array.isArray(data.shippingRates) ? data.shippingRates : [],
        });
      } catch (err) {
        setError(err.response?.data?.message || 'Không thể tải cấu hình vận chuyển.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [user?.token]);

  const updateRate = (index, field, value) => {
    setForm((prev) => {
      const rates = [...prev.shippingRates];
      rates[index] = { ...rates[index], [field]: value };
      return { ...prev, shippingRates: rates };
    });
  };

  const addRate = () => {
    setForm((prev) => ({ ...prev, shippingRates: [...prev.shippingRates, { region: '', fee: '' }] }));
  };

  const removeRate = (index) => {
    setForm((prev) => ({ ...prev, shippingRates: prev.shippingRates.filter((_, i) => i !== index) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    try {
      setSaving(true);
      const { data } = await api.put(
        '/admin/settings',
        {
          shippingFee: Number(form.shippingFee),
          freeShippingThreshold: Number(form.freeShippingThreshold),
          shippingRates: form.shippingRates.map((rate) => ({
            region: rate.region,
            fee: Number(rate.fee),
          })),
        },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      if (data.settings) {
        setForm({
          shippingFee: data.settings.shippingFee,
          freeShippingThreshold: data.settings.freeShippingThreshold ?? 0,
          shippingRates: data.settings.shippingRates || [],
        });
      }
      await refresh();
      toast.success(data.message || 'Đã lưu cấu hình vận chuyển.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể lưu cấu hình.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="text-center my-5"><Spinner animation="border" /></div>;
  if (error) return <Alert variant="danger">{error}</Alert>;

  const fee = Number(form.shippingFee) || 0;
  const threshold = Number(form.freeShippingThreshold) || 0;

  return (
    <div>
      <h2 className="mb-1"><Truck className="me-2" />Cấu hình vận chuyển</h2>
      <p className="text-muted mb-4">
        Phí ship và ngưỡng miễn phí vận chuyển được dùng chung cho giỏ hàng, trang thanh toán và khi tạo đơn hàng.
      </p>

      <Row className="g-4">
        <Col lg={6}>
          <Card className="shadow-sm border-0">
            <Card.Body>
              <Form onSubmit={handleSubmit}>
                <Form.Group className="mb-3" controlId="shippingFee">
                  <Form.Label className="fw-bold">Phí vận chuyển mặc định (₫)</Form.Label>
                  <Form.Control
                    type="number"
                    min={0}
                    max={1000000}
                    step={1000}
                    value={form.shippingFee}
                    onChange={(e) => setForm({ ...form, shippingFee: e.target.value })}
                    required
                  />
                  <Form.Text>Nhập 0 nếu muốn miễn phí vận chuyển cho mọi đơn.</Form.Text>
                </Form.Group>

                <Form.Group className="mb-4" controlId="freeShippingThreshold">
                  <Form.Label className="fw-bold">Ngưỡng miễn phí vận chuyển (₫)</Form.Label>
                  <Form.Control
                    type="number"
                    min={0}
                    max={100000000}
                    step={10000}
                    value={form.freeShippingThreshold}
                    onChange={(e) => setForm({ ...form, freeShippingThreshold: e.target.value })}
                    required
                  />
                  <Form.Text>Nhập 0 để tắt ưu đãi miễn phí ship theo ngưỡng.</Form.Text>
                </Form.Group>

                <div className="mb-3">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <Form.Label className="fw-bold mb-0">Phí theo tỉnh/thành (tùy chọn)</Form.Label>
                    <Button type="button" variant="outline-dark" size="sm" onClick={addRate}>
                      Thêm tỉnh/thành
                    </Button>
                  </div>
                  {form.shippingRates.length === 0 && (
                    <p className="small text-muted mb-0">Chưa cấu hình riêng — dùng phí mặc định.</p>
                  )}
                  {form.shippingRates.map((rate, index) => (
                    <Row className="g-2 mb-2 align-items-center" key={index}>
                      <Col sm={6}>
                        <Form.Control
                          placeholder="VD: Hà Nội"
                          value={rate.region}
                          onChange={(e) => updateRate(index, 'region', e.target.value)}
                        />
                      </Col>
                      <Col sm={4}>
                        <Form.Control
                          type="number"
                          min={0}
                          max={1000000}
                          step={1000}
                          placeholder="Phí (₫)"
                          value={rate.fee}
                          onChange={(e) => updateRate(index, 'fee', e.target.value)}
                        />
                      </Col>
                      <Col sm={2}>
                        <Button type="button" variant="outline-danger" size="sm" onClick={() => removeRate(index)}>
                          Xóa
                        </Button>
                      </Col>
                    </Row>
                  ))}
                </div>

                <Button type="submit" variant="dark" disabled={saving}>
                  {saving ? <Spinner as="span" animation="border" size="sm" /> : 'Lưu cấu hình'}
                </Button>
              </Form>
            </Card.Body>
          </Card>
        </Col>
        <Col lg={6}>
          <Card className="shadow-sm border-0 bg-light h-100">
            <Card.Body>
              <h5 className="fw-bold mb-3">Xem trước cách hiển thị</h5>
              <p className="mb-2">
                Phí ship mặc định: <strong>{fee.toLocaleString('vi-VN')}₫</strong>
              </p>
              <p className="mb-2">
                {threshold > 0
                  ? <>Đơn từ <strong>{threshold.toLocaleString('vi-VN')}₫</strong> được <strong>miễn phí vận chuyển</strong>.</>
                  : 'Chưa bật miễn phí vận chuyển theo ngưỡng.'}
              </p>
              <p className="text-muted small mb-0">
                Ví dụ: đơn 150.000₫ sẽ có phí ship{' '}
                {threshold > 0 && 150000 >= threshold ? '0₫' : `${fee.toLocaleString('vi-VN')}₫`}.
              </p>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </div>
  );
}

export default ShippingSettingsPage;
