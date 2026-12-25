import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../../api';
import ProductCatalogView from '../../components/ProductCatalogView';

function SearchResultsPage() {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const keyword = searchParams.get('keyword') || searchParams.get('q') || '';
  const isSale = searchParams.get('sale') === 'true';
  const category = searchParams.get('category') || '';
  const subCategory = searchParams.get('subCategory') || '';
  const rawSort = searchParams.get('sort');
  const sortParam = rawSort || 'newest';

  const [categoryLabel, setCategoryLabel] = useState('');

  useEffect(() => {
    if (!category && !subCategory) {
      setCategoryLabel('');
      return;
    }
    let active = true;
    const loadCategoryNames = async () => {
      try {
        const { data } = await api.get('/categories');
        if (!active || !Array.isArray(data)) return;
        const mainCat = category ? data.find((c) => String(c._id) === String(category)) : null;
        const subCat = subCategory ? data.find((c) => String(c._id) === String(subCategory)) : null;
        const label = [mainCat?.name, subCat?.name].filter(Boolean).join(' · ');
        setCategoryLabel(label);
      } catch {
        if (active) setCategoryLabel('');
      }
    };
    loadCategoryNames();
    return () => {
      active = false;
    };
  }, [category, subCategory]);

  let title = 'Tất cả sản phẩm';
  let eyebrow = 'Cửa hàng';
  let breadcrumbLabel = 'Sản phẩm';

  if (isSale && keyword) {
    title = `Khuyến mãi cho "${keyword}"`;
    eyebrow = 'Ưu đãi đang diễn ra';
    breadcrumbLabel = 'Khuyến mãi';
  } else if (isSale) {
    title = 'Sản phẩm đang khuyến mãi';
    eyebrow = 'Ưu đãi đang diễn ra';
    breadcrumbLabel = 'Khuyến mãi';
  } else if (keyword) {
    title = `Kết quả tìm kiếm: "${keyword}"`;
    eyebrow = 'Tìm kiếm';
    breadcrumbLabel = 'Tìm kiếm';
  } else if (categoryLabel) {
    title = categoryLabel;
    eyebrow = 'Danh mục';
    breadcrumbLabel = categoryLabel;
  } else if (rawSort === 'newest') {
    title = 'Sản phẩm mới về';
    eyebrow = 'Vừa lên kệ';
    breadcrumbLabel = 'Sản phẩm mới';
  }

  return (
    <ProductCatalogView
      keyword={keyword}
      isSale={isSale}
      category={category}
      subCategory={subCategory}
      initialSort={sortParam}
      title={title}
      eyebrow={eyebrow}
      breadcrumbLabel={breadcrumbLabel}
      emptyFallbackLink="/"
      emptyFallbackLabel="Về trang chủ"
    />
  );
}

export default SearchResultsPage;
