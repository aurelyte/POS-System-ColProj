const { timingSafeEqual } = require('node:crypto');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { digest } = require('../database/installation');

const pending = 'FROM installation WHERE NOT initialized AND NOT EXISTS (SELECT FROM users)';

async function status(req, res, next) {
  try {
    const result = await pool.query('SELECT 1 ' + pending);
    res.set('Cache-Control', 'no-store').json({ required: result.rowCount === 1 });
  } catch (err) {
    next(err);
  }
}

async function setup(req, res, next) {
  const { secret, full_name, username, password, confirm_password } = req.body || {};
  const fail = (code, error) => res.status(code).json({ success: false, error });
  if (typeof secret !== 'string' || !secret) return fail(403, 'Kode penyiapan diperlukan.');
  if (typeof full_name !== 'string' || !full_name.trim() || full_name.length > 100 ||
      /[\x00-\x1f]/.test(full_name) || typeof username !== 'string' ||
      !/^[a-zA-Z0-9._-]{3,50}$/.test(username)) {
    return fail(400, 'Periksa nama lengkap dan nama pengguna.');
  }
  if (typeof password !== 'string' || password.trim().length < 12 ||
      Buffer.byteLength(password) > 72 || password !== confirm_password) {
    return fail(400, 'Gunakan minimal 12 karakter, maksimal 72 bita, dan ulangi kata sandi yang sama.');
  }

  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const result = await client.query('SELECT secret_hash ' + pending + ' FOR UPDATE');
    if (!result.rowCount) {
      await client.query('ROLLBACK');
      return fail(409, 'Penyiapan sudah selesai. Silakan masuk.');
    }
    const hash = result.rows[0].secret_hash;
    if (!hash || !timingSafeEqual(hash, digest(secret))) {
      await client.query('ROLLBACK');
      return fail(403, 'Kode penyiapan tidak valid.');
    }
    await client.query(
      "INSERT INTO users (username, full_name, password_hash, role) VALUES ($1, $2, $3, 'owner')",
      [username, full_name.trim(), await bcrypt.hash(password, 10)]
    );
    await client.query('UPDATE installation SET initialized = TRUE, secret_hash = NULL');
    await client.query('COMMIT');
    res.status(201).json({ success: true });
  } catch (err) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client?.release();
  }
}

module.exports = { status, setup };
