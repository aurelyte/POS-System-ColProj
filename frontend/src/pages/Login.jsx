import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Brand } from '../components/Sidebar';
import { Feedback, Password, ErrorText } from '../components/UI';
import client from '../api/client';
import { getApiErrorMessage } from '../utils/format';

export default function Login({ setup = false }) {
  const { isAuthenticated, login } = useAuth(),
    navigate = useNavigate();
  const [required, setRequired] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const params = new URLSearchParams(location.search);
  useEffect(() => {
    document.title = (setup ? 'Penyiapan awal' : 'Masuk') + ' · Midnight Meridian';
    if (!isAuthenticated)
      client
        .get('/auth/setup')
        .then((res) => setRequired(res.data.required))
        .catch(() => setError('Tidak dapat terhubung ke server.'));
  }, [setup, isAuthenticated]);
  if (isAuthenticated) return <Navigate to="/" replace />;
  if (required === null) return <Feedback error={error} reload={() => location.reload()} />;
  if (required !== setup) return <Navigate replace to={required ? '/setup' : '/login'} />;
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const form = Object.fromEntries(new FormData(e.currentTarget));
    setError('');
    if (!form.username.trim()) return setError('Masukkan nama pengguna.');
    if (setup && form.password !== form.confirm_password)
      return setError('Konfirmasi kata sandi tidak cocok.');
    setBusy(true);
    try {
      if (setup) {
        await client.post('/auth/setup', form);
        setRequired(false);
        navigate('/login?created=1', { replace: true });
      } else {
        const result = await login(form.username.trim(), form.password);
        if (!result.success) setError(result.message);
      }
    } catch (err) {
      if (err.response?.status === 409) setRequired(false);
      setError(getApiErrorMessage(err, 'Penyiapan gagal. Periksa koneksi Anda.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <div className="authBrand">
        <Brand />
        <div className="dial" aria-hidden="true">
          <i />
          <i />
        </div>
      </div>
      <form className="stack" onSubmit={submit} key={String(setup)}>
        <p className="eyebrow">Sistem kasir</p>
        <h1>{setup ? 'Penyiapan awal' : 'Masuk ke akun'}</h1>
        <p className="muted">
          {setup ? 'Buat akun pemilik pertama untuk toko Anda.' : 'Gunakan akun Midnight Meridian Anda.'}
        </p>
        {setup ? (
          <>
            <label>
              Kode penyiapan
              <input autoFocus name="secret" type="password" autoComplete="off" required />
              <small>Gunakan kode sekali pakai dari administrator server.</small>
            </label>
            <label>
              Nama lengkap
              <input required autoComplete="name" name="full_name" maxLength={100} />
            </label>
          </>
        ) : params.has('created') ? (
          <p className="notice" role="status">
            Akun pemilik berhasil dibuat. Silakan masuk.
          </p>
        ) : params.has('expired') ? (
          <ErrorText>Sesi berakhir. Silakan masuk kembali.</ErrorText>
        ) : null}
        <label>
          Nama pengguna
          <input
            autoFocus={!setup}
            name="username"
            autoComplete="username"
            required
            maxLength={50}
            pattern={setup ? '[a-zA-Z0-9._\\x2d]{3,50}' : undefined}
          />
          {setup && (
            <small>3–50 karakter berupa huruf, angka, titik, garis bawah, atau tanda hubung.</small>
          )}
        </label>
        <Password
          label="Kata sandi"
          name="password"
          required
          minLength={setup ? 12 : undefined}
          autoComplete={setup ? 'new-password' : 'current-password'}
          placeholder={setup ? 'Minimal 12 karakter' : ''}
        />
        {setup && <Password label="Konfirmasi kata sandi" name="confirm_password" required />}
        <ErrorText>{error}</ErrorText>
        <button className="btn primary" disabled={busy}>
          {busy ? (
            'Memproses…'
          ) : setup ? (
            <>
              <KeyRound />
              Buat akun pemilik
            </>
          ) : (
            <>
              Masuk
              <ArrowRight />
            </>
          )}
        </button>
      </form>
    </main>
  );
}
