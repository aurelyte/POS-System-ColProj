import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useData, Feedback, Empty, Stock, Table } from '../components/UI';
import { Price, useCatalog } from '../components/Catalog';
import { Management, RowActions } from '../components/Management';
import { calcItemSubtotal, formatRupiah } from '../utils/format';

function ProductFields({ item: p = {}, categories }) {
  const [price, setPrice] = useState(p.price || ''),
    [discount, setDiscount] = useState(p.discount_percent || 0);
  return (
    <>
      <div className="fields">
        <label className="full">
          Nama produk
          <input name="name" defaultValue={p.name} required maxLength={200} />
        </label>
        <label>
          Merek
          <input name="brand" required defaultValue={p.brand} maxLength={100} />
        </label>
        <label>
          Model (opsional)
          <input name="model_type" defaultValue={p.model_type} maxLength={100} />
        </label>
        <label className="full">
          Kategori
          <select required name="category_id" defaultValue={p.category_id || ''}>
            <option value="">Pilih kategori</option>
            {categories.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <h3>Harga dan persediaan</h3>
      <div className="fields">
        <label>
          Harga (Rp)
          <input
            required
            name="price"
            type="number"
            min=".01"
            step=".01"
            max="9999999999999.99"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <label>
          Diskon (%)
          <input
            required
            name="discount_percent"
            type="number"
            min="0"
            max="100"
            step=".01"
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
          />
        </label>
        <label>
          Stok (unit)
          <input required name="stock" type="number" min="0" max="2147483647" defaultValue={p.stock} />
        </label>
        <label>
          Garansi (bulan)
          <input
            required
            name="warranty_months"
            type="number"
            min="0"
            max="2147483647"
            defaultValue={p.warranty_months ?? 0}
          />
        </label>
      </div>
      {price > 0 && discount > 0 && discount <= 100 && (
        <p className="notice">
          Harga setelah diskon <b>{formatRupiah(calcItemSubtotal(price, 1, discount))}</b>
        </p>
      )}
    </>
  );
}
export default function Produk() {
  const products = useData('/products'),
    categories = useData('/categories');
  const { items, controls } = useCatalog(products.data, categories.data);
  const [editor, edit] = useState(null);
  if (!products.data || !categories.data)
    return <Feedback {...(!products.data ? products : categories)} />;
  const add = (
    <button className="btn primary" onClick={() => edit({})}>
      <Plus />
      Tambah produk
    </button>
  );
  return (
    <div className="stack">
      {products.data.length ? (
        <div className="toolbar">
          {controls}
          {add}
        </div>
      ) : null}
      {items.length ? (
        <Table
          title={'Produk aktif (' + items.length + ')'}
          headers={['Produk', 'Kategori', '#Harga jual', '#Stok', '#Garansi', '#Tindakan']}
        >
          {items.map((p) => (
            <tr key={p.id}>
              <td className="wrap">
                <b>{p.name}</b>
                <small>
                  {p.brand}
                  {p.model_type && ' · ' + p.model_type}
                </small>
              </td>
              <td>{p.category_name}</td>
              <td className="num">
                <Price product={p} />
              </td>
              <td className="num">
                <Stock value={p.stock} />
              </td>
              <td className="num">{p.warranty_months ? p.warranty_months + ' bln' : '—'}</td>
              <td>
                <RowActions item={p} edit={edit} />
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <div className="panel">
          <Empty>
            {products.data.length ? (
              'Tidak ada produk yang cocok.'
            ) : (
              <>Belum ada produk. Tambahkan jam tangan pertama Anda.{add}</>
            )}
          </Empty>
        </div>
      )}
      {editor && (
        <Management
          path="/products"
          editor={editor}
          close={() => edit(null)}
          reload={products.reload}
          validate={(body) => {
            if (!body.name.trim() || !body.brand.trim()) return 'Nama dan merek wajib diisi.';
            if (body.stock === String(editor.item?.stock)) delete body.stock;
          }}
        >
          <ProductFields item={editor.item} categories={categories.data} />
        </Management>
      )}
    </div>
  );
}
