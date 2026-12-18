import { round } from './format.js';

export function setQuantity(lines, product, quantity) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > product.stock) return lines;
  const match = (line) => line.id === product.id;
  if (!quantity) return lines.filter((line) => !match(line));
  if (!lines.some(match)) return [...lines, { ...product, quantity }];
  return lines.map((line) => (match(line) ? { ...line, quantity } : line));
}

export function paymentState({ count, total }, amount, busy) {
  const change = round(Number(amount) - total);
  return {
    change,
    ready: !busy && count > 0 && amount !== '' && Number.isFinite(change) && Number(amount) >= total,
  };
}
