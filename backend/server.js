const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const categoryRoutes = require('./routes/categories');
const productRoutes = require('./routes/products');
const transactionRoutes = require('./routes/transactions');
const returnRoutes = require('./routes/returns');
const reportRoutes = require('./routes/reports');
const dashboardRoutes = require('./routes/dashboard');

const app = express();

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/returns', returnRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/dashboard', dashboardRoutes);

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'Sistem Kasir Midnight Meridian API is running',
    timestamp: new Date().toISOString(),
  });
});

// ── 404 handler ───────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Endpoint tidak ditemukan.' });
});

// ── Global error handler ──────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, error: 'Format JSON tidak valid.' });
  }
  console.error('Unhandled error:', err);
  const status = err.status || err.statusCode || 500;
  return res.status(status).json({
    success: false,
    error: process.env.NODE_ENV === 'production' ? 'Terjadi kesalahan pada server.' : err.message,
  });
});

// ── Start server ──────────────────────────────────────────────────────────────
if (require.main === module) {
  if (!process.env.JWT_SECRET?.trim()) {
    throw new Error('JWT_SECRET belum dikonfigurasi.');
  }
  const PORT = parseInt(process.env.PORT, 10) || 5000;
  require('./database/installation').initialize().then(() => {
    app.listen(PORT, () => {
      console.log(`Sistem Kasir Midnight Meridian running on port ${PORT}`);
      console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    });
  }).catch((err) => {
    console.error('Inisialisasi gagal:', err.message);
    process.exit(1);
  });
}

module.exports = app;
