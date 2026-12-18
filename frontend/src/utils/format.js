export function formatRupiah(number) {
  const num = Number(number) || 0;
  return 'Rp ' + num.toLocaleString('id-ID');
}

export function formatDateTime(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatReceiptDateTime(dateStr) {
  const d = new Date(dateStr);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hour = String(d.getHours()).padStart(2, '0');
  const minute = String(d.getMinutes()).padStart(2, '0');
  const second = String(d.getSeconds()).padStart(2, '0');
  return `${day}/${month}/${year} ${hour}:${minute}:${second}`;
}

export function formatDate(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function formatTime(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function todayDate(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getApiErrorMessage(err, fallback) {
  return err?.response?.data?.error || err?.response?.data?.message || fallback;
}

// Mirror the server's DECIMAL(15,2) rounding at each calculation step.
export const round = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export function calcItemSubtotal(price, qty, discPct) {
  const gross = price * qty;
  return round(gross - round(gross * ((Number(discPct) || 0) / 100)));
}
export function totals(lines) {
  const subtotal = round(lines.reduce((sum, i) => sum + i.price * i.quantity, 0));
  const net = round(
    lines.reduce((sum, i) => sum + calcItemSubtotal(i.price, i.quantity, i.discount_percent), 0),
  );
  const tax = round(net * 0.1);
  return {
    subtotal,
    discount: round(subtotal - net),
    tax,
    total: round(net + tax),
    count: lines.reduce((n, i) => n + i.quantity, 0),
  };
}
export function calcReturnItemRefund(item) {
  return round(item.unit_price * item.quantity * (item.condition === 'damaged' ? 0.7 : 1));
}
export const conditions = { unsuitable: 'Tidak sesuai', damaged: 'Rusak (−30%)', other: 'Lainnya' };
