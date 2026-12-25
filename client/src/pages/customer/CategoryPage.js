import React from 'react';
import ProductCatalogView from '../../components/ProductCatalogView';

export function CategoryPage({ gender, category, title }) {
  let eyebrow = 'Danh mục';
  if (gender === 'Men') eyebrow = 'Bộ sưu tập nam';
  else if (gender === 'Women') eyebrow = 'Bộ sưu tập nữ';

  return (
    <ProductCatalogView
      gender={gender || ''}
      category={category || ''}
      title={title}
      eyebrow={eyebrow}
      breadcrumbLabel={title}
      emptyFallbackLink="/search"
      emptyFallbackLabel="Xem tất cả sản phẩm"
    />
  );
}

export default CategoryPage;
