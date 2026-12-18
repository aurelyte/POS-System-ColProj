import { useEffect, useLayoutEffect, useId, useRef, useState } from 'react';
import { CircleAlert, Eye, EyeOff, Inbox, LoaderCircle, Minus, Plus, Search, X } from 'lucide-react';
import client from '../api/client';
import { getApiErrorMessage } from '../utils/format';

export function useData(path) {
  const [state, setState] = useState({});
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({});
    client
      .get(path, { signal: controller.signal })
      .then(({ data }) => setState({ data: data.data }))
      .catch((e) => {
        if (!controller.signal.aborted)
          setState({ error: getApiErrorMessage(e, 'Data tidak dapat dimuat. Periksa koneksi Anda.') });
      });
    return () => controller.abort();
  }, [path, revision]);
  return { ...state, reload: () => refresh((n) => n + 1) };
}

export function Empty({ children, icon: Icon = Inbox }) {
  return (
    <div className="empty">
      <Icon size={30} />
      {children}
    </div>
  );
}
export function Feedback({ data, error, reload }) {
  if (error)
    return (
      <Empty icon={CircleAlert}>
        <ErrorText>{error}</ErrorText>
        <button className="btn" onClick={reload}>
          Coba lagi
        </button>
      </Empty>
    );
  if (!data)
    return (
      <div className="empty" role="status">
        <LoaderCircle className="animate-spin" />
        Memuat data…
      </div>
    );
  return null;
}
export function ErrorText({ children }) {
  return children ? (
    <p className="error" role="alert">
      {children}
    </p>
  ) : null;
}

export function IconButton({ label, icon: Icon, ...props }) {
  return (
    <button type="button" className="icon" title={label} aria-label={label} {...props}>
      <Icon />
    </button>
  );
}
export function Password({ label, ...props }) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="inside">
        <input id={id} type={visible ? 'text' : 'password'} autoComplete="new-password" {...props} />
        <IconButton
          label={(visible ? 'Sembunyikan ' : 'Tampilkan ') + label.toLowerCase()}
          icon={visible ? EyeOff : Eye}
          onClick={() => setVisible(!visible)}
        />
      </div>
    </div>
  );
}
export function SearchBox({ placeholder, ...props }) {
  return (
    <div className="inside search">
      <Search />
      <input type="search" aria-label={placeholder} placeholder={placeholder} {...props} />
    </div>
  );
}
export function Dialog({ title, children, close, busy = false, variant = '' }) {
  const ref = useRef(null),
    id = useId();
  function keepFocus(e) {
    if (e.key !== 'Tab') return;
    const controls = ref.current.querySelectorAll(
      'a[href],button:enabled,input:enabled,select:enabled,textarea:enabled',
    );
    const first = controls[0],
      last = controls[controls.length - 1];
    if (e.target === (e.shiftKey ? first : last)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  }
  useLayoutEffect(() => {
    const el = ref.current;
    el.showModal();
    el.querySelector('input:enabled')?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onKeyDown={keepFocus}
      aria-labelledby={id}
      className={variant}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="between dialogHead">
        <h2 id={id}>{title}</h2>
        <IconButton icon={X} label="Tutup" disabled={busy} onClick={close} />
      </div>
      {children}
    </dialog>
  );
}
export function Actions({ cancel, busy, children, danger, disabled }) {
  return (
    <div className="actions">
      <button type="button" disabled={busy} onClick={cancel} className="btn">
        Batal
      </button>
      <button disabled={busy || disabled} className={danger ? 'btn danger' : 'btn primary'}>
        {busy ? 'Memproses…' : children}
      </button>
    </div>
  );
}
export function Quantity({ value, max, change, name }) {
  return (
    <div className="quantity">
      <IconButton
        label={'Kurangi ' + name}
        icon={Minus}
        disabled={value <= 1}
        onClick={() => change(value - 1)}
      />
      <b>{value}</b>
      <IconButton
        label={'Tambah ' + name}
        icon={Plus}
        disabled={value >= max}
        onClick={() => change(value + 1)}
      />
    </div>
  );
}
export function Stock({ value }) {
  return (
    <span className={'badge ' + (!value ? 'red' : value <= 5 ? 'amber' : 'green')}>
      {!value ? 'Habis' : value <= 5 ? value + ' tersisa' : value + ' unit'}
    </span>
  );
}
export const statuses = {
  completed: 'Selesai',
  partially_returned: 'Retur sebagian',
  fully_returned: 'Retur penuh',
};
export function Status({ value }) {
  return (
    <span
      className={
        'badge ' + (value === 'completed' ? 'green' : value === 'fully_returned' ? 'red' : 'amber')
      }
    >
      {statuses[value]}
    </span>
  );
}
export function Metrics({ items }) {
  return (
    <div className="metrics">
      {items.map(([Icon, label, value]) => (
        <section className="panel" key={label}>
          <div className="row">
            <span className="symbol">
              <Icon />
            </span>
            {label}
          </div>
          <strong>{value}</strong>
        </section>
      ))}
    </div>
  );
}
export function Table({ title, headers, children, action }) {
  return (
    <section className="panel">
      <div className="between panelHead">
        <h2>{title}</h2>
        {action}
      </div>
      <div className="scroll" tabIndex={0} role="region" aria-label={title}>
        <table aria-label={title}>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h} className={h.startsWith('#') ? 'num' : ''}>
                  {h.replace(/^#/, '')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </section>
  );
}
