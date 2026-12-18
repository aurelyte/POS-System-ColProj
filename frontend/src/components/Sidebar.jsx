import { NavLink } from 'react-router-dom';
import { ChartColumn, LayoutDashboard, LogOut, ShoppingBag, Undo2, Users, Watch } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const owner = [
  ['dashboard', 'Dasbor', LayoutDashboard],
  ['produk', 'Produk', Watch],
  ['pengguna', 'Pengguna', Users],
  ['laporan', 'Laporan', ChartColumn],
];
const cashier = [
  ['transaksi', 'Transaksi', ShoppingBag],
  ['retur', 'Retur barang', Undo2],
];

export function Brand() {
  return (
    <div className="brand">
      <span className="logo">
        <img src="/logo.jpeg" alt="" />
      </span>
      <span>
        Midnight
        <br />
        Meridian
      </span>
    </div>
  );
}
export default function Sidebar({ close }) {
  const { isOwner, user, logout } = useAuth();
  return (
    <aside>
      <Brand />
      <p className="eyebrow">{isOwner ? 'Manajemen' : 'Operasional'}</p>
      <nav aria-label="Menu utama">
        {(isOwner ? owner : cashier).map(([path, label, Icon]) => (
          <NavLink key={path} to={'/' + path} onClick={close}>
            <Icon />
            {label}
          </NavLink>
        ))}
      </nav>
      <footer>
        <div className="row">
          <span className="avatar">{user.full_name.slice(0, 1).toUpperCase()}</span>
          <div>
            <b>{user.full_name}</b>
            <small>{isOwner ? 'Pemilik' : 'Kasir'}</small>
          </div>
        </div>
        <button onClick={logout}>
          <LogOut />
          Keluar
        </button>
      </footer>
    </aside>
  );
}
