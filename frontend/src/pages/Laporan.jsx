import { useState } from 'react';
import { Download, PackageCheck, ReceiptText, Undo2, Wallet } from 'lucide-react';
import toast from 'react-hot-toast';
import { useData, Feedback, Metrics, Table, Empty, statuses } from '../components/UI';
import { formatRupiah as rp, formatTime, todayDate, conditions, formatDate } from '../utils/format';

function sections(d) {
  return [
    [
      'Daftar transaksi',
      ['Nomor', 'Waktu', 'Kasir', 'Pelanggan', 'Status', '#Unit', '#Total'],
      d.transactions.map((t) => [
        t.transaction_number,
        formatTime(t.created_at),
        t.cashier_name,
        t.customer_name || 'Umum',
        statuses[t.status],
        t.items.reduce((n, i) => n + i.quantity, 0),
        rp(t.total_amount),
      ]),
    ],
    [
      'Produk terlaris',
      ['Produk', 'Merek', '#Unit terjual', '#Pendapatan'],
      d.top_products.map((p) => [
        p.product_name,
        p.product_brand,
        p.total_qty_sold,
        rp(p.total_revenue),
      ]),
    ],
    ...d.returns.map((r) => [
      r.return_number + ' · ' + (r.return_type === 'refund' ? 'Pengembalian dana' : 'Tukar barang'),
      ['Produk', 'Kondisi', '#Unit', '#Harga satuan', '#Potongan', '#Nilai retur'],
      r.items.map((i) => [
        i.product_name,
        i.condition === 'damaged' ? 'Rusak' : conditions[i.condition],
        i.quantity,
        rp(i.unit_price),
        i.deduction_rate + '%',
        rp(i.refund_amount),
      ]),
      r.transaction_number +
        ' · ' +
        r.processed_by_name +
        ' · ' +
        r.return_reason +
        ' · ' +
        rp(r.total_refund_amount),
    ]),
    [
      'Stok produk saat ini',
      ['Produk', 'Kategori', '#Stok'],
      d.stock_by_product.map((p) => [p.product_name, p.category_type, p.total_stock]),
    ],
  ];
}
async function exportPDF(date, values, tables) {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF();
  const navy = [16, 38, 61];
  doc.setTextColor(...navy);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Midnight Meridian', 14, 19);
  doc.setFontSize(11);
  doc.text('Laporan harian  /  ' + formatDate(date + 'T00:00:00'), 14, 27);
  doc.setFontSize(9);
  doc.text('Dicetak ' + new Date().toLocaleString('id-ID'), 196, 27, { align: 'right' });
  let y = 38;
  for (const [title, headers, rows, detail] of [
    ['Ringkasan', ['Keterangan', '#Nilai'], values],
    ...tables,
  ]) {
    if (y > 260) {
      doc.addPage();
      y = 18;
    }
    doc.setFontSize(11);
    doc.text(title, 14, y);
    const numeric = Object.fromEntries(
      headers.flatMap((h, i) => (h.startsWith('#') ? [[i, { halign: 'right' }]] : [])),
    );
    autoTable(doc, {
      startY: y + 4,
      head: [headers.map((h) => h.replace(/^#/, ''))],
      body: rows.length ? rows : [[{ content: 'Belum ada data.', colSpan: headers.length }]],
      foot: detail ? [[{ content: detail, colSpan: headers.length }]] : [],
      showFoot: 'lastPage',
      styles: { fontSize: 8.5, cellPadding: 2.4 },
      headStyles: { fillColor: navy },
      footStyles: { fillColor: [237, 241, 245], textColor: navy },
      alternateRowStyles: { fillColor: [246, 248, 250] },
      columnStyles: numeric,
      didParseCell: ({ cell, column }) => {
        if (numeric[column.index]) cell.styles.halign = 'right';
      },
    });
    y = doc.lastAutoTable.finalY + 11;
  }
  doc.save('laporan-' + date + '.pdf');
}
export default function Laporan() {
  const [date, setDate] = useState(todayDate),
    [busy, setBusy] = useState(false);
  const state = useData('/reports/daily?date=' + date),
    d = state.data;
  const active = d && date === d.date;
  const s = d?.summary;
  const metrics = active
    ? [
        [Wallet, 'Pendapatan', rp(s.total_revenue)],
        [ReceiptText, 'Transaksi penjualan', s.total_transactions],
        [PackageCheck, 'Unit terjual', s.total_items_sold],
        [Undo2, 'Retur', d.returns.length],
      ]
    : [];
  const extra = active
    ? [
        ['Diskon transaksi', rp(s.total_discount)],
        ['Pajak', rp(s.total_tax)],
        ['Nilai retur', rp(s.total_refund)],
      ]
    : [];
  const tables = active ? sections(d) : [];
  async function download() {
    setBusy(true);
    try {
      await exportPDF(date, [...metrics.map(([, label, value]) => [label, value]), ...extra], tables);
      toast.success('Laporan PDF siap diunduh.');
    } catch {
      toast.error('Gagal membuat PDF. Silakan coba lagi.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <div className="toolbar">
        <label className="row reportDate">
          Tanggal
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button className="btn primary" disabled={!active || busy} onClick={download}>
          <Download />
          {busy ? 'Menyiapkan PDF…' : 'Unduh PDF'}
        </button>
      </div>
      {!date ? (
        <p>Pilih tanggal laporan.</p>
      ) : !active ? (
        <Feedback {...state} />
      ) : (
        <>
          <Metrics items={metrics} />
          <div className="panel toolbar inset">
            {extra.map(([label, value]) => (
              <div key={label}>
                <small>{label}</small>
                <b>{value}</b>
              </div>
            ))}
          </div>
          {!d.transactions.length && (
            <div className="panel">
              <Empty>Belum ada transaksi pada tanggal ini.</Empty>
            </div>
          )}
          {tables.map(([title, headers, rows, detail]) =>
            rows.length ? (
              <div key={title}>
                <Table title={title} headers={headers} action={detail && <small>{detail}</small>}>
                  {rows.map((row, i) => (
                    <tr key={i}>
                      {row.map((value, j) => (
                        <td
                          key={j}
                          className={
                            headers[j].startsWith('#')
                              ? 'num'
                              : ['Produk', 'Merek', 'Kasir', 'Pelanggan'].includes(headers[j])
                                ? 'wrap'
                                : ''
                          }
                        >
                          {value}
                        </td>
                      ))}
                    </tr>
                  ))}
                </Table>
              </div>
            ) : null,
          )}
        </>
      )}
    </div>
  );
}
