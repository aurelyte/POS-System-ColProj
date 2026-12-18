import toast from 'react-hot-toast';
import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { CalendarDays, Menu } from 'lucide-react';
import { Dialog, IconButton } from './UI';
import Sidebar from './Sidebar';
const titles = {
  '/dashboard': 'Dasbor',
  '/produk': 'Manajemen produk',
  '/pengguna': 'Manajemen pengguna',
  '/laporan': 'Laporan harian',
  '/transaksi': 'Transaksi',
  '/retur': 'Retur barang',
};
export default function Layout({ children }) {
  const [drawer, open] = useState(false);
  const { pathname, state } = useLocation();
  const [date, setDate] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setDate(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (state?.denied) toast.error('Halaman tersebut hanya dapat diakses pemilik.');
    document.title = titles[pathname] + ' · Midnight Meridian';
    window.scrollTo(0, 0);
  }, [pathname, state]);
  return (
    <div className="shell">
      <Sidebar />
      {drawer && (
        <Dialog title="Menu" close={() => open(false)} variant="drawer">
          <Sidebar close={() => open(false)} />
        </Dialog>
      )}
      <main>
        <header className="between">
          <div className="row">
            <IconButton icon={Menu} label="Buka menu" onClick={() => open(true)} />
            <h1>{titles[pathname]}</h1>
          </div>
          <time className="row">
            <CalendarDays />
            {date.toLocaleDateString('id-ID', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </time>
        </header>
        {children}
      </main>
    </div>
  );
}
