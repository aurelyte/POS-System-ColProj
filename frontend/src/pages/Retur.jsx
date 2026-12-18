import { useState } from 'react';
import { CircleCheck, ReceiptText, Search, Undo2 } from 'lucide-react';
import { Actions, Dialog, Empty, ErrorText, Quantity, Status } from '../components/UI';
import {
  formatRupiah as rp,
  formatDateTime,
  calcReturnItemRefund,
  conditions,
  getApiErrorMessage,
  round,
} from '../utils/format';
import client from '../api/client';
export default function Retur() {
  const [number, setNumber] = useState(''),
    [tx, setTransaction] = useState(null),
    [items, setItems] = useState([]);
  const [type, setType] = useState('refund'),
    [reason, setReason] = useState('');
  const [success, setSuccess] = useState(null),
    [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const gross = round(items.reduce((n, i) => n + i.unit_price * i.quantity, 0));
  const total = round(items.reduce((n, i) => n + calcReturnItemRefund(i), 0));
  const refund = type === 'refund';
  function clear() {
    setTransaction(null);
    setItems([]);
    setReason('');
    setType('refund');
    setError('');
    setSuccess(null);
  }
  async function lookup(e) {
    e.preventDefault();
    if (busy || !number.trim()) return;
    clear();
    setBusy(true);
    try {
      const { data } = await client.get('/transactions', { params: { search: number.trim() } });
      const match = data.data.find(
        (t) => t.transaction_number.toUpperCase() === number.trim().toUpperCase(),
      );
      if (!match) return setError('Nomor transaksi tidak ditemukan. Periksa kembali struk pelanggan.');
      const result = await client.get('/transactions/' + match.id);
      setTransaction(result.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Tidak dapat memuat transaksi.'));
    } finally {
      setBusy(false);
    }
  }
  function change(id, fields) {
    setItems(items.map((i) => (i.product_id === id ? { ...i, ...fields } : i)));
  }
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await client.post('/returns', {
        transaction_id: tx.id,
        return_reason: reason.trim(),
        return_type: type,
        items: items.map((i) => ({
          transaction_item_id: i.product_id,
          quantity: i.quantity,
          condition: i.condition,
        })),
      });
      setSuccess(res.data.data);
      window.scrollTo(0, 0);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Periksa transaksi sebelum mencoba lagi.'));
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }
  if (success)
    return (
      <section className="panel">
        <Empty icon={CircleCheck}>
          <h2>Retur berhasil diproses</h2>
          <b>{success.return_number}</b>
          <Status value={success.transaction_status} />
          {refund ? 'Pengembalian dana' : 'Nilai tukar'} {rp(success.total_refund_amount)}
          <button
            className="btn primary"
            onClick={() => {
              clear();
              setNumber('');
            }}
          >
            Retur baru
          </button>
        </Empty>
      </section>
    );
  return (
    <div className="stack">
      <form className="panel inset stack" onSubmit={lookup}>
        <label htmlFor="number">Nomor transaksi pada struk</label>
        <div className="toolbar">
          <input
            className="flex-1"
            required
            id="number"
            placeholder="TRX…"
            value={number}
            onChange={(e) => {
              setNumber(e.target.value);
              clear();
            }}
            disabled={busy}
          />
          <button className="btn primary" disabled={busy || !number.trim()}>
            <Search />
            {busy && !tx ? 'Mencari…' : 'Cari transaksi'}
          </button>
        </div>
        {!tx && <ErrorText>{error}</ErrorText>}
      </form>
      {!tx && !error && !busy && (
        <Empty icon={ReceiptText}>
          Masukkan nomor transaksi lengkap untuk melihat produk yang dapat diretur.
        </Empty>
      )}
      {tx && (
        <div className="returns">
          <section className="panel">
            <div className="inset stack">
              <div className="toolbar">
                <h2>{tx.transaction_number}</h2>
                <Status value={tx.status} />
              </div>
              <p>
                {formatDateTime(tx.created_at)} · Kasir {tx.cashier_name}
                <br />
                Pelanggan · {tx.customer_name || 'Umum'}
              </p>
              <div className="between">
                Total transaksi<b>{rp(tx.total_amount)}</b>
              </div>
            </div>
            {tx.items.map((i) => {
              const id = i.product_id,
                pick = items.find((x) => x.product_id === id);
              return (
                <div className={'line stack ' + (pick ? 'selected' : '')} key={id}>
                  <label className="row cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!i.remaining}
                      checked={!!pick}
                      onChange={(e) =>
                        setItems(
                          e.target.checked
                            ? [...items, { ...i, quantity: 1, condition: 'unsuitable' }]
                            : items.filter((x) => x.product_id !== id),
                        )
                      }
                    />
                    <span>
                      {i.product_name}
                      <small>
                        {rp(i.unit_price)} per unit · {i.remaining} dari {i.quantity} unit dapat diretur
                      </small>
                    </span>
                  </label>
                  {pick && (
                    <>
                      <div className="toolbar">
                        <Quantity
                          value={pick.quantity}
                          max={i.remaining}
                          name={i.product_name}
                          change={(quantity) => change(id, { quantity })}
                        />
                        <select
                          className="w-auto"
                          aria-label={'Kondisi ' + i.product_name}
                          value={pick.condition}
                          onChange={(e) => change(id, { condition: e.target.value })}
                        >
                          {Object.entries(conditions).map(([key, text]) => (
                            <option key={key} value={key}>
                              {text}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="between">
                        Nilai retur<b>{rp(calcReturnItemRefund(pick))}</b>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </section>
          {tx.status !== 'fully_returned' && (
            <section className="panel inset stack">
              <h2>Rincian retur</h2>
              <fieldset>
                <legend>Jenis retur</legend>
                <div className="toolbar my-2">
                  {[
                    ['refund', 'Kembalikan dana'],
                    ['exchange', 'Tukar barang'],
                  ].map(([key, text]) => (
                    <label className="row" key={key}>
                      <input
                        type="radio"
                        name="type"
                        checked={key === type}
                        onChange={() => setType(key)}
                      />
                      {text}
                    </label>
                  ))}
                </div>
                <small>
                  {refund
                    ? 'Dana dihitung dari harga satuan awal.'
                    : 'Catat penukaran. Stok pengganti tidak dikurangi otomatis.'}{' '}
                  Barang rusak dikenai potongan 30%.
                </small>
              </fieldset>
              <label>
                Alasan retur
                <textarea required rows="3" value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              <div className="summary">
                <div className="between">
                  Harga awal<b>{rp(gross)}</b>
                </div>
                <div className="between">
                  Potongan<b>− {rp(round(gross - total))}</b>
                </div>
              </div>
              <div className="between payable">
                {refund ? 'Dana kembali' : 'Nilai tukar'}
                <strong>{rp(total)}</strong>
              </div>
              <ErrorText>{error}</ErrorText>
              <button
                className="btn primary"
                disabled={!items.length || !reason.trim() || busy}
                onClick={() => setConfirm(true)}
              >
                <Undo2 />
                Proses retur
              </button>
            </section>
          )}
        </div>
      )}
      {confirm && (
        <Dialog title="Konfirmasi retur" busy={busy} close={() => setConfirm(false)}>
          <form className="stack" onSubmit={submit}>
            <p>
              {refund ? 'Kembalikan dana' : 'Tukar barang senilai'} <b>{rp(total)}</b> untuk{' '}
              {tx.transaction_number}? Stok produk yang diretur akan bertambah.
            </p>
            <Actions busy={busy} cancel={() => setConfirm(false)}>
              Konfirmasi
            </Actions>
          </form>
        </Dialog>
      )}
    </div>
  );
}
