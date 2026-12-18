import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatRupiah,
  todayDate,
  totals,
  getApiErrorMessage,
  calcItemSubtotal,
  calcReturnItemRefund,
} from '../src/utils/format.js';

describe('frontend/src/utils/format', () => {
  it('formatRupiah formats numbers and handles nullish inputs safely', () => {
    assert.equal(formatRupiah(0), 'Rp 0');
    assert.equal(formatRupiah(null), 'Rp 0');
    assert.equal(formatRupiah(undefined), 'Rp 0');
    assert.ok(formatRupiah(2500000).startsWith('Rp '));
    assert.ok(formatRupiah(2500000).includes('2'));
  });

  it('todayDate formats local date as YYYY-MM-DD', () => {
    const sample = new Date(2026, 10, 29, 0, 15, 0); // 2026-11-29 00:15 local
    assert.equal(todayDate(sample), '2026-11-29');
  });

  it('getApiErrorMessage prefers backend error, then message, then fallback', () => {
    assert.equal(
      getApiErrorMessage({ response: { data: { error: 'Stok habis', message: 'Other' } } }, 'Fallback'),
      'Stok habis',
    );
    assert.equal(
      getApiErrorMessage({ response: { data: { message: 'Legacy msg' } } }, 'Fallback'),
      'Legacy msg',
    );
    assert.equal(getApiErrorMessage({}, 'Fallback'), 'Fallback');
  });

  it('calcItemSubtotal applies product-level discount accurately', () => {
    assert.equal(calcItemSubtotal(250000, 2, 10), 450000);
    assert.equal(calcItemSubtotal(250000, 2, 0), 500000);
  });

  it('calcReturnItemRefund applies 30% deduction only for damaged condition', () => {
    assert.equal(
      calcReturnItemRefund({ unit_price: 200000, quantity: 2, condition: 'damaged' }),
      280000,
    );
    assert.equal(
      calcReturnItemRefund({ unit_price: 200000, quantity: 2, condition: 'unsuitable' }),
      400000,
    );
    assert.equal(calcReturnItemRefund({ unit_price: 200000, quantity: 2, condition: 'other' }), 400000);
  });
});

it('keeps checkout totals in sync with line discounts and server rounding', () => {
  assert.deepEqual(totals([]), { subtotal: 0, discount: 0, tax: 0, total: 0, count: 0 });
  assert.deepEqual(
    totals([
      { price: '100000', quantity: 2, discount_percent: '10.00' },
      { price: 50000, quantity: 1 },
    ]),
    { subtotal: 250000, discount: 20000, tax: 23000, total: 253000, count: 3 },
  );
  assert.equal(calcItemSubtotal(100.05, 1, 10), 90.04);
  assert.equal(calcReturnItemRefund({ unit_price: 100.03, quantity: 1, condition: 'damaged' }), 70.02);
});
