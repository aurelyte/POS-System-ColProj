import { useState } from 'react';
import { SearchBox } from './UI';
import { calcItemSubtotal, formatRupiah } from '../utils/format';

export function useCatalog(products = [], categories = []) {
  const [query, search] = useState(''),
    [category, filter] = useState('');
  const items = products.filter(
    (p) =>
      (!category || String(p.category_id) === category) &&
      [p.name, p.model_type, p.brand].some((v) => v?.toLowerCase().includes(query.trim().toLowerCase())),
  );
  const controls = (
    <>
      <SearchBox
        placeholder="Cari nama, merek, atau model"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <select
        className="filter"
        aria-label="Filter kategori"
        value={category}
        onChange={(e) => filter(e.target.value)}
      >
        <option value="">Semua kategori</option>
        {categories.map((c) => (
          <option value={c.id} key={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </>
  );
  return { items, controls };
}
export function Price({ product: p }) {
  const discount = Number(p.discount_percent);
  return (
    <div>
      <b>{formatRupiah(calcItemSubtotal(p.price, 1, discount))}</b>
      {discount > 0 && (
        <small>
          <s>{formatRupiah(p.price)}</s> <strong className="saving">−{discount}%</strong>
        </small>
      )}
    </div>
  );
}
