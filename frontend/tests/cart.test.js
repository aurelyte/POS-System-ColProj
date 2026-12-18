import { it } from 'node:test';
import assert from 'node:assert/strict';
import { setQuantity, paymentState } from '../src/utils/cart.js';

it('enforces stock, preserves other lines and removes a zero quantity', () => {
  const watch = { id: 1, stock: 2 };
  const other = { id: 2, stock: 1, quantity: 1 };
  const lines = setQuantity([other], watch, 1);
  for (const invalid of [3, -1, 1.5]) assert.equal(setQuantity(lines, watch, invalid), lines);
  assert.deepEqual(setQuantity(lines, watch, 2), [other, { ...watch, quantity: 2 }]);
  assert.deepEqual(setQuantity(lines, watch, 0), [other]);
  assert.equal(lines[1].quantity, 1);
});
it('requires an explicit payment and prevents a second checkout while saving', () => {
  const cart = { count: 2, total: 27500 };
  assert.equal(paymentState(cart, '', false).ready, false);
  assert.deepEqual(paymentState(cart, '20000', false), { change: -7500, ready: false });
  assert.deepEqual(paymentState(cart, '30000', false), { change: 2500, ready: true });
  assert.equal(paymentState(cart, '30000', true).ready, false);
  assert.equal(paymentState({ count: 0, total: 0 }, '0', false).ready, false);
});
