import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Form, Modal, Pagination, Row, Spinner, Table } from 'react-bootstrap';
import { CalendarEvent, PencilSquare, PlusLg, Trash } from 'react-bootstrap-icons';
import { toast } from 'sonner';
import { useConfirm } from '../../components/ConfirmDialog';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { CAMPAIGN_PRESETS, CAMPAIGN_THEMES, THEME_LABELS } from '../../utils/themes';
import CampaignHero from '../../components/CampaignHero';

const EMPTY_FORM = {
  name: '',
  theme: 'default',
  title: '',
  subtitle: '',
  announcement: '',
  ctaText: '',
  ctaLink: '/search',
  bannerImageUrl: '',
  startAt: '',
  endAt: '',
  isActive: true,
  showCountdown: true,
  products: [],
};

const toInputDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

const getCampaignStatus = (campaign) => {
  const now = Date.now();
  if (!campaign.isActive) return { label: 'Tạm tắt', bg: 'secondary' };
  if (new Date(campaign.endAt).getTime() < now) return { label: 'Đã kết thúc', bg: 'dark' };
  if (new Date(campaign.startAt).getTime() > now) return { label: 'Sắp diễn ra', bg: 'info' };
  return { label: 'Đang chạy', bg: 'success' };
};

function CampaignManagementPage() {
  const confirm = useConfirm();
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const config = { headers: { Authorization: `Bearer ${user.token}` } };

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [campaignRes, firstProductRes] = await Promise.all([
        api.get('/admin/campaigns', { ...config, params: { page, limit: 10 } }),
        api.get('/products', { params: { page: 1, limit: 48 } }),
      ]);
      const payload = campaignRes.data;
      setCampaigns(Array.isArray(payload) ? payload : (payload.campaigns || []));
      setTotalPages(payload.totalPages || 1);
      const firstProductPage = firstProductRes.data;
      const allProducts = Array.isArray(firstProductPage)
        ? [...firstProductPage]
        : [...(firstProductPage.products || [])];
      for (let productPage = 2; productPage <= (firstProductPage.totalPages || 1); productPage += 1) {
        const { data } = await api.get('/products', { params: { page: productPage, limit: 48 } });
        allProducts.push(...(Array.isArray(data) ? data : (data.products || [])));
      }
      setProducts(allProducts);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách chiến dịch.');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.token, page]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEdit = (campaign) => {
    setEditingId(campaign._id);
    setForm({
      ...EMPTY_FORM,
      ...campaign,
      startAt: toInputDate(campaign.startAt),
      endAt: toInputDate(campaign.endAt),
      products: (campaign.products || []).map((item) => item?._id || item),
    });
    setShowForm(true);
  };

  const applyPreset = (key) => {
    const preset = CAMPAIGN_PRESETS[key];
    if (!preset) return;
    const featured = products
      .filter((product) => key === 'noel' && Number(product.discount) > 0)
      .slice(0, 4);
    const picks = (featured.length > 0 ? featured : products.slice(0, 4)).map((product) => product._id);
    setForm((prev) => ({ ...prev, ...preset, products: picks }));
    setEditingId(null);
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (!form.name.trim() || !form.startAt || !form.endAt) {
      toast.error('Vui lòng nhập tên và thời gian chiến dịch.');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        ...form,
        startAt: new Date(form.startAt).toISOString(),
        endAt: new Date(form.endAt).toISOString(),
      };
      if (editingId) {
        await api.put(`/admin/campaigns/${editingId}`, payload, config);
        toast.success('Đã cập nhật chiến dịch.');
      } else {
        await api.post('/admin/campaigns', payload, config);
        toast.success('Đã tạo chiến dịch.');
      }
      setShowForm(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể lưu chiến dịch.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (campaign) => {
    if (!(await confirm(`Xóa chiến dịch "${campaign.name}"?`))) return;
    try {
      await api.delete(`/admin/campaigns/${campaign._id}`, config);
      toast.success('Đã xóa chiến dịch.');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa chiến dịch.');
    }
  };

  const previewCampaign = {
    ...form,
    title: form.title || form.name || 'Tiêu đề chiến dịch',
    endAt: form.endAt ? new Date(form.endAt).toISOString() : new Date(Date.now() + 86400000).toISOString(),
    products: [],
  };

  if (loading) return <div className="text-center my-5"><Spinner animation="border" /></div>;
  if (error) return <Alert variant="danger">{error}</Alert>;

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h2 className="mb-1">Chiến dịch & Theme lễ hội</h2>
          <p className="text-muted mb-0">
            Chọn giao diện Noel/Tết, thông báo đầu trang và thời gian hiển thị trên trang bán hàng.
          </p>
        </div>
        <Button variant="dark" onClick={openCreate}>
          <PlusLg className="me-1" /> Tạo chiến dịch
        </Button>
      </div>

      <Card className="shadow-sm border-0 mb-4">
        <Card.Body className="d-flex flex-wrap align-items-center gap-2">
          <span className="fw-bold me-2">
            <CalendarEvent className="me-1" /> Mẫu nhanh:
          </span>
          <Button variant="outline-danger" size="sm" onClick={() => applyPreset('noel')}>
            🎄 Noel 2026
          </Button>
          <Button variant="outline-warning" size="sm" onClick={() => applyPreset('tet')}>
            🧧 Tết 2027
          </Button>
          <span className="small text-muted ms-auto">
            Chỉ chiến dịch đang trong thời gian và bật hoạt động mới hiển thị trên cửa hàng.
          </span>
        </Card.Body>
      </Card>

      <Card className="shadow-sm border-0">
        <Card.Body className="p-0">
          <Table striped hover responsive className="mb-0 align-middle">
            <thead className="bg-light">
              <tr>
                <th className="ps-4">Chiến dịch</th>
                <th>Theme</th>
                <th>Thời gian</th>
                <th>Trạng thái</th>
                <th className="text-center">Hành động</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((campaign) => {
                const status = getCampaignStatus(campaign);
                return (
                  <tr key={campaign._id}>
                    <td className="ps-4">
                      <div className="fw-bold">{campaign.name}</div>
                      <div className="small text-muted">{campaign.announcement || campaign.title}</div>
                    </td>
                    <td><Badge bg="dark">{THEME_LABELS[campaign.theme] || campaign.theme}</Badge></td>
                    <td className="small">
                      {new Date(campaign.startAt).toLocaleString('vi-VN')}
                      <br />
                      → {new Date(campaign.endAt).toLocaleString('vi-VN')}
                    </td>
                    <td><Badge bg={status.bg}>{status.label}</Badge></td>
                    <td className="text-center text-nowrap">
                      <Button variant="outline-dark" size="sm" className="me-1" onClick={() => openEdit(campaign)} title="Sửa chiến dịch">
                        <PencilSquare />
                      </Button>
                      <Button variant="outline-danger" size="sm" onClick={() => handleDelete(campaign)} title="Xóa chiến dịch">
                        <Trash />
                      </Button>
                    </td>
                  </tr>
                );
              })}
              {campaigns.length === 0 && (
                <tr>
                  <td colSpan="5" className="text-center text-muted py-4">
                    Chưa có chiến dịch nào. Dùng nút mẫu nhanh hoặc tạo chiến dịch mới.
                  </td>
                </tr>
              )}
            </tbody>
          </Table>
        </Card.Body>
      </Card>

      {totalPages > 1 && (
        <Pagination className="justify-content-center mt-4">
          {Array.from({ length: totalPages }, (_, index) => index + 1).map((p) => (
            <Pagination.Item key={p} active={p === page} onClick={() => setPage(p)}>
              {p}
            </Pagination.Item>
          ))}
        </Pagination>
      )}

      <Modal show={showForm} onHide={() => setShowForm(false)} size="lg" scrollable>
        <Form onSubmit={handleSubmit}>
          <Modal.Header closeButton>
            <Modal.Title>{editingId ? 'Cập nhật chiến dịch' : 'Tạo chiến dịch'}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Row className="g-3">
              <Col md={6}>
                <Form.Group controlId="campaignName">
                  <Form.Label>Tên chiến dịch (*)</Form.Label>
                  <Form.Control
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    maxLength={120}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="campaignTheme">
                  <Form.Label>Giao diện (theme)</Form.Label>
                  <Form.Select
                    value={form.theme}
                    onChange={(e) => setForm({ ...form, theme: e.target.value })}
                  >
                    {CAMPAIGN_THEMES.map((theme) => (
                      <option key={theme.value} value={theme.value}>{theme.label}</option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="campaignStart">
                  <Form.Label>Bắt đầu (*)</Form.Label>
                  <Form.Control
                    type="datetime-local"
                    value={form.startAt}
                    onChange={(e) => setForm({ ...form, startAt: e.target.value })}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="campaignEnd">
                  <Form.Label>Kết thúc (*)</Form.Label>
                  <Form.Control
                    type="datetime-local"
                    value={form.endAt}
                    onChange={(e) => setForm({ ...form, endAt: e.target.value })}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={12}>
                <Form.Group controlId="campaignTitle">
                  <Form.Label>Tiêu đề hero</Form.Label>
                  <Form.Control
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    maxLength={160}
                  />
                </Form.Group>
              </Col>
              <Col md={12}>
                <Form.Group controlId="campaignSubtitle">
                  <Form.Label>Phụ đề</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={2}
                    value={form.subtitle}
                    onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                    maxLength={300}
                  />
                </Form.Group>
              </Col>
              <Col md={12}>
                <Form.Group controlId="campaignAnnouncement">
                  <Form.Label>Thông báo trên đầu trang</Form.Label>
                  <Form.Control
                    value={form.announcement}
                    onChange={(e) => setForm({ ...form, announcement: e.target.value })}
                    maxLength={200}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="campaignCtaText">
                  <Form.Label>Chữ nút CTA</Form.Label>
                  <Form.Control
                    value={form.ctaText}
                    onChange={(e) => setForm({ ...form, ctaText: e.target.value })}
                    maxLength={60}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="campaignCtaLink">
                  <Form.Label>Liên kết CTA</Form.Label>
                  <Form.Control
                    value={form.ctaLink}
                    onChange={(e) => setForm({ ...form, ctaLink: e.target.value })}
                    maxLength={300}
                  />
                </Form.Group>
              </Col>
              <Col md={12}>
                <Form.Group controlId="campaignBanner">
                  <Form.Label>Ảnh nền hero (URL, tùy chọn)</Form.Label>
                  <Form.Control
                    value={form.bannerImageUrl}
                    onChange={(e) => setForm({ ...form, bannerImageUrl: e.target.value })}
                    placeholder="https://..."
                    maxLength={500}
                  />
                </Form.Group>
              </Col>
              <Col md={12}>
                <Form.Group controlId="campaignProducts">
                  <Form.Label>Sản phẩm nổi bật (giữ Ctrl để chọn nhiều)</Form.Label>
                  <Form.Select
                    multiple
                    size={5}
                    value={form.products}
                    onChange={(e) => setForm({
                      ...form,
                      products: Array.from(e.target.selectedOptions, (option) => option.value),
                    })}
                  >
                    {products.map((product) => (
                      <option key={product._id} value={product._id}>{product.name}</option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Check
                  type="switch"
                  id="campaignActive"
                  label="Bật chiến dịch"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                />
              </Col>
              <Col md={6}>
                <Form.Check
                  type="switch"
                  id="campaignCountdown"
                  label="Hiển thị đếm ngược"
                  checked={form.showCountdown}
                  onChange={(e) => setForm({ ...form, showCountdown: e.target.checked })}
                />
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer className="justify-content-between">
            <Button type="button" variant="outline-dark" onClick={() => setShowPreview(true)}>
              Xem trước giao diện
            </Button>
            <div>
              <Button type="button" variant="secondary" className="me-2" onClick={() => setShowForm(false)}>
                Hủy
              </Button>
              <Button type="submit" variant="dark" disabled={saving}>
                {saving ? <Spinner as="span" animation="border" size="sm" /> : 'Lưu chiến dịch'}
              </Button>
            </div>
          </Modal.Footer>
        </Form>
      </Modal>

      <Modal show={showPreview} onHide={() => setShowPreview(false)} size="xl">
        <Modal.Header closeButton>
          <Modal.Title>Xem trước: {THEME_LABELS[form.theme] || form.theme}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="campaign-preview" data-theme={form.theme}>
            <CampaignHero campaign={previewCampaign} />
          </div>
        </Modal.Body>
      </Modal>
    </div>
  );
}

export default CampaignManagementPage;
