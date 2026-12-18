const pool = require('../config/db');
const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../utils/validators');

const auth = async (req, res, next) => {
  const authHeader = req.headers.authorization || req.headers.Authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Akses ditolak. Token tidak ditemukan.' });
  }

  const token = authHeader.slice(7).trim();

  if (!token) {
    return res.status(401).json({ success: false, error: 'Akses ditolak. Token tidak ditemukan.' });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const result = await pool.query(
      'SELECT id, username, full_name, role FROM users WHERE id = $1 AND is_active',
      [decoded.id]
    );
    if (!result.rowCount || result.rows[0].role !== decoded.role) {
      return res.status(401).json({ success: false, error: 'Sesi berakhir. Silakan masuk kembali.' });
    }
    req.user = result.rows[0];
    return next();
  } catch (err) {
    if (err.status === 500 || !(err instanceof jwt.JsonWebTokenError)) {
      console.error('Auth configuration error:', err.message);
      return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
    }
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, error: 'Token telah kedaluwarsa. Silakan login kembali.' });
    }
    return res.status(401).json({ success: false, error: 'Token tidak valid.' });
  }
};

module.exports = auth;
