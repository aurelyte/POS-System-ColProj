const CATEGORIES = [
  {
    id: 1,
    name: 'Jam Tangan Analog',
    watch_type: 'analog',
    brand_origin: 'impor',
    description: 'Jam tangan analog merek internasional',
    created_at: '2026-07-03T00:00:00.000Z',
    total_products: 0,
  },
  {
    id: 2,
    name: 'Jam Tangan Digital',
    watch_type: 'digital',
    brand_origin: 'impor',
    description: 'Jam tangan digital merek internasional',
    created_at: '2026-07-03T00:00:00.000Z',
    total_products: 0,
  },
  {
    id: 3,
    name: 'Smartwatch',
    watch_type: 'smartwatch',
    brand_origin: 'impor',
    description: 'Smartwatch merek internasional',
    created_at: '2026-07-03T00:00:00.000Z',
    total_products: 0,
  },
];

const CATEGORIES_BY_ID = Object.fromEntries(
  CATEGORIES.map((category) => [
    category.id,
    {
      category_name: category.name,
      watch_type: category.watch_type,
      brand_origin: category.brand_origin,
    },
  ])
);

const WATCH_TYPE_TO_CATEGORY_ID = Object.fromEntries(
  CATEGORIES.map((category) => [category.watch_type, category.id])
);

const VALID_CATEGORY_IDS = new Set(CATEGORIES.map((category) => category.id));

/**
 * Enrich a product row with static category metadata while preserving
 * all existing product fields.
 */
function mapProductCategory(product) {
  const category = CATEGORIES_BY_ID[product.category_id] || {
    category_name: '-',
    watch_type: null,
    brand_origin: null,
  };

  return {
    ...product,
    category_name: category.category_name,
    watch_type: category.watch_type,
    brand_origin: category.brand_origin,
  };
}

module.exports = {
  CATEGORIES,
  CATEGORIES_BY_ID,
  WATCH_TYPE_TO_CATEGORY_ID,
  VALID_CATEGORY_IDS,
  mapProductCategory,
};
