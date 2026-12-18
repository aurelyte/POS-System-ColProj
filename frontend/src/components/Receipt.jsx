import { Printer } from 'lucide-react';
import { Dialog } from './UI';
import { formatReceiptDateTime, formatRupiah as rp, round } from '../utils/format';

export default function Receipt({ sale: t, close }) {
  const discount = round(t.items.reduce((sum, i) => sum + i.item_discount_amount, 0));
  return (
    <Dialog title="Transaksi berhasil" close={close} variant="receipt">
      <article className="inset">
        <div className="text-center">
          <h2>Midnight Meridian</h2>
          <small>Jl. Karawaci No. 1, Tangerang</small>
        </div>
        <hr />
        <b>{t.transaction_number}</b>
        <small>{formatReceiptDateTime(t.created_at)}</small>
        <p>Kasir · {t.cashier}</p>
        {t.customer_name && <p>Pelanggan · {t.customer_name}</p>}
        <hr />
        {t.items.map((i) => (
          <div key={i.product_id} className="mb-3">
            <b>{i.product_name}</b>
            <div className="between">
              <span>
                {i.quantity} × {rp(i.unit_price)}
                {i.item_discount_percent > 0 && ' (−' + i.item_discount_percent + '%)'}
              </span>
              <strong>{rp(i.subtotal)}</strong>
            </div>
          </div>
        ))}
        <hr />
        <div className="between">
          Subtotal<span>{rp(round(+t.subtotal + discount))}</span>
        </div>
        <div className="between">
          Diskon<span>− {rp(discount)}</span>
        </div>
        <div className="between">
          Pajak 10%<span>{rp(t.tax_amount)}</span>
        </div>
        <h3 className="between my-2">
          Total<span>{rp(t.total_amount)}</span>
        </h3>
        <div className="between">
          Tunai<span>{rp(t.payment_amount)}</span>
        </div>
        <div className="between">
          Kembalian<span>{rp(t.change_amount)}</span>
        </div>
        <hr />
        <p className="text-center">Terima kasih telah berbelanja.</p>
      </article>
      <div className="actions inset">
        <button className="btn" onClick={close}>
          Transaksi baru
        </button>
        <button className="btn primary" onClick={() => window.print()}>
          <Printer />
          Cetak struk
        </button>
      </div>
    </Dialog>
  );
}
