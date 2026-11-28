const pool = require('../config/db');
const {
  WATCH_TYPE_TO_CATEGORY_ID,
  VALID_CATEGORY_IDS,
  mapProductCategory,
} = require('../constants/categories');
const {
  parsePositiveInt,
  parseNonNegativeInt,
  parseFiniteNumber,
} = require('../utils/validators');

// GET /api/products
const getProducts = async (req, res) => {
  try {
    const { search, category_id, watch_type, brand_origin } = req.query;

    const conditions = ['p.is_active = TRUE'];
    const values = [];
    let idx = 1;

    if (search) {
      conditions.push(`(p.name ILIKE $${idx} OR p.brand ILIKE $${idx})`);
      values.push(`%${search}%`);
      idx++;
    }

    if (category_id !== undefined && category_id !== '') {
      const parsedCatId = parsePositiveInt(category_id);
      if (parsedCatId === null) {
        return res.status(400).json({ success: false, error: 'category_id tidak valid.' });
      }
      conditions.push(`p.category_id = $${idx++}`);
      values.push(parsedCatId);
    }

    if (watch_type) {
      const targetId = WATCH_TYPE_TO_CATEGORY_ID[watch_type];
      if (!targetId) {
        return res.status(200).json({ success: true, data: [] });
      }
      conditions.push(`p.category_id = $${idx++}`);
      values.push(targetId);
    }

    if (brand_origin === 'lokal') {
      // Static categories only contain imported watch brands
      return res.status(200).json({ success: true, data: [] });
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const result = await pool.query(
      `SELECT
         p.id,
         p.name,
         p.brand,
         p.model_type,
         p.price,
         p.discount_percent,
         p.stock,
         p.warranty_months,
         p.category_id,
         p.is_active,
         p.created_at,
         p.updated_at
       FROM products p
       ${whereClause}
       ORDER BY p.name ASC`,
      values
    );

    return res.status(200).json({
      success: true,
      data: result.rows.map(mapProductCategory),
    });
  } catch (err) {
    console.error('getProducts error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

// GET /api/products/:id
const getProductById = async (req, res) => {
  try {
    const productId = parsePositiveInt(req.params.id);
    if (productId === null) {
      return res.status(400).json({ success: false, error: 'ID produk tidak valid.' });
    }

    const result = await pool.query(
      `SELECT
         p.id,
         p.name,
         p.brand,
         p.model_type,
         p.price,
         p.discount_percent,
         p.stock,
         p.warranty_months,
         p.category_id,
         p.is_active,
         p.created_at,
         p.updated_at
       FROM products p
       WHERE p.id = $1 AND p.is_active = TRUE`,
      [productId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Produk tidak ditemukan.' });
    }

    const product = mapProductCategory(result.rows[0]);
    product.low_stock = product.stock <= 5;

    return res.status(200).json({ success: true, data: product });
  } catch (err) {
    console.error('getProductById error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

// POST /api/products
const createProduct = async (req, res) => {
  try {
    const {
      name,
      brand,
      model_type,
      price,
      stock,
      warranty_months,
      category_id,
      discount_percent,
    } = req.body;

    if (
      typeof name !== 'string' ||
      name.trim() === '' ||
      typeof brand !== 'string' ||
      brand.trim() === '' ||
      price === undefined ||
      price === null
    ) {
      return res.status(400).json({
        success: false,
        error: 'Nama, brand, dan harga produk wajib diisi.',
      });
    }

    const parsedPrice = parseFiniteNumber(price);
    if (parsedPrice === null || parsedPrice <= 0) {
      return res.status(400).json({ success: false, error: 'Harga harus lebih dari 0.' });
    }

    const parsedStock =
      stock === undefined || stock === null || stock === '' ? 0 : parseNonNegativeInt(stock);
    if (parsedStock === null) {
      return res.status(400).json({ success: false, error: 'Stok tidak boleh negatif.' });
    }

    const parsedWarranty =
      warranty_months === undefined || warranty_months === null || warranty_months === ''
        ? 0
        : parseNonNegativeInt(warranty_months);
    if (parsedWarranty === null) {
      return res.status(400).json({
        success: false,
        error: 'Masa garansi harus berupa bilangan bulat non-negatif.',
      });
    }

    const discPct =
      discount_percent === undefined || discount_percent === null || discount_percent === ''
        ? 0
        : parseFiniteNumber(discount_percent);
    if (discPct === null || discPct < 0 || discPct > 100) {
      return res.status(400).json({
        success: false,
        error: 'Persentase diskon harus antara 0 dan 100.',
      });
    }

    const parsedCategoryId = parsePositiveInt(category_id);
    if (parsedCategoryId === null || !VALID_CATEGORY_IDS.has(parsedCategoryId)) {
      return res.status(400).json({
        success: false,
        error: 'Kategori wajib dipilih dan harus valid (1: Analog, 2: Digital, 3: Smartwatch).',
      });
    }

    const result = await pool.query(
      `INSERT INTO products (name, brand, model_type, price, discount_percent, stock, warranty_months, category_id, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)
       RETURNING *`,
      [
        name.trim(),
        brand.trim(),
        typeof model_type === 'string' && model_type.trim() !== '' ? model_type.trim() : null,
        parsedPrice,
        discPct,
        parsedStock,
        parsedWarranty,
        parsedCategoryId,
      ]
    );

    return res.status(201).json({
      success: true,
      data: mapProductCategory(result.rows[0]),
    });
  } catch (err) {
    console.error('createProduct error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

// PUT /api/products/:id
const updateProduct = async (req, res) => {
  try {
    const productId = parsePositiveInt(req.params.id);
    if (productId === null) {
      return res.status(400).json({ success: false, error: 'ID produk tidak valid.' });
    }

    const {
      name,
      brand,
      model_type,
      price,
      stock,
      warranty_months,
      category_id,
      discount_percent,
      is_active,
    } = req.body;

    const existing = await pool.query(
      'SELECT id FROM products WHERE id = $1 AND is_active = TRUE',
      [productId]
    );
    if (existing.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Produk tidak ditemukan.' });
    }

    const fields = [];
    const values = [];
    let idx = 1;

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim() === '') {
        return res.status(400).json({ success: false, error: 'Nama produk tidak boleh kosong.' });
      }
      fields.push(`name = $${idx++}`);
      values.push(name.trim());
    }

    if (brand !== undefined) {
      if (typeof brand !== 'string' || brand.trim() === '') {
        return res.status(400).json({ success: false, error: 'Merek produk tidak boleh kosong.' });
      }
      fields.push(`brand = $${idx++}`);
      values.push(brand.trim());
    }

    if (model_type !== undefined) {
      fields.push(`model_type = $${idx++}`);
      values.push(
        typeof model_type === 'string' && model_type.trim() !== '' ? model_type.trim() : null
      );
    }

    if (price !== undefined) {
      const parsedPrice = parseFiniteNumber(price);
      if (parsedPrice === null || parsedPrice <= 0) {
        return res.status(400).json({ success: false, error: 'Harga harus lebih dari 0.' });
      }
      fields.push(`price = $${idx++}`);
      values.push(parsedPrice);
    }

    if (stock !== undefined) {
      const parsedStock = parseNonNegativeInt(stock);
      if (parsedStock === null) {
        return res.status(400).json({ success: false, error: 'Stok tidak boleh negatif.' });
      }
      fields.push(`stock = $${idx++}`);
      values.push(parsedStock);
    }

    if (warranty_months !== undefined) {
      const parsedWarranty =
        warranty_months === null || warranty_months === '' ? 0 : parseNonNegativeInt(warranty_months);
      if (parsedWarranty === null) {
        return res.status(400).json({
          success: false,
          error: 'Masa garansi harus berupa bilangan bulat non-negatif.',
        });
      }
      fields.push(`warranty_months = $${idx++}`);
      values.push(parsedWarranty);
    }

    if (category_id !== undefined) {
      const parsedCategoryId = parsePositiveInt(category_id);
      if (parsedCategoryId === null || !VALID_CATEGORY_IDS.has(parsedCategoryId)) {
        return res.status(400).json({
          success: false,
          error: 'Kategori tidak valid (1: Analog, 2: Digital, 3: Smartwatch).',
        });
      }
      fields.push(`category_id = $${idx++}`);
      values.push(parsedCategoryId);
    }

    if (discount_percent !== undefined) {
      const dp =
        discount_percent === null || discount_percent === ''
          ? 0
          : parseFiniteNumber(discount_percent);
      if (dp === null || dp < 0 || dp > 100) {
        return res.status(400).json({
          success: false,
          error: 'Persentase diskon harus antara 0 dan 100.',
        });
      }
      fields.push(`discount_percent = $${idx++}`);
      values.push(dp);
    }

    if (is_active !== undefined) {
      if (typeof is_active !== 'boolean') {
        return res.status(400).json({ success: false, error: 'is_active harus berupa boolean.' });
      }
      fields.push(`is_active = $${idx++}`);
      values.push(is_active);
    }

    if (fields.length === 0) {
      return res.status(400).json({ success: false, error: 'Tidak ada data yang diperbarui.' });
    }

    fields.push('updated_at = NOW()');
    values.push(productId);

    const result = await pool.query(
      `UPDATE products SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );

    return res.status(200).json({
      success: true,
      data: mapProductCategory(result.rows[0]),
    });
  } catch (err) {
    console.error('updateProduct error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

// DELETE /api/products/:id (soft delete)
const deleteProduct = async (req, res) => {
  try {
    const productId = parsePositiveInt(req.params.id);
    if (productId === null) {
      return res.status(400).json({ success: false, error: 'ID produk tidak valid.' });
    }

    const existing = await pool.query(
      'SELECT id, name FROM products WHERE id = $1 AND is_active = TRUE',
      [productId]
    );
    if (existing.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Produk tidak ditemukan.' });
    }

    await pool.query(
      'UPDATE products SET is_active = FALSE, updated_at = NOW() WHERE id = $1',
      [productId]
    );

    return res.status(200).json({
      success: true,
      data: {
        message: `Produk "${existing.rows[0].name}" berhasil dinonaktifkan.`,
      },
    });
  } catch (err) {
    console.error('deleteProduct error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

// PATCH /api/products/:id/stock
const updateStock = async (req, res) => {
  try {
    const productId = parsePositiveInt(req.params.id);
    if (productId === null) {
      return res.status(400).json({ success: false, error: 'ID produk tidak valid.' });
    }

    const { stock } = req.body;
    if (stock === undefined || stock === null) {
      return res.status(400).json({ success: false, error: 'Nilai stok wajib diisi.' });
    }

    const newStock = parseNonNegativeInt(stock);
    if (newStock === null) {
      return res.status(400).json({
        success: false,
        error: 'Stok harus berupa angka non-negatif.',
      });
    }

    const existing = await pool.query(
      'SELECT id, name FROM products WHERE id = $1 AND is_active = TRUE',
      [productId]
    );
    if (existing.rowCount === 0) {
      return res.status(404).json({ success: false, error: 'Produk tidak ditemukan.' });
    }

    const result = await pool.query(
      'UPDATE products SET stock = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [newStock, productId]
    );

    return res.status(200).json({
      success: true,
      data: mapProductCategory(result.rows[0]),
    });
  } catch (err) {
    console.error('updateStock error:', err);
    return res.status(500).json({ success: false, error: 'Terjadi kesalahan pada server.' });
  }
};

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  updateStock,
};
