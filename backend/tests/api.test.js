const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test_jwt_secret_for_automated_suite_32chars';
process.env.NODE_ENV = 'test';

// Install mock pool into require.cache before loading controllers/server
const dbModulePath = require.resolve('../config/db');
let mockQueryHandler = async () => ({ rows: [], rowCount: 0 });
let mockConnectHandler = null;

const mockPool = {
  query: (sql, params) => {
    if (sql.includes('FROM users WHERE id = $1 AND is_active')) {
      const user = [ownerUser, kasirUser].find(u => u.id === params[0]);
      return Promise.resolve({ rowCount: user ? 1 : 0, rows: [user] });
    }
    return mockQueryHandler(sql, params);
  },
  connect: (...args) => {
    if (mockConnectHandler) return mockConnectHandler(...args);
    return Promise.resolve({
      query: (...qArgs) => mockQueryHandler(...qArgs),
      release: () => {},
    });
  },
  on: () => {},
};

require.cache[dbModulePath] = {
  id: dbModulePath,
  filename: dbModulePath,
  loaded: true,
  exports: mockPool,
};

const app = require('../server');

let server;
let baseUrl;

function makeToken(user) {
  return jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '1h' });
}

const ownerUser = { id: 1, username: 'owner', full_name: 'Owner Test', role: 'owner' };
const kasirUser = { id: 2, username: 'kasir1', full_name: 'Kasir Test', role: 'kasir' };

async function request(method, path, { body, rawBody, token } = {}) {
  const url = new URL(path, baseUrl);
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  let payload = null;
  if (rawBody !== undefined) {
    payload = rawBody;
    headers['Content-Type'] = 'application/json';
  } else if (body !== undefined) {
    payload = JSON.stringify(body);
    headers['Content-Type'] = 'application/json';
  }

  return new Promise((resolve, reject) => {
    const req = http.request(url, { method, headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          json = JSON.parse(text);
        } catch {
          json = null;
        }
        resolve({ status: res.statusCode, body: json, text });
      });
    });
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

describe('POS Backend API Integration Tests (Mocked DB)', () => {
  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    mockQueryHandler = async () => ({ rows: [], rowCount: 0 });
    mockConnectHandler = null;
  });

  describe('Health, 404, and JSON parsing', () => {
    it('GET /api/health returns 200', async () => {
      const res = await request('GET', '/api/health');
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
    });

    it('GET /api/nonexistent returns 404', async () => {
      const res = await request('GET', '/api/nonexistent');
      assert.equal(res.status, 404);
      assert.equal(res.body.success, false);
    });

    it('POST with malformed JSON returns 400', async () => {
      const res = await request('POST', '/api/auth/login', { rawBody: '{bad-json' });
      assert.equal(res.status, 400);
      assert.equal(res.body.success, false);
    });
  });

  describe('Authentication & RBAC', () => {
    it('rejects empty or non-string login credentials with 400', async () => {
      const r1 = await request('POST', '/api/auth/login', { body: { username: '  ', password: '123' } });
      assert.equal(r1.status, 400);

      const r2 = await request('POST', '/api/auth/login', { body: { username: ['admin'], password: 123 } });
      assert.equal(r2.status, 400);
    });

    it('authenticates active user and returns JWT token', async () => {
      const hash = await bcrypt.hash('admin123', 4);
      mockQueryHandler = async () => ({
        rowCount: 1,
        rows: [{ id: 1, username: 'owner', password_hash: hash, full_name: 'Sesilia', role: 'owner' }],
      });

      const res = await request('POST', '/api/auth/login', {
        body: { username: ' owner ', password: 'admin123' },
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.ok(res.body.token);
      assert.equal(res.body.user.role, 'owner');
    });

    it('rejects missing, invalid, and expired tokens with 401', async () => {
      const noToken = await request('GET', '/api/auth/me');
      assert.equal(noToken.status, 401);

      const badToken = await request('GET', '/api/auth/me', { token: 'invalid.token.value' });
      assert.equal(badToken.status, 401);

      const expired = jwt.sign(kasirUser, process.env.JWT_SECRET, { expiresIn: -10 });
      const expRes = await request('GET', '/api/auth/me', { token: expired });
      assert.equal(expRes.status, 401);
    });

    it('enforces owner-only routes against kasir role with 403', async () => {
      const token = makeToken(kasirUser);
      const [usersRes, prodPostRes, repRes] = await Promise.all([
        request('GET', '/api/users', { token }),
        request('POST', '/api/products', { token, body: {} }),
        request('GET', '/api/reports/daily', { token }),
      ]);
      assert.equal(usersRes.status, 403);
      assert.equal(prodPostRes.status, 403);
      assert.equal(repRes.status, 403);
    });
  });

  describe('Categories', () => {
    it('GET /api/categories returns static categories with counts', async () => {
      mockQueryHandler = async () => ({
        rows: [{ category_id: 1, cnt: '3' }, { category_id: 3, cnt: '1' }],
        rowCount: 2,
      });
      const res = await request('GET', '/api/categories', { token: makeToken(kasirUser) });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.length, 3);
      assert.equal(res.body.data[0].total_products, 3);
      assert.equal(res.body.data[1].total_products, 0);
      assert.equal(res.body.data[2].total_products, 1);
    });

    it('POST /api/categories is forbidden (403) even for owner', async () => {
      const res = await request('POST', '/api/categories', {
        token: makeToken(ownerUser),
        body: { name: 'Test' },
      });
      assert.equal(res.status, 403);
    });
  });

  describe('Products', () => {
    it('validates product IDs and query filters cleanly', async () => {
      const token = makeToken(ownerUser);

      const badId = await request('GET', '/api/products/abc', { token });
      assert.equal(badId.status, 400);

      const badCat = await request('GET', '/api/products?category_id=xyz', { token });
      assert.equal(badCat.status, 400);

      const lokalRes = await request('GET', '/api/products?brand_origin=lokal', { token });
      assert.equal(lokalRes.status, 200);
      assert.deepEqual(lokalRes.body.data, []);
    });

    it('validates createProduct payload (rejects missing category, NaN price, negative stock)', async () => {
      const token = makeToken(ownerUser);

      const noCat = await request('POST', '/api/products', {
        token,
        body: { name: 'Watch', brand: 'Casio', price: 100000, stock: 5 },
      });
      assert.equal(noCat.status, 400);

      const nanPrice = await request('POST', '/api/products', {
        token,
        body: { name: 'Watch', brand: 'Casio', price: 'abc', stock: 5, category_id: 1 },
      });
      assert.equal(nanPrice.status, 400);

      const negStock = await request('POST', '/api/products', {
        token,
        body: { name: 'Watch', brand: 'Casio', price: 100000, stock: -2, category_id: 1 },
      });
      assert.equal(negStock.status, 400);
    });

    it('creates product and maps category metadata', async () => {
      mockQueryHandler = async () => ({
        rowCount: 1,
        rows: [
          {
            id: 10,
            name: 'Seiko Pro',
            brand: 'Seiko',
            model_type: 'SPB143',
            price: '5000000.00',
            discount_percent: '10.00',
            stock: 4,
            warranty_months: 24,
            category_id: 1,
            is_active: true,
          },
        ],
      });

      const res = await request('POST', '/api/products', {
        token: makeToken(ownerUser),
        body: {
          name: 'Seiko Pro',
          brand: 'Seiko',
          model_type: 'SPB143',
          price: 5000000,
          stock: 4,
          warranty_months: 24,
          category_id: 1,
          discount_percent: 10,
        },
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.category_name, 'Jam Tangan Analog');
      assert.equal(res.body.data.watch_type, 'analog');
    });

    it('updates, patches stock, and soft-deletes a product', async () => {
      const token = makeToken(ownerUser);
      mockQueryHandler = async (sql) => {
        if (sql.startsWith('SELECT id FROM products')) {
          return { rowCount: 1, rows: [{ id: 10, name: 'Seiko Pro' }] };
        }
        if (sql.startsWith('SELECT id, name FROM products')) {
          return { rowCount: 1, rows: [{ id: 10, name: 'Seiko Pro' }] };
        }
        if (sql.startsWith('UPDATE products SET')) {
          return {
            rowCount: 1,
            rows: [{ id: 10, name: 'Seiko Pro V2', brand: 'Seiko', stock: 12, category_id: 1, is_active: true }],
          };
        }
        return { rowCount: 0, rows: [] };
      };

      const putRes = await request('PUT', '/api/products/10', {
        token,
        body: { name: 'Seiko Pro V2', stock: 12 },
      });
      assert.equal(putRes.status, 200);
      assert.equal(putRes.body.data.name, 'Seiko Pro V2');

      const badStock = await request('PATCH', '/api/products/10/stock', {
        token,
        body: { stock: -1 },
      });
      assert.equal(badStock.status, 400);

      const patchStock = await request('PATCH', '/api/products/10/stock', {
        token,
        body: { stock: 12 },
      });
      assert.equal(patchStock.status, 200);
      assert.equal(patchStock.body.data.stock, 12);

      const delRes = await request('DELETE', '/api/products/10', { token });
      assert.equal(delRes.status, 200);
    });
  });

  describe('Users', () => {
    it('creates a new user and validates duplicate/short password', async () => {
      const token = makeToken(ownerUser);

      const shortPw = await request('POST', '/api/users', {
        token,
        body: { username: 'kasir3', password: '123', full_name: 'Kasir Tiga', role: 'kasir' },
      });
      assert.equal(shortPw.status, 400);

      mockQueryHandler = async (sql) => {
        if (sql.startsWith('SELECT id FROM users WHERE username')) {
          return { rowCount: 0, rows: [] };
        }
        return {
          rowCount: 1,
          rows: [{ id: 4, username: 'kasir3', full_name: 'Kasir Tiga', role: 'kasir', is_active: true }],
        };
      };

      const created = await request('POST', '/api/users', {
        token,
        body: { username: 'kasir3', password: 'password123', full_name: 'Kasir Tiga', role: 'kasir' },
      });
      assert.equal(created.status, 201);
      assert.equal(created.body.data.username, 'kasir3');
    });

    it('prevents self-deactivation via DELETE and PUT', async () => {
      const token = makeToken(ownerUser);

      const delSelf = await request('DELETE', '/api/users/1', { token });
      assert.equal(delSelf.status, 400);

      mockQueryHandler = async () => ({ rowCount: 1, rows: [{ id: 1 }] });
      const putSelf = await request('PUT', '/api/users/1', {
        token,
        body: { is_active: false },
      });
      assert.equal(putSelf.status, 400);
    });
  });

  describe('Transactions', () => {
    it('validates pagination, date filter, and transaction ID', async () => {
      const token = makeToken(kasirUser);

      const badPage = await request('GET', '/api/transactions?page=0', { token });
      assert.equal(badPage.status, 400);

      const badDate = await request('GET', '/api/transactions?date=2026-02-30', { token });
      assert.equal(badDate.status, 400);

      const badId = await request('GET', '/api/transactions/not-an-id', { token });
      assert.equal(badId.status, 400);
    });

    it('rejects NaN payment_amount and aggregates duplicate product_id stock checks', async () => {
      const token = makeToken(kasirUser);

      const nanPay = await request('POST', '/api/transactions', {
        token,
        body: { items: [{ product_id: 1, quantity: 1 }], payment_amount: 'abc' },
      });
      assert.equal(nanPay.status, 400);

      const executedSql = [];
      mockConnectHandler = async () => ({
        query: async (sql) => {
          executedSql.push(sql.trim());
          if (sql.includes('FOR UPDATE')) {
            return {
              rowCount: 1,
              rows: [{ id: 1, name: 'Seiko 5', brand: 'Seiko', price: '1000000', discount_percent: '0', stock: 3 }],
            };
          }
          return { rows: [], rowCount: 0 };
        },
        release: () => {},
      });

      // Sending product_id: 1 twice (2 + 2 = 4 > stock 3) must fail and rollback
      const dupOverStock = await request('POST', '/api/transactions', {
        token,
        body: {
          items: [
            { product_id: 1, quantity: 2 },
            { product_id: 1, quantity: 2 },
          ],
          payment_amount: 5000000,
        },
      });
      assert.equal(dupOverStock.status, 400);
      assert.ok(dupOverStock.body.error.includes('tidak mencukupi'));
      assert.ok(executedSql.includes('BEGIN'));
      assert.ok(executedSql.includes('ROLLBACK'));
    });

    it('creates atomic transaction with item discount + 10% tax and decrements stock', async () => {
      const queries = [];
      mockConnectHandler = async () => ({
        query: async (sql, params) => {
          queries.push({ sql: sql.trim(), params });
          if (sql.includes('FROM products')) {
            return {
              rowCount: 1,
              rows: [
                {
                  id: 2,
                  name: 'Casio F-91W',
                  brand: 'Casio',
                  price: '250000',
                  discount_percent: '10',
                  stock: 10,
                },
              ],
            };
          }
          if (sql.includes('TO_CHAR(CURRENT_DATE')) {
            return { rowCount: 1, rows: [{ date_str: '20261129', max_seq: '4' }] };
          }
          if (sql.includes('INSERT INTO transactions')) {
            return {
              rowCount: 1,
              rows: [
                {
                  id: 99,
                  transaction_number: params[0],
                  subtotal: params[3],
                  tax_percent: params[6],
                  tax_amount: params[7],
                  total_amount: params[8],
                  payment_amount: params[9],
                  change_amount: params[10],
                  items: JSON.parse(params[12]),
                },
              ],
            };
          }
          return { rows: [], rowCount: 1 };
        },
        release: () => {},
      });

      // 2 * 250,000 * 0.9 = 450,000 subtotal + 10% tax (45,000) = 495,000 total
      const res = await request('POST', '/api/transactions', {
        token: makeToken(kasirUser),
        body: {
          items: [{ product_id: 2, quantity: 2 }],
          payment_amount: 500000,
          customer_name: 'Andi',
        },
      });

      assert.equal(res.status, 201);
      assert.equal(res.body.data.transaction_number, 'TRX20261129-0005');
      assert.equal(res.body.data.subtotal, 450000);
      assert.equal(res.body.data.tax_amount, 45000);
      assert.equal(res.body.data.total_amount, 495000);
      assert.equal(res.body.data.change_amount, 5000);

      const stockUpdate = queries.find((q) => q.sql.startsWith('UPDATE products SET stock = stock -'));
      assert.deepEqual(stockUpdate.params, [2, 2]);
      assert.ok(queries.some((q) => q.sql === 'COMMIT'));
    });
  });

  describe('Returns', () => {
    it('rejects invalid return IDs and over-returns', async () => {
      const token = makeToken(kasirUser);

      const badGet = await request('GET', '/api/returns/abc_RET1', { token });
      assert.equal(badGet.status, 400);

      mockConnectHandler = async () => ({
        query: async (sql) => {
          if (sql.includes('FROM transactions')) {
            return {
              rowCount: 1,
              rows: [
                {
                  id: 1,
                  status: 'partially_returned',
                  items: [{ product_id: 2, product_name: 'Casio F-91W', quantity: 2, unit_price: 250000 }],
                },
              ],
            };
          }
          if (sql.includes('FROM returns')) {
            return {
              rowCount: 1,
              rows: [{ items: [{ product_id: 2, quantity: 1 }] }],
            };
          }
          return { rows: [], rowCount: 0 };
        },
        release: () => {},
      });

      // Already returned 1 of 2, trying to return 2 more must fail
      const overReturn = await request('POST', '/api/returns', {
        token,
        body: {
          transaction_id: 1,
          return_reason: 'Rusak',
          return_type: 'refund',
          items: [{ transaction_item_id: 2, quantity: 2, condition: 'damaged' }],
        },
      });
      assert.equal(overReturn.status, 400);
      assert.ok(overReturn.body.error.includes('melebihi'));
    });

    it('processes damaged return with 30% deduction, restores stock, and marks fully_returned', async () => {
      const queries = [];
      mockConnectHandler = async () => ({
        query: async (sql, params) => {
          queries.push({ sql: sql.trim(), params });
          if (sql.includes('FROM transactions')) {
            return {
              rowCount: 1,
              rows: [
                {
                  id: 1,
                  status: 'completed',
                  items: [{ product_id: 2, product_name: 'Casio F-91W', quantity: 2, unit_price: 250000 }],
                },
              ],
            };
          }
          if (sql.includes('TO_CHAR(CURRENT_DATE')) {
            return { rowCount: 1, rows: [{ date_str: '20261129', max_seq: '0' }] };
          }
          if (sql.includes('FROM returns')) {
            return { rowCount: 0, rows: [] };
          }
          if (sql.includes('INSERT INTO returns')) {
            return {
              rowCount: 1,
              rows: [
                {
                  transaction_id: params[0],
                  return_number: params[1],
                  return_type: params[4],
                  total_refund_amount: params[5],
                  status: 'approved',
                },
              ],
            };
          }
          return { rows: [], rowCount: 1 };
        },
        release: () => {},
      });

      const res = await request('POST', '/api/returns', {
        token: makeToken(kasirUser),
        body: {
          transaction_id: 1,
          return_reason: 'Layar retak',
          return_type: 'refund',
          items: [{ transaction_item_id: 2, quantity: 2, condition: 'damaged' }],
        },
      });

      assert.equal(res.status, 201);
      assert.equal(res.body.data.return_number, 'RET20261129-0001');
      // 2 * 250,000 * 0.7 = 350,000
      assert.equal(res.body.data.total_refund_amount, 350000);
      assert.equal(res.body.data.transaction_status, 'fully_returned');

      const stockRestore = queries.find((q) => q.sql.startsWith('UPDATE products SET stock = stock +'));
      assert.deepEqual(stockRestore.params, [2, 2]);
      assert.ok(queries.some((q) => q.sql === 'COMMIT'));
    });
  });

  describe('Dashboard & Reports', () => {
    it('GET /api/dashboard returns summary metrics and mapped low-stock products', async () => {
      mockQueryHandler = async (sql) => {
        if (sql.includes('today_revenue')) return { rowCount: 1, rows: [{ today_revenue: '1250000' }] };
        if (sql.includes('today_transactions')) return { rowCount: 1, rows: [{ today_transactions: '3' }] };
        if (sql.includes('today_items_sold')) return { rowCount: 1, rows: [{ today_items_sold: '4' }] };
        if (sql.includes('today_returns')) return { rowCount: 1, rows: [{ today_returns: '1' }] };
        if (sql.includes('total_products')) return { rowCount: 1, rows: [{ total_products: '5' }] };
        if (sql.includes('stock <= 5')) {
          return {
            rowCount: 1,
            rows: [{ id: 1, name: 'Seiko 5', brand: 'Seiko', model_type: 'SNXS79K', stock: 2, price: '2500000', category_id: 1 }],
          };
        }
        return { rowCount: 0, rows: [] };
      };

      const res = await request('GET', '/api/dashboard', { token: makeToken(ownerUser) });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.today_revenue, 1250000);
      assert.equal(res.body.data.today_transactions, 3);
      assert.equal(res.body.data.low_stock_products[0].category_name, 'Jam Tangan Analog');
    });

    it('GET /api/transactions/:id/receipt returns formatted store receipt', async () => {
      mockQueryHandler = async () => ({
        rowCount: 1,
        rows: [
          {
            id: 7,
            transaction_number: 'TRX20261129-0001',
            cashier_name: 'Kasir Pagi',
            customer_name: 'Budi',
            subtotal: '250000.00',
            discount_percent: '0.00',
            discount_amount: '0.00',
            tax_percent: '10.00',
            tax_amount: '25000.00',
            total_amount: '275000.00',
            payment_amount: '300000.00',
            change_amount: '25000.00',
            status: 'completed',
            notes: null,
            items: [{ product_id: 2, product_name: 'Casio F-91W', quantity: 1 }],
            created_at: '2026-11-29T00:00:00.000Z',
          },
        ],
      });

      const res = await request('GET', '/api/transactions/7/receipt', { token: makeToken(kasirUser) });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.store_name, 'Sistem Kasir Midnight Meridian');
      assert.equal(res.body.data.receipt.transaction_number, 'TRX20261129-0001');
    });

    it('GET /api/returns/:id parses composite synthetic ID', async () => {
      mockQueryHandler = async () => ({
        rowCount: 1,
        rows: [
          {
            transaction_id: 7,
            return_number: 'RET20261129-0001',
            transaction_number: 'TRX20261129-0001',
            processed_by: 2,
            processed_by_name: 'Kasir Pagi',
            return_reason: 'Tidak sesuai',
            return_type: 'refund',
            total_refund_amount: '250000.00',
            status: 'approved',
            notes: null,
            items: [{ product_id: 2, product_name: 'Casio F-91W', quantity: 1 }],
            created_at: '2026-11-29T00:10:00.000Z',
          },
        ],
      });

      const res = await request('GET', '/api/returns/7_RET20261129-0001', { token: makeToken(kasirUser) });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.id, '7_RET20261129-0001');
      assert.equal(res.body.data.items[0].transaction_item_id, 2);
    });

    it('GET /api/reports/daily rejects invalid date and returns total_refund in summary', async () => {
      const token = makeToken(ownerUser);

      const badDate = await request('GET', '/api/reports/daily?date=invalid', { token });
      assert.equal(badDate.status, 400);

      mockQueryHandler = async (sql) => {
        if (sql.includes('AS report_date')) {
          return { rowCount: 1, rows: [{ report_date: '2026-11-29' }] };
        }
        if (sql.includes('AS total_refund')) {
          return {
            rowCount: 1,
            rows: [
              {
                total_transactions: '2',
                total_revenue: '500000.00',
                total_discount: '0.00',
                total_tax: '45454.55',
                total_items_sold: '3',
                total_refund: '175000.00',
              },
            ],
          };
        }
        return { rowCount: 0, rows: [] };
      };

      const res = await request('GET', '/api/reports/daily?date=2026-11-29', { token });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.date, '2026-11-29');
      assert.equal(res.body.data.summary.total_refund, '175000.00');
    });
  });
});
