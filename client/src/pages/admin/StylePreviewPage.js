import React, { useEffect, useState } from 'react';
import { ArrowRight, LockKeyhole, RefreshCw } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { outfitRoles, pickAlternative, previewCatalog, spinPreview, uniqueProducts } from './stylePreview';
import ChatbotPreviewPanel from './ChatbotPreviewPanel';

const formatPrice = (price) => `${price.toLocaleString('vi-VN')}₫`;
const totalPrice = (items) => formatPrice(items.reduce((sum, item) => sum + item.price, 0));

function PreviewImage({ item }) {
  const [failed, setFailed] = useState(false);
  if (!item?.image || failed) {
    return <div className="style-preview-empty">{item ? 'Đang cập nhật ảnh' : 'Chưa có món được chọn'}</div>;
  }
  return (
    <img
      className="style-preview-product-image"
      src={item.image}
      alt=""
      onError={() => setFailed(true)}
    />
  );
}

function ProductTile({ item, children, label }) {
  return (
    <article className="style-preview-tile">
      <div className="style-preview-tile-image">
        <PreviewImage key={item?.id} item={item} />
      </div>
      <div className="style-preview-tile-copy">
        {label && <span className="style-preview-role">{label}</span>}
        {item && <>
          <Link className="style-preview-item-link" to={`/product/${item.productId}`}>{item.name}</Link>
          <span>{[item.color, item.size, formatPrice(item.price)].filter(Boolean).join(' · ')}</span>
        </>}
        {children}
      </div>
    </article>
  );
}

export function StyleRoulette() {
  return <StylePreviewPage mode="roulette" />;
}

export function OutfitMixerPage() {
  const [params] = useSearchParams();
  const productId = params.get('productId') || '';
  const variantId = params.get('variantId') || '';
  return <StylePreviewPage key={`${productId}:${variantId}`} mode="mixer" productId={productId} variantId={variantId} />;
}

function StylePreviewPage({ mode = 'admin', productId = '', variantId = '' }) {
  const { user } = useAuth();
  const [load, setLoad] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const [mixer, setMixer] = useState({});
  const [locked, setLocked] = useState({});
  const adminMode = mode === 'admin';
  const token = adminMode ? user?.token : null;
  const current = load?.token === token && load?.attempt === attempt ? load : null;
  const catalog = current?.catalog || [];

  useEffect(() => {
    if (adminMode && !token) return undefined;
    const request = new AbortController();
    // shortcut: preview the latest 100 variants; add a catalog query if a wider sample is needed.
    const config = {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      params: { page: 1, limit: 100 },
      signal: request.signal,
    };
    const path = adminMode ? '/admin/products' : '/products/style-catalog';
    const hasSeed = /^[0-9a-f]{24}$/i.test(productId);
    Promise.all([
      api.get(path, config),
      hasSeed ? api.get(path, { signal: request.signal, params: { productId } }) : null,
    ]).then(([{ data }, seedResponse]) => {
      if (request.signal.aborted) return;
      const variants = data.products;
      const seedItems = previewCatalog(seedResponse?.data.products || []);
      const seed = seedItems.find((item) => item.id === variantId) || seedItems[0];
      const merged = new Map([...previewCatalog(variants), ...seedItems].map((item) => [item.id, item]));
      setLoad({ token, attempt, catalog: [...merged.values()], limited: data.total > variants.length, seed });
      setResult(null);
      setLocked(seed?.role ? { [seed.role]: true } : {});
      setMixer(seed?.role ? { [seed.role]: seed } : {});
    }).catch((error) => {
      if (request.signal.aborted) return;
      setLoad({ token, attempt, error: error.response?.data?.message || 'Không thể tải sản phẩm. Vui lòng thử lại.' });
    });
    return () => request.abort();
  }, [token, attempt, adminMode, productId, variantId]);

  const spin = () => {
    setResult({ ...spinPreview(catalog, result?.items), turn: (result?.turn || 0) + 1 });
  };

  const slots = outfitRoles.map(({ key, label }) => ({ key, label, options: catalog.filter((item) => item.role === key) }));
  const shuffle = () => setMixer(Object.fromEntries(slots.map(({ key, options }) => [
    key, locked[key] ? mixer[key] : pickAlternative(options, mixer[key]),
  ])));
  const mixerItems = Object.values(mixer).filter(Boolean);
  const canShuffle = slots.some(({ key, options }) => !locked[key] && options.some((item) => item.id !== mixer[key]?.id));
  const rouletteItems = result?.items || uniqueProducts(catalog).slice(0, 4);

  return (
    <div className="style-preview-page">
        {mode !== 'roulette' && <header className="style-preview-header">
          <div>
            {adminMode && <span className="style-preview-eyebrow"><LockKeyhole size={13} aria-hidden="true" /> ADMIN PREVIEW</span>}
            <h1>{adminMode ? 'Phòng thử nghiệm' : 'Outfit Mixer'}</h1>
            <p>{adminMode ? 'Xem thử Style Roulette, Outfit Mixer và trợ lý ảo bản thử.' : 'Phối đồ từ ảnh sản phẩm, màu và size đang có trên kệ.'}</p>
          </div>
          <Link className="style-preview-back" to={adminMode ? '/admin/products' : '/'}>{adminMode ? 'Quản lý sản phẩm' : 'Về trang chủ'} <ArrowRight size={15} aria-hidden="true" /></Link>
        </header>}
        {mode === 'roulette' && !catalog.length && <h2>Style Roulette</h2>}
        {adminMode && token && <ChatbotPreviewPanel token={token} />}

        {(adminMode && !token) || current?.error ? (
          <div className="style-preview-state" role="alert">
            <p>{current?.error || 'Vui lòng đăng nhập lại bằng tài khoản quản trị.'}</p>
            {(!adminMode || token) && <button className="style-preview-ghost-button" onClick={() => setAttempt(attempt + 1)}>Thử lại</button>}
          </div>
        ) : !current ? (
          <p className="style-preview-state" role="status">Đang tải sản phẩm hiện có…</p>
        ) : catalog.length === 0 ? (
          <p className="style-preview-state">{current.limited ? 'Chưa tìm thấy biến thể còn hàng trong 100 biến thể mới nhất.' : 'Chưa có biến thể còn hàng để thử.'}</p>
        ) : (
          <>
            {mode !== 'mixer' && <section className="style-preview-section" aria-labelledby="roulette-title">
              <div className="style-preview-section-heading">
                <div><h2 id="roulette-title">Style Roulette</h2><p>Quay để khám phá một nhóm sản phẩm còn hàng theo phong cách.</p></div>
                <button className="style-preview-ghost-button" onClick={spin}>
                  <RefreshCw size={15} aria-hidden="true" /> {result ? 'Quay lại' : 'Quay phong cách'}
                </button>
              </div>
              <div className="style-preview-roulette">
                <div className="style-preview-roulette-title" role="status">
                  <strong>{result ? result.title : 'Một vài món đang có trên kệ'}</strong>
                  {result && <span>Lượt {result.turn} · {result.items.length} món · Tạm tính {totalPrice(result.items)}</span>}
                </div>
                <div key={result?.turn || 0} className={`style-preview-grid${result ? ' style-preview-reveal' : ''}`}>
                  {rouletteItems.map((item) => <ProductTile key={item.id} item={item} />)}
                </div>
              </div>
            </section>}

            {mode !== 'roulette' && <section className="style-preview-section" aria-labelledby="mixer-title">
              <div className="style-preview-section-heading">
                <div><h2 id="mixer-title">{adminMode ? 'Outfit Mixer' : 'Bảng phối đồ'}</h2><p>Chọn từng món trên bảng ảnh. Khóa món bạn muốn giữ khi phối lại.</p></div>
                <button className="style-preview-ghost-button" onClick={shuffle} disabled={!canShuffle}>
                  {mixerItems.length ? 'Phối lại món chưa khóa' : 'Phối ngẫu nhiên'}
                </button>
              </div>
              {productId && !current.seed?.role && <p className="style-preview-state" role="status">Không thể đưa món đang xem vào bảng phối. Bạn vẫn có thể chọn các món còn hàng bên dưới.</p>}
              <div className="style-preview-mixer">
                <div className="style-preview-grid">
                  {slots.map(({ key, label, options }) => (
                    <ProductTile key={key} label={label} item={mixer[key]}>
                      {options.length > 0 ? <>
                        <select
                          aria-label={`Chọn ${label.toLowerCase()}`}
                          value={mixer[key]?.id || ''}
                          disabled={Boolean(locked[key])}
                          onChange={(event) => setMixer({ ...mixer, [key]: options.find((item) => item.id === event.target.value) })}
                        >
                          <option value="">Chưa chọn</option>
                          {options.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.color} · {item.size}{item.sku ? ` (${item.sku})` : ''}</option>)}
                        </select>
                        {mixer[key] && <label className="style-preview-lock">
                          <input type="checkbox" checked={Boolean(locked[key])} onChange={(event) => setLocked({ ...locked, [key]: event.target.checked })} />
                          Giữ {label.toLowerCase()}
                        </label>}
                      </> : <span>Nhóm này chưa có món phù hợp.</span>}
                    </ProductTile>
                  ))}
                </div>
                <div className="style-preview-total" role="status"><span>Tổng tạm tính</span><strong>{totalPrice(mixerItems)}</strong><small>{mixerItems.length} món · chưa gồm phí vận chuyển</small></div>
              </div>
            </section>}

            {adminMode && <p className="style-preview-note">{catalog.length} biến thể còn hàng{current.limited ? ' trong 100 biến thể mới nhất' : ''}. Món chưa nhận diện được nhóm chỉ xuất hiện trong Style Roulette.</p>}
          </>
        )}
    </div>
  );
}

export default StylePreviewPage;
