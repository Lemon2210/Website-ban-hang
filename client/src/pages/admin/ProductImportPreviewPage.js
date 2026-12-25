import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Col, Row, Spinner, Table } from 'react-bootstrap';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';

const formatPrice = (value) => Number.isFinite(Number(value)) ? `${Number(value).toLocaleString('vi-VN')}₫` : 'Chưa có giá';

function ProductImportPreviewPage() {
  const { user } = useAuth();
  const [previews, setPreviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [importing, setImporting] = useState('');
  const [importingAll, setImportingAll] = useState(false);
  const [error, setError] = useState('');
  const token = user?.token;
  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const { data } = await api.get('/admin/product-import-previews', { headers: { Authorization: `Bearer ${token}` } });
      setPreviews(data.previews || []);
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không thể tải kho preview.');
    } finally { setLoading(false); }
  }, [token]);
  useEffect(() => { load(); }, [load]);
  const refresh = async () => {
    setRefreshing(true);
    try {
      const { data } = await api.post('/admin/product-import-previews/refresh', {}, { headers: { Authorization: `Bearer ${token}` } });
      setPreviews(data.previews || []);
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không thể thu thập dữ liệu.');
    } finally { setRefreshing(false); }
  };
  const importProduct = async (id) => {
    setImporting(id);
    try {
      await api.post(`/admin/product-import-previews/${id}/import`, {}, { headers: { Authorization: `Bearer ${token}` } });
      setPreviews((items) => items.filter((item) => item._id !== id));
      setError('Đã nhập sản phẩm vào catalog với tồn kho ban đầu bằng 0.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không thể nhập sản phẩm.');
    } finally { setImporting(''); }
  };
  const importAll = async () => {
    setImportingAll(true);
    try {
      const { data } = await api.post('/admin/product-import-previews/import-all', {}, { headers: { Authorization: `Bearer ${token}` } });
      setError(data.message);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không thể nhập các sản phẩm.');
    } finally { setImportingAll(false); }
  };

  return <div className="py-3">
    <div className="d-flex justify-content-between align-items-center gap-3 mb-3">
      <div><h1 className="h3 mb-1">Kho sản phẩm chờ duyệt</h1><p className="text-muted mb-0">Dữ liệu Coolmate/Yody chỉ để đối chiếu, chưa nhập vào catalog bán thật.</p></div>
      <div className="d-flex gap-2"><Button onClick={refresh} disabled={refreshing}>{refreshing ? <><Spinner size="sm" /> Đang thu thập…</> : 'Thu thập lại'}</Button></div>
    </div>
    {error && <Alert variant="danger">{error}</Alert>}
    {loading ? <p><Spinner size="sm" /> Đang tải…</p> : <Row className="g-3">
      {previews.map((item) => <Col md={6} xl={4} key={item._id}>
        <Card className="h-100">
          {item.imageUrl && <Card.Img variant="top" src={item.imageUrl} alt="" style={{ height: 220, objectFit: 'cover' }} />}
          <Card.Body>
            <div className="d-flex justify-content-between gap-2"><Badge bg="secondary">{item.source}</Badge><Badge bg={item.skuStatus === 'ready' ? 'success' : 'warning'}>{item.skuStatus === 'ready' ? 'SKU đủ dữ liệu' : 'SKU thiếu dữ liệu'}</Badge></div>
            <Card.Title className="mt-2">{item.name}</Card.Title>
            <Card.Text className="small text-muted">{item.categoryName} / {item.subCategoryName}<br />Giá tham khảo: {formatPrice(item.referencePrice)}</Card.Text>
            {item.missingSkuFields?.length > 0 && <p className="small text-warning mb-2">Thiếu: {item.missingSkuFields.join(', ')}</p>}
            <a href={item.sourceUrl} target="_blank" rel="noreferrer">Mở sản phẩm nguồn</a>
            <Button className="mt-2 w-100" size="sm" onClick={() => importProduct(item._id)} disabled={importing === item._id}>
              {importing === item._id ? 'Đang nhập…' : 'Duyệt và nhập catalog (năm SKU 2026)'}
            </Button>
          </Card.Body>
          <Table size="sm" responsive className="mb-0"><tbody>{(item.variants || []).slice(0, 4).map((variant, index) => <tr key={`${item._id}-${index}`}><td>{variant.color || '—'} / {variant.size || '—'}</td><td>{variant.sku || 'Chưa đề xuất'}</td></tr>)}</tbody></Table>
        </Card>
      </Col>)}
      {!previews.length && <Col><p className="text-muted">Chưa có dữ liệu. Bấm “Thu thập lại” để bắt đầu.</p></Col>}
    </Row>}
  </div>;
}

export default ProductImportPreviewPage;
