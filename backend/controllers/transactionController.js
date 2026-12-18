const pool = require('../config/db');
const {
  parsePagination,
  parsePositiveInt,
  parseFiniteNumber,
  isValidDateString,
  roundCurrency,
} = require('../utils/validators');

const TRANSACTION_TAX_PERCENT = 10;
const TRANSACTION_DISCOUNT_PERCENT = 0;

// GET /api/transactions
const getTransactions = async (req, res) => {
  try {
    const { date, search } = req.query;

    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ success: false, error: pagination.error });
    }
    const { page, limit, offset } = pagination;

    if (date !== undefined && date !== '' && !isValidDateString(date)) {
      return res.status(400).json({
        success: false,
        error: 'Format tanggal tidak valid. Gunakan YYYY-MM-DD.',
      });
    }

    const conditions = [];
    const values = [];
    let idx = 1;

    if (date) {
      conditions.push(`DATE(t.created_at) = $${idx++}::date`);
      values.push(date);
    }

    if (search) {
      conditions.push(`(t.transaction_number ILIKE $${idx} OR t.customer_name ILIKE $${idx})`);
      values.push(`%${search}%`);
      idx += 1;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await pool.query(
      `SELECT COUNT(*) AS total FROM transactions t ${whereClause}`,
      values
    );
    const total = parseInt(countResult.rows[0].total, 10);

    values.push(limit);
    values.push(offset);

    const result = await pool.query(
      `SELECT
         t.id,
         t.transaction_number,
         t.cashier_id,
         u.full_name AS cashier_name,
         t.customer_name,
         t.subtotal,
         t.discount_percent,
         t.discount_amount,
         t.tax_percent,
         t.tax_amount,
         t.total_amount,
         t.payment_amount,
         t.change_amount,
         t.status,
         t.notes,
         t.items,
         t.created_at
       FROM transactions t
       JOIN users u ON t.cashier_id = u.id
       ${whereClause}
       ORDER BY t.created_at DESC
       LIMIT $${idx++} OFFSET $${idx++}`,
      values
    );

    return res.status(200).json({
      success: true,
      data: result.rows,
      pagination: {
        total,
        page,
        limit,
        total_pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    console.error('getTransactions error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

// GET /api/transactions/:id
const getTransactionById = async (req, res) => {
  try {
    const txId = parsePositiveInt(req.params.id);
    if (txId === null) {
      return res.status(400).json({ success: false, error: 'ID transaksi tidak valid.' });
    }

    const txResult = await pool.query(
      `SELECT
         t.id,
         t.transaction_number,
         t.cashier_id,
         u.full_name AS cashier_name,
         t.customer_name,
         t.subtotal,
         t.discount_percent,
         t.discount_amount,
         t.tax_percent,
         t.tax_amount,
         t.total_amount,
         t.payment_amount,
         t.change_amount,
         t.status,
         t.notes,
         t.items,
         (SELECT jsonb_agg(item)
          FROM returns r CROSS JOIN LATERAL jsonb_array_elements(r.items) item
          WHERE r.transaction_id = t.id AND r.status = 'approved') AS returned_items,
         t.created_at
       FROM transactions t
       JOIN users u ON t.cashier_id = u.id
       WHERE t.id = $1`,
      [txId]
    );

    if (txResult.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Transaksi tidak ditemukan.' });
    }

    const { returned_items, ...transaction } = txResult.rows[0];
    return res.status(200).json({
      success: true,
      data: {
        ...transaction,
        items: transaction.items.map(item => ({
          ...item,
          remaining: item.quantity - (returned_items || [])
            .filter(r => r.product_id === item.product_id)
            .reduce((sum, r) => sum + Number(r.quantity), 0),
        })),
      },
    });
  } catch (err) {
    console.error('getTransactionById error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

// POST /api/transactions
const createTransaction = async (req, res) => {
  const { customer_name, items, payment_amount, notes } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, error: 'Items tidak boleh kosong.' });
  }

  if (payment_amount === undefined || payment_amount === null) {
    return res.status(400).json({ success: false, error: 'Jumlah pembayaran wajib diisi.' });
  }

  const paymentAmt = parseFiniteNumber(payment_amount);
  if (paymentAmt === null || paymentAmt < 0) {
    return res.status(400).json({ success: false, error: 'Jumlah pembayaran tidak valid.' });
  }

  // Merge duplicate product_ids so stock validation and return lookups stay consistent
  const aggregatedQty = new Map();
  for (const item of items) {
    const productId = parsePositiveInt(item?.product_id);
    const qty = parsePositiveInt(item?.quantity);

    if (productId === null || qty === null) {
      return res.status(400).json({
        success: false,
        error: 'Setiap item harus memiliki product_id dan quantity yang valid.',
      });
    }

    aggregatedQty.set(productId, (aggregatedQty.get(productId) || 0) + qty);
  }

  const requestedProductIds = Array.from(aggregatedQty.keys());
  const client = await pool.connect();
  let inTransaction = false;

  try {
    await client.query('BEGIN');
    inTransaction = true;

    const productsResult = await client.query(
      `SELECT id, name, brand, price, discount_percent, stock
       FROM products
       WHERE id = ANY($1::int[]) AND is_active = TRUE
       ORDER BY id ASC
       FOR UPDATE`,
      [requestedProductIds]
    );

    const productsById = new Map(productsResult.rows.map((p) => [p.id, p]));
    const enrichedItems = [];

    for (const [productId, qty] of aggregatedQty.entries()) {
      const product = productsById.get(productId);
      if (!product) {
        await client.query('ROLLBACK');
        inTransaction = false;
        return res.status(404).json({
          success: false,
          error: `Produk dengan ID ${productId} tidak ditemukan atau tidak aktif.`,
        });
      }

      if (product.stock < qty) {
        await client.query('ROLLBACK');
        inTransaction = false;
        return res.status(400).json({
          success: false,
          error: `Stok produk "${product.name}" tidak mencukupi. Stok tersedia: ${product.stock}, diminta: ${qty}.`,
        });
      }

      const unitPrice = parseFloat(product.price);
      const productDiscount = parseFloat(product.discount_percent) || 0;
      const base = unitPrice * qty;
      const itemDiscAmount = roundCurrency(base * (productDiscount / 100));
      const itemSubtotal = roundCurrency(base - itemDiscAmount);

      enrichedItems.push({
        product_id: product.id,
        product_name: product.name,
        product_brand: product.brand,
        unit_price: unitPrice,
        quantity: qty,
        item_discount_percent: productDiscount,
        item_discount_amount: itemDiscAmount,
        subtotal: itemSubtotal,
      });
    }

    const cartSubtotal = roundCurrency(enrichedItems.reduce((sum, i) => sum + i.subtotal, 0));
    const globalDiscountAmount = roundCurrency(cartSubtotal * (TRANSACTION_DISCOUNT_PERCENT / 100));
    const afterDiscount = roundCurrency(cartSubtotal - globalDiscountAmount);
    const taxAmount = roundCurrency(afterDiscount * (TRANSACTION_TAX_PERCENT / 100));
    const totalAmount = roundCurrency(afterDiscount + taxAmount);

    if (paymentAmt < totalAmount) {
      await client.query('ROLLBACK');
      inTransaction = false;
      return res.status(400).json({
        success: false,
        error: `Jumlah pembayaran (${paymentAmt}) kurang dari total transaksi (${totalAmount.toFixed(2)}).`,
      });
    }

    const changeAmount = roundCurrency(paymentAmt - totalAmount);

    // Serialize sequence allocation per day inside the DB transaction
    await client.query('SELECT pg_advisory_xact_lock(1001)');
    const seqResult = await client.query(
      `SELECT
         TO_CHAR(CURRENT_DATE, 'YYYYMMDD') AS date_str,
         COALESCE(
           MAX(CAST(SPLIT_PART(transaction_number, '-', 2) AS INTEGER)),
           0
         ) AS max_seq
       FROM transactions
       WHERE transaction_number LIKE 'TRX' || TO_CHAR(CURRENT_DATE, 'YYYYMMDD') || '-%'`
    );
    const { date_str: dateStr, max_seq: maxSeq } = seqResult.rows[0];
    const sequence = parseInt(maxSeq, 10) + 1;
    const transactionNumber = `TRX${dateStr}-${String(sequence).padStart(4, '0')}`;

    const txInsert = await client.query(
      `INSERT INTO transactions
         (transaction_number, cashier_id, customer_name,
          subtotal, discount_percent, discount_amount, tax_percent, tax_amount,
          total_amount, payment_amount, change_amount, status, notes, items)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'completed', $12, $13)
       RETURNING *`,
      [
        transactionNumber,
        req.user.id,
        typeof customer_name === 'string' && customer_name.trim() !== ''
          ? customer_name.trim()
          : null,
        cartSubtotal,
        TRANSACTION_DISCOUNT_PERCENT,
        globalDiscountAmount,
        TRANSACTION_TAX_PERCENT,
        taxAmount,
        totalAmount,
        paymentAmt,
        changeAmount,
        typeof notes === 'string' && notes.trim() !== '' ? notes.trim() : null,
        JSON.stringify(enrichedItems),
      ]
    );

    for (const item of enrichedItems) {
      await client.query(
        'UPDATE products SET stock = stock - $1, updated_at = NOW() WHERE id = $2',
        [item.quantity, item.product_id]
      );
    }

    await client.query('COMMIT');
    inTransaction = false;

    return res.status(201).json({
      success: true,
      data: txInsert.rows[0],
    });
  } catch (err) {
    if (inTransaction) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('createTransaction error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  } finally {
    client.release();
  }
};

// GET /api/transactions/:id/receipt
const getReceipt = async (req, res) => {
  try {
    const txId = parsePositiveInt(req.params.id);
    if (txId === null) {
      return res.status(400).json({ success: false, error: 'ID transaksi tidak valid.' });
    }

    const txResult = await pool.query(
      `SELECT
         t.id,
         t.transaction_number,
         t.cashier_id,
         u.full_name AS cashier_name,
         t.customer_name,
         t.subtotal,
         t.discount_percent,
         t.discount_amount,
         t.tax_percent,
         t.tax_amount,
         t.total_amount,
         t.payment_amount,
         t.change_amount,
         t.status,
         t.notes,
         t.items,
         t.created_at
       FROM transactions t
       JOIN users u ON t.cashier_id = u.id
       WHERE t.id = $1`,
      [txId]
    );

    if (txResult.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Transaksi tidak ditemukan.' });
    }

    const transaction = txResult.rows[0];

    return res.status(200).json({
      success: true,
      data: {
        store_name: 'Sistem Kasir Midnight Meridian',
        receipt: {
          transaction_number: transaction.transaction_number,
          date: transaction.created_at,
          cashier: transaction.cashier_name,
          customer_name: transaction.customer_name,
          items: transaction.items,
          subtotal: transaction.subtotal,
          discount_percent: transaction.discount_percent,
          discount_amount: transaction.discount_amount,
          tax_percent: transaction.tax_percent,
          tax_amount: transaction.tax_amount,
          total_amount: transaction.total_amount,
          payment_amount: transaction.payment_amount,
          change_amount: transaction.change_amount,
          notes: transaction.notes,
          status: transaction.status,
        },
      },
    });
  } catch (err) {
    console.error('getReceipt error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

module.exports = {
  getTransactions,
  getTransactionById,
  createTransaction,
  getReceipt,
};
