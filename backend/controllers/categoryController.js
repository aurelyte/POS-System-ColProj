const pool = require('../config/db');
const { CATEGORIES } = require('../constants/categories');

// GET /api/categories
const getCategories = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT category_id, COUNT(*) AS cnt
       FROM products
       WHERE is_active = TRUE
       GROUP BY category_id`
    );

    const counts = {};
    for (const row of result.rows) {
      counts[row.category_id] = parseInt(row.cnt, 10);
    }

    const data = CATEGORIES.map((cat) => ({
      ...cat,
      total_products: counts[cat.id] || 0,
    }));

    return res.status(200).json({ success: true, data });
  } catch (err) {
    console.error('getCategories error:', err);
    return res.status(200).json({ success: true, data: CATEGORIES });
  }
};

// POST /api/categories
const createCategory = async (req, res) => {
  return res.status(403).json({ success: false, error: 'Modifikasi kategori tidak diperbolehkan.' });
};

// PUT /api/categories/:id
const updateCategory = async (req, res) => {
  return res.status(403).json({ success: false, error: 'Modifikasi kategori tidak diperbolehkan.' });
};

// DELETE /api/categories/:id
const deleteCategory = async (req, res) => {
  return res.status(403).json({ success: false, error: 'Modifikasi kategori tidak diperbolehkan.' });
};

module.exports = { getCategories, createCategory, updateCategory, deleteCategory };
