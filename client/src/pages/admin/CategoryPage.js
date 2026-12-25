import React, { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Form, Spinner } from 'react-bootstrap';
import { FolderPlus } from 'react-bootstrap-icons';
import { toast } from 'sonner';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../components/ConfirmDialog';

const idOf = (parent) => parent?._id || parent || null;

export default function CategoryPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [parentId, setParentId] = useState(null);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/categories', { params: { _t: Date.now() } })
      .then(({ data }) => {
        if (active) setCategories(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) toast.error('Lỗi tải danh mục');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const config = () => ({ headers: { Authorization: `Bearer ${user.token}` } });
  const parentCategory = categories.find((category) => category._id === parentId);
  const add = (category) => {
    setParentId(category._id);
    setEditing(null);
    setName('');
    setError('');
  };
  const edit = (category) => {
    setEditing(category._id);
    setParentId(null);
    setName(category.name);
    setError('');
  };
  const resetForm = () => {
    setParentId(null);
    setEditing(null);
    setName('');
    setError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Vui lòng nhập tên danh mục.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editing) {
        const { data } = await api.put(`/categories/${editing}`, { name: trimmed }, config());
        setCategories((current) => current.map((category) => category._id === editing ? { ...category, name: data.name || trimmed } : category));
        toast.success('Đổi tên danh mục thành công');
      } else {
        const parent = parentId ? categories.find((category) => category._id === parentId) : null;
        const { data } = await api.post('/categories', { name: trimmed, parent: parent ? parent._id : null }, config());
        setCategories((current) => [...current, {
          ...data,
          name: data.name || trimmed,
          parent: parent ? { _id: parent._id, name: parent.name } : null,
        }]);
        toast.success('Thêm danh mục thành công');
      }
      resetForm();
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể lưu danh mục.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (category) => {
    const removed = new Set([category._id]);
    const queue = [category._id];
    while (queue.length) {
      const current = queue.shift();
      categories.forEach((item) => {
        if (idOf(item.parent) === current && !removed.has(item._id)) {
          removed.add(item._id);
          queue.push(item._id);
        }
      });
    }
    const childCount = removed.size - 1;
    const question = childCount
      ? `Bạn có chắc muốn xóa "${category.name}" và ${childCount} danh mục con?`
      : `Bạn có chắc muốn xóa danh mục "${category.name}"?`;
    if (!(await confirm(question))) return;

    try {
      await api.delete(`/categories/${category._id}`, config());
      setCategories((current) => current.filter((item) => !removed.has(item._id)));
      if (removed.has(parentId)) setParentId(null);
      if (removed.has(editing)) {
        setEditing(null);
        setName('');
      }
      setError('');
      toast.success(childCount ? `Đã xóa "${category.name}" và ${childCount} danh mục con` : `Đã xóa danh mục "${category.name}"`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi khi xóa danh mục');
    }
  };

  const knownIds = new Set(categories.map((category) => category._id));
  const roots = categories.filter((category) => {
    const parent = idOf(category.parent);
    return !parent || !knownIds.has(parent);
  });
  const heading = editing
    ? 'Đổi tên danh mục'
    : parentCategory
      ? (idOf(parentCategory.parent) ? 'Thêm cấp 3' : 'Thêm cấp 2')
      : 'Thêm danh mục chính';

  return (
    <div>
      <div className="mb-4">
        <h2 className="mb-1">Quản lý Danh mục</h2>
        <p className="text-muted mb-0">Cây 3 cấp: danh mục chính → danh mục phụ → thương hiệu.</p>
      </div>

      <div className="row g-4">
        <div className="col-lg-4">
          <Card className="shadow-sm border-0 sticky-top" style={{ top: '20px', zIndex: 100 }}>
            <Card.Header className="bg-white py-3 fw-bold text-uppercase text-primary">
              <FolderPlus className="me-2" aria-hidden="true" /> {heading}
            </Card.Header>
            <Card.Body>
              <Form onSubmit={submit}>
                <Form.Group className="mb-3">
                  <Form.Label className="fw-bold">Tên danh mục</Form.Label>
                  <Form.Control
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Ví dụ: Áo, Áo thun, Coolmate"
                    required
                  />
                </Form.Group>
                {!editing && parentCategory && (
                  <p className="small text-muted">Thuộc: <strong>{parentCategory.name}</strong></p>
                )}
                {error && <Alert variant="danger" className="py-2 small">{error}</Alert>}
                <div className="d-flex gap-2">
                  <Button type="submit" variant="primary" disabled={saving}>
                    {saving ? <Spinner as="span" animation="border" size="sm" className="me-2" /> : null}
                    {saving ? 'Đang lưu...' : editing ? 'Lưu tên' : 'Thêm danh mục'}
                  </Button>
                  {(parentId || editing) && (
                    <Button type="button" variant="outline-secondary" onClick={resetForm} disabled={saving}>
                      Hủy
                    </Button>
                  )}
                </div>
              </Form>
            </Card.Body>
          </Card>
        </div>

        <div className="col-lg-8">
          <Card className="shadow-sm border-0">
            <Card.Header className="bg-white py-3">
              <strong>Cây danh mục</strong>
              <span className="text-muted ms-2">{categories.length} mục</span>
            </Card.Header>
            <Card.Body className="p-0">
              {loading ? (
                <div className="text-center p-5"><Spinner animation="border" /></div>
              ) : categories.length === 0 ? (
                <p className="text-muted p-4 mb-0">Chưa có danh mục. Hãy thêm danh mục chính ở khung bên trái.</p>
              ) : (
                <ul className="category-tree list-unstyled mb-0">
                  {roots.map((root) => (
                    <CategoryBranch
                      key={root._id}
                      category={root}
                      categories={categories}
                      level={0}
                      onAdd={add}
                      onEdit={edit}
                      onRemove={remove}
                    />
                  ))}
                </ul>
              )}
            </Card.Body>
          </Card>
        </div>
      </div>
    </div>
  );
}

function CategoryBranch({ category, categories, level, onAdd, onEdit, onRemove }) {
  const children = categories.filter((item) => idOf(item.parent) === category._id);
  const labels = ['Chính', 'Phụ', 'Thương hiệu'];
  return (
    <li className="category-tree-item">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2" style={{ paddingLeft: `${level * 22}px` }}>
        <div>
          <span className={level === 0 ? 'fw-bold' : 'fw-semibold'}>{category.name}</span>
          <Badge bg={level === 0 ? 'dark' : 'secondary'} className="ms-2">{labels[level] || 'Cấp phụ'}</Badge>
        </div>
        <div className="d-flex flex-wrap gap-1">
          <Button size="sm" variant="outline-dark" onClick={() => onAdd(category)} disabled={level >= 2}>
            + {level === 0 ? 'Danh mục phụ' : 'Thương hiệu'}
          </Button>
          <Button size="sm" variant="outline-secondary" onClick={() => onEdit(category)}>Sửa</Button>
          <Button size="sm" variant="outline-danger" onClick={() => onRemove(category)}>Xóa</Button>
        </div>
      </div>
      {children.length > 0 && (
        <ul className="list-unstyled">
          {children.map((child) => (
            <CategoryBranch
              key={child._id}
              category={child}
              categories={categories}
              level={level + 1}
              onAdd={onAdd}
              onEdit={onEdit}
              onRemove={onRemove}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
