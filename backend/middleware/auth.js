const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../utils/validators');

const auth = (req, res, next) => {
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
    req.user = {
      id: decoded.id,
      username: decoded.username,
      full_name: decoded.full_name,
      role: decoded.role,
    };
    return next();
  } catch (err) {
    if (err.status === 500) {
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
