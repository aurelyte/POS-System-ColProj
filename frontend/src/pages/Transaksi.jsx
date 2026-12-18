import { useState } from 'react';
import { Banknote, Check, Plus, RefreshCw, ShoppingBag, Trash2, Watch } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData, Feedback, Quantity, Stock, Empty, IconButton, ErrorText } from '../components/UI';
import { Price, useCatalog } from '../components/Catalog';
import Receipt from '../components/Receipt';
import client from '../api/client';
import { calcItemSubtotal, formatRupiah as rp, getApiErrorMessage, totals } from '../utils/format';
import { setQuantity, paymentState } from '../utils/cart';

export default function Transaksi() {
  const { user } = useAuth();
  const products = useData('/products'),
    categories = useData('/categories');
  const { items, controls } = useCatalog(products.data, categories.data);
  const [cart, setCart] = useState([]),
    [amount, setAmount] = useState(''),
    [customer, setCustomer] = useState('');
  const [busy, setBusy] = useState(false),
    [sale, setReceipt] = useState(null),
    [error, setError] = useState('');
  const [mobile, setMobile] = useState(false);
  const { subtotal, discount, tax, total, count } = totals(cart);
  const { change, ready } = paymentState({ count, total }, amount, busy);
  function update(p, quantity) {
    if (busy) return;
    setCart((lines) => setQuantity(lines, p, quantity));
    if (!quantity && cart.length === 1) setAmount('');
    setError('');
  }
  function reset() {
    setCart([]);
    setAmount('');
    setCustomer('');
    setError('');
    setMobile(false);
  }
  async function checkout(e) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError('');
    try {
      const res = await client.post('/transactions', {
        items: cart.map(({ id, quantity }) => ({ product_id: id, quantity })),
        payment_amount: Number(amount),
        customer_name: customer.trim() || null,
      });
      setReceipt({ ...res.data.data, cashier: user.full_name });
      reset();
      products.reload();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'Status pembayaran belum diketahui. Periksa transaksi sebelum mencoba lagi.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  function switchView() {
    setMobile(!mobile);
    window.scrollTo(0, 0);
  }
  return (
    <div className={'pos ' + (mobile ? 'showCart' : '')}>
      <section className="stack catalog">
        <div className="toolbar">
          {controls}
          <IconButton
            icon={RefreshCw}
            label="Muat ulang katalog"
            disabled={!!count || busy}
            onClick={products.reload}
          />
        </div>
        {!products.data || !categories.data ? (
          <Feedback {...(!products.data ? products : categories)} />
        ) : items.length ? (
          <div className="tiles">
            {items.map((p) => {
              const qty = cart.find((i) => i.id === p.id)?.quantity || 0;
              return (
                <button
                  key={p.id}
                  className={'panel product ' + (qty ? 'picked' : '')}
                  disabled={busy || qty >= p.stock}
                  onClick={() => update(p, qty + 1)}
                >
                  <div className="between">
                    <span className="row">
                      <Watch />
                      {p.brand}
                    </span>
                    <Stock value={p.stock} />
                  </div>
                  <h3>{p.name}</h3>
                  <small>{p.model_type || p.category_name}</small>
                  <div className="between">
                    <Price product={p} />
                    {p.stock > 0 && (
                      <span className="symbol">
                        {qty ? (
                          <>
                            <Check />
                            {qty}
                          </>
                        ) : (
                          <Plus />
                        )}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <Empty>
            {products.data.length ? 'Tidak ada produk yang cocok.' : 'Belum ada produk aktif.'}
          </Empty>
        )}
      </section>
      <form className="panel cart" onSubmit={checkout}>
        <div className="between panelHead">
          <h2 className="row">
            <ShoppingBag />
            Keranjang ({count})
          </h2>
          {count > 0 && (
            <button type="button" className="link" disabled={busy} onClick={reset}>
              Kosongkan
            </button>
          )}
        </div>
        <div className="basket">
          {!count ? (
            <Empty icon={ShoppingBag}>Pilih produk untuk mulai bertransaksi.</Empty>
          ) : (
            cart.map((p) => (
              <div className="cartItem" key={p.id}>
                <div className="between">
                  <b>{p.name}</b>
                  <IconButton
                    icon={Trash2}
                    label={'Hapus ' + p.name}
                    disabled={busy}
                    onClick={() => update(p, 0)}
                  />
                </div>
                <div className="between">
                  <Quantity
                    name={p.name}
                    value={p.quantity}
                    max={p.stock}
                    change={(n) => update(p, n)}
                  />
                  <b>{rp(calcItemSubtotal(p.price, p.quantity, p.discount_percent))}</b>
                </div>
                {p.quantity === p.stock && <small>Batas stok tercapai</small>}
              </div>
            ))
          )}
        </div>
        <fieldset disabled={busy} className="payment">
          <label>
            Pelanggan (opsional)
            <input
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              maxLength={100}
              placeholder="Nama pelanggan"
            />
          </label>
          <div className="summary">
            <div className="between">
              Subtotal<span>{rp(subtotal)}</span>
            </div>
            <div className="between">
              Diskon produk<span>− {rp(discount)}</span>
            </div>
            <div className="between">
              Pajak 10%<span>{rp(tax)}</span>
            </div>
          </div>
          <div className="between payable">
            Total bayar<strong aria-live="polite">{rp(total)}</strong>
          </div>
          <div>
            <div className="between">
              <label htmlFor="cash">Uang diterima (Rp)</label>
              <button
                type="button"
                className="link"
                disabled={!count}
                onClick={() => setAmount(String(total))}
              >
                Uang pas
              </button>
            </div>
            <input
              id="cash"
              disabled={!count}
              type="number"
              inputMode="decimal"
              placeholder="0"
              required
              min={total}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="between" aria-live="polite">
            {change < 0 && amount ? (
              <>
                <span>Kurang</span>
                <b className="short">{rp(-change)}</b>
              </>
            ) : (
              <>
                Kembalian<b>{rp(Math.max(0, change))}</b>
              </>
            )}
          </div>
          <ErrorText>{error}</ErrorText>
          <button disabled={!ready} className="btn primary w-full">
            <Banknote />
            {busy ? 'Memproses…' : 'Proses transaksi'}
          </button>
        </fieldset>
      </form>
      <button className="btn primary swap" onClick={switchView}>
        <ShoppingBag />
        {mobile ? 'Kembali ke katalog' : 'Keranjang (' + count + ') · ' + rp(total)}
      </button>
      {sale && <Receipt sale={sale} close={() => setReceipt(null)} />}
    </div>
  );
}
