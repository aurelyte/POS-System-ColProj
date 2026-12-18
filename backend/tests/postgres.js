// Explicit opt-in. Only touch random schemas inside a dedicated test database.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const sql = require('node:fs').readFileSync(require.resolve('../database/init.sql'), 'utf8');

if (!/^mm_test_[a-z0-9_]+$/.test(process.env.DB_NAME || '')) {
  throw new Error('Gunakan basis data uji terpisah dengan nama mm_test_...');
}
const schema = 'qa_' + randomBytes(10).toString('hex');
process.env.PGOPTIONS = '-c search_path=' + schema;
process.env.JWT_SECRET = randomBytes(32).toString('hex');
const pool = require('../config/db');
const { initialize, issueSecret } = require('../database/installation');
const app = require('../server');

test('upgrade, bootstrap, access, sale and returns on PostgreSQL', async (t) => {
  await pool.query('CREATE SCHEMA ' + schema);
  t.after(async () => {
    await pool.query('DROP SCHEMA ' + schema + ' CASCADE');
    await pool.end();
  });
  await pool.query(sql);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => server.close());
  let token;
  async function api(path, body, method = body ? 'POST' : 'GET') {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method,
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    });
    return { status: response.status, ...(await response.json()) };
  }
  const setup = 'auth/setup';
  const password = randomBytes(20).toString('hex');
  const owner = {
    username: 'nara',
    full_name: 'Nara',
    password,
    confirm_password: password,
    role: 'kasir',
  };
  const snapshot = async () =>
    Promise.all(
      ['users', 'products', 'transactions', 'returns'].map(
        async (table) => (await pool.query('SELECT * FROM ' + table + ' ORDER BY 1')).rows,
      ),
    );
  assert.deepEqual(await snapshot(), [[], [], [], []]);
  await initialize();
  assert.deepEqual(await api(setup), { status: 200, required: true });
  assert.equal((await api(setup, owner)).status, 403);
  const stale = await issueSecret();
  owner.secret = await issueSecret();
  assert.equal((await api(setup, { ...owner, secret: stale })).status, 403);
  for (const bad of [
    { username: '' },
    { full_name: ' ' },
    { password: 'short', confirm_password: 'short' },
    { confirm_password: 'other' },
  ]) {
    assert.equal((await api(setup, { ...owner, ...bad })).status, 400);
  }
  const attempts = await Promise.all([api(setup, owner), api(setup, owner)]);
  assert.deepEqual(attempts.map((r) => r.status).sort(), [201, 409]);
  const [[user]] = await snapshot();
  assert.equal(user.role, 'owner');
  assert.ok(await bcrypt.compare(password, user.password_hash));
  assert.equal((await api(setup, owner)).status, 409);
  await assert.rejects(issueSecret);
  const login = async (username) => (await api('auth/login', { username, password })).token;
  token = await login(owner.username);
  assert.ok(token);
  assert.equal((await api('users/' + user.id, { role: 'kasir' }, 'PUT')).status, 400);
  const dashboard = (await api('dashboard')).data;
  assert.equal(dashboard.today_revenue, 0);
  assert.deepEqual(dashboard.recent_transactions, []);
  const report = (await api('reports/daily')).data;
  assert.equal(Number(report.summary.total_revenue), 0);
  assert.deepEqual(report.transactions, []);
  const cashier = (
    await api('users', { username: 'bayu', full_name: 'Bayu', role: 'kasir', password })
  ).data;
  const product = (
    await api('products', {
      name: 'Arloji',
      brand: 'Senja',
      category_id: 1,
      stock: 2,
      price: 100000,
      discount_percent: 10,
    })
  ).data;
  token = await login(cashier.username);
  for (const path of ['users', 'dashboard', 'reports/daily'])
    assert.equal((await api(path)).status, 403);
  const sale = { items: [{ product_id: product.id, quantity: 2 }], payment_amount: 200000 };
  assert.equal((await api('transactions', { ...sale, payment_amount: 197999 })).status, 400);
  const tx = (await api('transactions', sale)).data;
  assert.equal(+tx.total_amount, 198000);
  assert.equal((await api('transactions', sale)).status, 400);
  const item = { transaction_item_id: product.id, quantity: 1, condition: 'damaged' };
  const ret = {
    transaction_id: tx.id,
    return_reason: 'Cacat',
    return_type: 'refund',
    items: [item],
  };
  const partial = (await api('returns', ret)).data;
  assert.equal(partial.transaction_status, 'partially_returned');
  assert.equal(+partial.total_refund_amount, 70000);
  assert.equal((await api('transactions/' + tx.id)).data.items[0].remaining, 1);
  assert.equal((await api('returns', { ...ret, items: [item, item] })).status, 400);
  assert.equal(
    (await api('returns', { ...ret, return_type: 'exchange' })).data.transaction_status,
    'fully_returned',
  );
  assert.equal((await api('products')).data[0].stock, 2);

  // Simulate a legacy schema with real history and no installation record.
  const before = await snapshot();
  await pool.query('DROP TABLE installation');
  await pool.query(sql);
  await initialize();
  await initialize();
  assert.deepEqual(await snapshot(), before);
  assert.ok(await login(owner.username));
  assert.equal((await api(setup)).required, false);
  await pool.query('UPDATE users SET is_active = false');
  assert.equal((await api('products')).status, 401);
  await initialize();
  assert.equal((await api(setup, owner)).status, 409);
  await assert.rejects(issueSecret);
});
