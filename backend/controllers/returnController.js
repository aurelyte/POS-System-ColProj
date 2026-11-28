const pool = require('../config/db');
const {
  parsePagination,
  parsePositiveInt,
  roundCurrency,
} = require('../utils/validators');

const VALID_RETURN_TYPES = new Set(['refund', 'exchange']);
const VALID_CONDITIONS = new Set(['damaged', 'unsuitable', 'other']);

function mapReturnRow(row) {
  return {
    ...row,
    id: `${row.transaction_id}_${row.return_number}`,
    items: (row.items || []).map((item) => ({
      ...item,
      id: item.product_id,
      transaction_item_id: item.product_id,
    })),
  };
}

// GET /api/returns
const getReturns = async (req, res) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ success: false, error: pagination.error });
    }
    const { page, limit, offset } = pagination;

    const countResult = await pool.query('SELECT COUNT(*) AS total FROM returns');
    const total = parseInt(countResult.rows[0].total, 10);

    const result = await pool.query(
      `SELECT
         r.transaction_id,
         r.return_number,
         t.transaction_number,
         r.processed_by,
         u.full_name AS processed_by_name,
         r.return_reason,
         r.return_type,
         r.total_refund_amount,
         r.status,
         r.notes,
         r.items,
         r.created_at
       FROM returns r
       JOIN transactions t ON r.transaction_id = t.id
       JOIN users u ON r.processed_by = u.id
       ORDER BY r.created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    const data = result.rows.map((row) => ({
      ...row,
      id: `${row.transaction_id}_${row.return_number}`,
    }));

    return res.status(200).json({
      success: true,
      data,
      pagination: {
        total,
        page,
        limit,
        total_pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    console.error('getReturns error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

// GET /api/returns/:id
const getReturnById = async (req, res) => {
  try {
    const { id } = req.params;

    let transactionId;
    let returnNumber = null;

    if (id.includes('_')) {
      const sepIdx = id.indexOf('_');
      transactionId = parsePositiveInt(id.slice(0, sepIdx));
      returnNumber = id.slice(sepIdx + 1).trim();
      if (transactionId === null || !returnNumber) {
        return res.status(400).json({ success: false, error: 'ID retur tidak valid.' });
      }
    } else {
      transactionId = parsePositiveInt(id);
      if (transactionId === null) {
        return res.status(400).json({ success: false, error: 'ID retur tidak valid.' });
      }
    }

    const baseQuery = `
      SELECT
        r.transaction_id,
        r.return_number,
        t.transaction_number,
        r.processed_by,
        u.full_name AS processed_by_name,
        r.return_reason,
        r.return_type,
        r.total_refund_amount,
        r.status,
        r.notes,
        r.items,
        r.created_at
      FROM returns r
      JOIN transactions t ON r.transaction_id = t.id
      JOIN users u ON r.processed_by = u.id
    `;

    const retResult = returnNumber
      ? await pool.query(`${baseQuery} WHERE r.transaction_id = $1 AND r.return_number = $2`, [
          transactionId,
          returnNumber,
        ])
      : await pool.query(`${baseQuery} WHERE r.transaction_id = $1 ORDER BY r.created_at DESC LIMIT 1`, [
          transactionId,
        ]);

    if (retResult.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Data retur tidak ditemukan.' });
    }

    return res.status(200).json({
      success: true,
      data: mapReturnRow(retResult.rows[0]),
    });
  } catch (err) {
    console.error('getReturnById error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

// POST /api/returns
const createReturn = async (req, res) => {
  const { transaction_id, return_reason, return_type, items, notes } = req.body;

  const parsedTxId = parsePositiveInt(transaction_id);
  if (parsedTxId === null) {
    return res.status(400).json({ success: false, error: 'transaction_id tidak valid atau wajib diisi.' });
  }
  if (typeof return_reason !== 'string' || return_reason.trim() === '') {
    return res.status(400).json({ success: false, error: 'Alasan retur wajib diisi.' });
  }
  if (!return_type || !VALID_RETURN_TYPES.has(return_type)) {
    return res.status(400).json({ success: false, error: 'return_type harus refund atau exchange.' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, error: 'Items retur tidak boleh kosong.' });
  }

  const normalizedInputItems = [];
  for (const item of items) {
    const productId = parsePositiveInt(item?.transaction_item_id);
    const qty = parsePositiveInt(item?.quantity);
    const condition = item?.condition;

    if (productId === null || qty === null || !condition) {
      return res.status(400).json({
        success: false,
        error: 'Setiap item retur harus memiliki transaction_item_id, quantity (> 0), dan condition.',
      });
    }
    if (!VALID_CONDITIONS.has(condition)) {
      return res.status(400).json({
        success: false,
        error: 'condition harus damaged, unsuitable, atau other.',
      });
    }

    normalizedInputItems.push({
      productId,
      qty,
      condition,
      notes: typeof item.notes === 'string' && item.notes.trim() !== '' ? item.notes.trim() : null,
    });
  }

  const client = await pool.connect();
  let inTransaction = false;

  try {
    await client.query('BEGIN');
    inTransaction = true;

    const txResult = await client.query(
      'SELECT id, status, items FROM transactions WHERE id = $1 FOR UPDATE',
      [parsedTxId]
    );

    if (txResult.rowCount === 0) {
      await client.query('ROLLBACK');
      inTransaction = false;
      return res.status(404).json({ success: false, error: 'Transaksi tidak ditemukan.' });
    }

    const transaction = txResult.rows[0];
    if (!['completed', 'partially_returned'].includes(transaction.status)) {
      await client.query('ROLLBACK');
      inTransaction = false;
      return res.status(400).json({
        success: false,
        error: `Transaksi dengan status "${transaction.status}" tidak dapat diretur.`,
      });
    }

    const txItems = transaction.items || [];

    const existingReturnsResult = await client.query(
      `SELECT items FROM returns WHERE transaction_id = $1 AND status = 'approved'`,
      [parsedTxId]
    );

    const returnedQuantities = {};
    for (const rRow of existingReturnsResult.rows) {
      for (const rItem of rRow.items || []) {
        const pid = rItem.product_id;
        returnedQuantities[pid] = (returnedQuantities[pid] || 0) + parseInt(rItem.quantity, 10);
      }
    }

    const enrichedItems = [];
    for (const item of normalizedInputItems) {
      const txItem = txItems.find((tItem) => tItem.product_id === item.productId);
      if (!txItem) {
        await client.query('ROLLBACK');
        inTransaction = false;
        return res.status(400).json({
          success: false,
          error: `Produk dengan ID ${item.productId} tidak ditemukan dalam transaksi ini.`,
        });
      }

      const previouslyReturned = returnedQuantities[item.productId] || 0;
      if (item.qty + previouslyReturned > txItem.quantity) {
        await client.query('ROLLBACK');
        inTransaction = false;
        return res.status(400).json({
          success: false,
          error: `Jumlah retur (${item.qty + previouslyReturned}) melebihi jumlah pembelian asli (${txItem.quantity}) untuk produk "${txItem.product_name}".`,
        });
      }

      const isDamaged = item.condition === 'damaged';
      const deductionRate = isDamaged ? 30 : 0;
      const refundMultiplier = isDamaged ? 0.7 : 1.0;
      const refundAmount = roundCurrency(parseFloat(txItem.unit_price) * item.qty * refundMultiplier);

      enrichedItems.push({
        product_id: txItem.product_id,
        product_name: txItem.product_name,
        quantity: item.qty,
        unit_price: parseFloat(txItem.unit_price),
        condition: item.condition,
        deduction_rate: deductionRate,
        refund_amount: refundAmount,
        notes: item.notes,
      });

      returnedQuantities[item.productId] = previouslyReturned + item.qty;
    }

    const totalRefund = roundCurrency(
      enrichedItems.reduce((sum, i) => sum + i.refund_amount, 0)
    );

    // Serialize sequence allocation per day inside the DB transaction
    await client.query('SELECT pg_advisory_xact_lock(1002)');
    const seqResult = await client.query(
      `SELECT
         TO_CHAR(CURRENT_DATE, 'YYYYMMDD') AS date_str,
         COALESCE(
           MAX(CAST(SPLIT_PART(return_number, '-', 2) AS INTEGER)),
           0
         ) AS max_seq
       FROM returns
       WHERE return_number LIKE 'RET' || TO_CHAR(CURRENT_DATE, 'YYYYMMDD') || '-%'`
    );
    const { date_str: dateStr, max_seq: maxSeq } = seqResult.rows[0];
    const sequence = parseInt(maxSeq, 10) + 1;
    const returnNumber = `RET${dateStr}-${String(sequence).padStart(4, '0')}`;

    const retInsert = await client.query(
      `INSERT INTO returns
         (transaction_id, return_number, processed_by, return_reason,
          return_type, total_refund_amount, status, notes, items)
       VALUES ($1, $2, $3, $4, $5, $6, 'approved', $7, $8)
       RETURNING *`,
      [
        parsedTxId,
        returnNumber,
        req.user.id,
        return_reason.trim(),
        return_type,
        totalRefund,
        typeof notes === 'string' && notes.trim() !== '' ? notes.trim() : null,
        JSON.stringify(enrichedItems),
      ]
    );

    for (const item of enrichedItems) {
      if (item.product_id) {
        await client.query(
          'UPDATE products SET stock = stock + $1, updated_at = NOW() WHERE id = $2',
          [item.quantity, item.product_id]
        );
      }
    }

    const fullyReturned = txItems.every((tItem) => {
      const returned = returnedQuantities[tItem.product_id] || 0;
      return returned >= tItem.quantity;
    });

    const newStatus = fullyReturned ? 'fully_returned' : 'partially_returned';
    await client.query('UPDATE transactions SET status = $1 WHERE id = $2', [newStatus, parsedTxId]);

    await client.query('COMMIT');
    inTransaction = false;

    const resultRow = retInsert.rows[0];
    const responseData = {
      ...resultRow,
      id: `${resultRow.transaction_id}_${resultRow.return_number}`,
      items: enrichedItems.map((item) => ({
        ...item,
        id: item.product_id,
        transaction_item_id: item.product_id,
      })),
      transaction_status: newStatus,
    };

    return res.status(201).json({
      success: true,
      data: responseData,
    });
  } catch (err) {
    if (inTransaction) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('createReturn error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  } finally {
    client.release();
  }
};

module.exports = { getReturns, getReturnById, createReturn };
