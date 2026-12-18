const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { parsePositiveInt } = require('../utils/validators');

const SALT_ROUNDS = 10;
const VALID_ROLES = new Set(['kasir', 'owner']);

// Lock all active owners in the same order before removing access. A
// concurrent change must still leave at least one other active owner.
const guardOwner = `
  WITH owners AS MATERIALIZED (
    SELECT id FROM users WHERE role = 'owner' AND is_active ORDER BY id FOR UPDATE
  )`;
const ownerRequired = { success: false, error: 'Harus ada setidaknya satu pemilik aktif.' };

// GET /api/users
const getUsers = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, username, full_name, role, is_active, created_at FROM users ORDER BY created_at DESC'
    );
    return res.status(200).json({ success: true, data: result.rows });
  } catch (err) {
    console.error('getUsers error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

// POST /api/users
const createUser = async (req, res) => {
  try {
    const { username, password, full_name, role } = req.body;

    if (
      typeof username !== 'string' ||
      username.trim() === '' ||
      typeof password !== 'string' ||
      password === '' ||
      typeof full_name !== 'string' ||
      full_name.trim() === '' ||
      !role
    ) {
      return res.status(400).json({
        success: false,
        error: 'Nama pengguna, kata sandi, nama lengkap, dan peran wajib diisi.',
      });
    }

    if (!VALID_ROLES.has(role)) {
      return res.status(400).json({ success: false, error: 'Pilih peran kasir atau pemilik.' });
    }

    if (password.trim().length < 6 || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ success: false, error: 'Kata sandi minimal 6 karakter dan maksimal 72 bita.' });
    }

    const trimmedUsername = username.trim();
    const trimmedFullName = full_name.trim();

    const existing = await pool.query('SELECT id FROM users WHERE username = $1', [trimmedUsername]);
    if (existing.rowCount > 0) {
      return res.status(400).json({ success: false, error: 'Nama pengguna sudah digunakan.' });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const result = await pool.query(
      `INSERT INTO users (username, password_hash, full_name, role, is_active)
       VALUES ($1, $2, $3, $4, TRUE)
       RETURNING id, username, full_name, role, is_active, created_at`,
      [trimmedUsername, passwordHash, trimmedFullName, role]
    );

    return res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('createUser error:', err);
    if (err.code === '23505') {
      return res.status(400).json({ success: false, error: 'Nama pengguna sudah digunakan.' });
    }
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

// PUT /api/users/:id
const updateUser = async (req, res) => {
  try {
    const userId = parsePositiveInt(req.params.id);
    if (userId === null) {
      return res.status(400).json({ success: false, error: 'ID pengguna tidak valid.' });
    }

    const { full_name, role, is_active, password } = req.body;

    const existing = await pool.query('SELECT id FROM users WHERE id = $1', [userId]);
    if (existing.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Pengguna tidak ditemukan.' });
    }

    if (role !== undefined && !VALID_ROLES.has(role)) {
      return res.status(400).json({ success: false, error: 'Pilih peran kasir atau pemilik.' });
    }

    const fields = [];
    const values = [];
    let idx = 1;

    if (full_name !== undefined) {
      if (typeof full_name !== 'string' || full_name.trim() === '') {
        return res.status(400).json({ success: false, error: 'Nama lengkap tidak boleh kosong.' });
      }
      fields.push(`full_name = $${idx++}`);
      values.push(full_name.trim());
    }

    if (role !== undefined) {
      fields.push(`role = $${idx++}`);
      values.push(role);
    }

    if (is_active !== undefined) {
      if (typeof is_active !== 'boolean') {
        return res.status(400).json({ success: false, error: 'is_active harus berupa boolean.' });
      }
      if (req.user.id === userId && is_active === false) {
        return res.status(400).json({
          success: false,
          error: 'Tidak dapat menonaktifkan akun Anda sendiri.',
        });
      }
      fields.push(`is_active = $${idx++}`);
      values.push(is_active);
    }

    if (password !== undefined) {
      if (typeof password !== 'string' || password.trim().length < 6 || Buffer.byteLength(password) > 72) {
        return res.status(400).json({ success: false, error: 'Kata sandi minimal 6 karakter dan maksimal 72 bita.' });
      }
      const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
      fields.push(`password_hash = $${idx++}`);
      values.push(passwordHash);
    }

    if (fields.length === 0) {
      return res.status(400).json({ success: false, error: 'Tidak ada data yang diperbarui.' });
    }

    fields.push('updated_at = NOW()');
    values.push(userId);

    const result = await pool.query(
      `${guardOwner}
       UPDATE users SET ${fields.join(', ')} WHERE id = $${idx}
       AND (SELECT count(*) FROM owners WHERE id <> $${idx} OR $${idx + 1}) > 0
       RETURNING id, username, full_name, role, is_active, created_at, updated_at`,
      [...values, role !== 'kasir' && is_active !== false]
    );
    if (!result.rowCount) return res.status(400).json(ownerRequired);

    return res.status(200).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('updateUser error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

// DELETE /api/users/:id (soft delete -> is_active = false)
const deleteUser = async (req, res) => {
  try {
    const userId = parsePositiveInt(req.params.id);
    if (userId === null) {
      return res.status(400).json({ success: false, error: 'ID pengguna tidak valid.' });
    }

    if (req.user.id === userId) {
      return res.status(400).json({
        success: false,
        error: 'Tidak dapat menonaktifkan akun Anda sendiri.',
      });
    }

    const existing = await pool.query('SELECT id, username FROM users WHERE id = $1', [userId]);
    if (existing.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Pengguna tidak ditemukan.' });
    }

    const result = await pool.query(
      `${guardOwner}
       UPDATE users SET is_active = FALSE, updated_at = NOW() WHERE id = $1
       AND (SELECT count(*) FROM owners WHERE id <> $1) > 0`,
      [userId]
    );

    if (!result.rowCount) return res.status(400).json(ownerRequired);
    return res.status(200).json({
      success: true,
      data: { message: `User ${existing.rows[0].username} berhasil dinonaktifkan.` },
    });
  } catch (err) {
    console.error('deleteUser error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

module.exports = { getUsers, createUser, updateUser, deleteUser };
