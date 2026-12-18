import { useState } from 'react';
import { Pencil, Power } from 'lucide-react';
import toast from 'react-hot-toast';
import { Dialog, Actions, ErrorText, IconButton } from './UI';
import { getApiErrorMessage } from '../utils/format';
import client from '../api/client';

export function RowActions({ item, edit, self }) {
  return (
    <div className="row justify-end">
      <IconButton
        label={'Ubah ' + (item.name || item.full_name)}
        icon={Pencil}
        onClick={() => edit({ item })}
      />
      <IconButton
        label={(item.is_active ? 'Nonaktifkan ' : 'Aktifkan ') + (item.name || item.full_name)}
        icon={Power}
        disabled={self}
        onClick={() => edit({ item, toggle: true })}
      />
    </div>
  );
}
export function Management({ path, editor, close, reload, children, validate }) {
  const { item, toggle } = editor;
  const noun = path === '/users' ? 'pengguna' : 'produk';
  const verb = toggle ? (item.is_active ? 'Nonaktifkan' : 'Aktifkan') : item ? 'Ubah' : 'Tambah';
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    if (busy) return;
    const body = toggle
      ? { is_active: !item.is_active }
      : Object.fromEntries(new FormData(e.currentTarget));
    const message = !toggle && validate(body);
    if (message) return setError(message);
    setBusy(true);
    try {
      if (item) await client.put(path + '/' + item.id, body);
      else await client.post(path, body);
      toast.success('Perubahan berhasil disimpan.');
      close();
      reload();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Gagal menyimpan perubahan.'));
      setBusy(false);
    }
  }
  return (
    <Dialog title={verb + ' ' + noun} close={close} busy={busy}>
      <form className="stack" onSubmit={save}>
        {toggle ? (
          <p>
            {verb} <b>{item.name || item.full_name}</b>?{' '}
            {noun === 'produk'
              ? 'Produk akan dihapus dari katalog aktif. Riwayat transaksi tetap tersimpan.'
              : item.is_active
                ? 'Pengguna akan kehilangan akses ke sistem.'
                : 'Pengguna dapat masuk kembali.'}
          </p>
        ) : (
          children
        )}
        <ErrorText>{error}</ErrorText>
        <Actions cancel={close} busy={busy} danger={toggle && item.is_active}>
          {toggle ? verb : 'Simpan'}
        </Actions>
      </form>
    </Dialog>
  );
}
