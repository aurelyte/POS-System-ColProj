import { Link } from 'react-router-dom';
import { ArrowRight, Boxes, PackageCheck, ReceiptText, Wallet, Watch } from 'lucide-react';
import { useData, Feedback, Metrics, Table, Empty, Stock, Status } from '../components/UI';
import { formatDateTime, formatRupiah } from '../utils/format';
export default function Dashboard() {
  const state = useData('/dashboard'),
    d = state.data;
  if (!d) return <Feedback {...state} />;
  return (
    <div className="stack">
      <div className="toolbar">
        <h2>Ringkasan hari ini</h2>
        <span className="muted">{d.today_returns} retur diproses</span>
      </div>
      <Metrics
        items={[
          [Wallet, 'Pendapatan', formatRupiah(d.today_revenue)],
          [ReceiptText, 'Transaksi', d.today_transactions],
          [PackageCheck, 'Unit terjual', d.today_items_sold],
          [Watch, 'Produk aktif', d.total_products],
        ]}
      />
      <div className="overview">
        {d.recent_transactions.length ? (
          <Table
            title="Transaksi terbaru"
            action={
              <Link to="/laporan">
                Lihat laporan
                <ArrowRight />
              </Link>
            }
            headers={['Transaksi', 'Kasir', 'Status', '#Total']}
          >
            {d.recent_transactions.map((t) => (
              <tr key={t.id}>
                <td>
                  <b>{t.transaction_number}</b>
                  <small>{formatDateTime(t.created_at)}</small>
                </td>
                <td className="wrap">{t.cashier_name}</td>
                <td>
                  <Status value={t.status} />
                </td>
                <td className="num">
                  <b>{formatRupiah(t.total_amount)}</b>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <section className="panel">
            <h2 className="panelHead">Transaksi terbaru</h2>
            <Empty icon={ReceiptText}>Belum ada transaksi. Penjualan pertama akan muncul di sini.</Empty>
          </section>
        )}
        <section className="panel">
          <div className="panelHead between">
            <h2>Stok menipis</h2>
            <Link to="/produk">
              Kelola
              <ArrowRight />
            </Link>
          </div>
          {d.low_stock_products.length ? (
            d.low_stock_products.map((p) => (
              <div className="line between" key={p.id}>
                <div>
                  <b>{p.name}</b>
                  <small>
                    {p.brand} · {p.category_name}
                  </small>
                </div>
                <Stock value={p.stock} />
              </div>
            ))
          ) : (
            <Empty icon={Boxes}>
              {d.total_products ? (
                'Semua produk memiliki lebih dari 5 unit.'
              ) : (
                <>
                  Belum ada produk.
                  <Link className="btn primary" to="/produk">
                    Tambahkan produk pertama
                  </Link>
                </>
              )}
            </Empty>
          )}
        </section>
      </div>
    </div>
  );
}
