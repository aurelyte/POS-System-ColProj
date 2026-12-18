import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData, Feedback, Password, Table } from '../components/UI';
import { Management, RowActions } from '../components/Management';
import { formatDate } from '../utils/format';

function validate(body) {
  if (!body.full_name.trim() || body.username?.trim() === '') return 'Nama wajib diisi.';
  if (body.password !== body.confirm_password) return 'Konfirmasi kata sandi tidak cocok.';
  delete body.confirm_password;
  if (!body.password) delete body.password;
}
export default function Pengguna() {
  const { user } = useAuth(),
    users = useData('/users');
  const [editor, edit] = useState(null);
  const item = editor?.item;
  if (!users.data) return <Feedback {...users} />;
  return (
    <>
      <Table
        title={'Akun pengguna (' + users.data.length + ')'}
        action={
          <button className="btn primary" onClick={() => edit({})}>
            <UserPlus />
            Tambah pengguna
          </button>
        }
        headers={['Nama lengkap', 'Nama pengguna', 'Peran', 'Status', 'Dibuat', '#Tindakan']}
      >
        {users.data.map((u) => (
          <tr key={u.id}>
            <td className="wrap">
              <b>{u.full_name}</b>
              {u.id === user.id && <small>Akun Anda</small>}
            </td>
            <td className="wrap">{u.username}</td>
            <td>
              {u.role === 'owner' ? (
                <span className="badge amber">Pemilik</span>
              ) : (
                <span className="badge">Kasir</span>
              )}
            </td>
            <td>
              <span className={'badge ' + (u.is_active ? 'green' : 'red')}>
                {u.is_active ? 'Aktif' : 'Nonaktif'}
              </span>
            </td>
            <td>{formatDate(u.created_at)}</td>
            <td>
              <RowActions item={u} edit={edit} self={u.id === user.id} />
            </td>
          </tr>
        ))}
      </Table>
      {editor && (
        <Management
          path="/users"
          editor={editor}
          close={() => edit(null)}
          reload={users.reload}
          validate={validate}
        >
          <label>
            Nama lengkap
            <input name="full_name" required defaultValue={item?.full_name} maxLength={100} />
          </label>
          <div className="fields">
            <label>
              Nama pengguna
              <input
                name="username"
                required
                disabled={!!item}
                autoComplete="off"
                defaultValue={item?.username}
                maxLength={50}
              />
            </label>
            <label>
              Peran
              <select name="role" disabled={item?.id === user.id} defaultValue={item?.role || 'kasir'}>
                <option value="kasir">Kasir</option>
                <option value="owner">Pemilik</option>
              </select>
            </label>
          </div>
          <small>
            {item ? 'Kosongkan kedua kolom untuk mempertahankan kata sandi. ' : ''}Kata sandi minimal 6
            karakter dan maksimal 72 bita.
          </small>
          <Password
            label={item ? 'Kata sandi baru' : 'Kata sandi'}
            name="password"
            minLength={6}
            required={!item}
          />
          <Password label="Konfirmasi kata sandi" name="confirm_password" required={!item} />
        </Management>
      )}
    </>
  );
}
