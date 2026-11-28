/**
 * Parse a strict positive integer (>= 1) from string or number input.
 * Returns null if the value is not a valid positive integer.
 */
function parsePositiveInt(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 1 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
  }
  return null;
}

/**
 * Parse a strict non-negative integer (>= 0) from string or number input.
 * Returns null if the value is not a valid non-negative integer.
 */
function parseNonNegativeInt(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

/**
 * Parse a finite number from numeric or non-empty numeric string input.
 * Returns null for NaN, Infinity, booleans, empty strings, or objects.
 */
function parseFiniteNumber(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Validate strict YYYY-MM-DD calendar dates.
 */
function isValidDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Parse and validate pagination query parameters.
 */
function parsePagination(query = {}, defaultLimit = 20, maxLimit = 100) {
  const page = query.page === undefined ? 1 : parsePositiveInt(query.page);
  if (page === null) {
    return { error: 'Parameter page harus berupa bilangan bulat positif.' };
  }

  const limit = query.limit === undefined ? defaultLimit : parsePositiveInt(query.limit);
  if (limit === null || limit > maxLimit) {
    return { error: `Parameter limit harus berupa bilangan bulat antara 1 dan ${maxLimit}.` };
  }

  return {
    page,
    limit,
    offset: (page - 1) * limit,
  };
}

/**
 * Round monetary values to 2 decimal places to match PostgreSQL DECIMAL(15,2).
 */
function roundCurrency(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Retrieve the configured JWT signing secret or throw a descriptive error.
 */
function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || typeof secret !== 'string' || secret.trim() === '') {
    const err = new Error('JWT_SECRET belum dikonfigurasi pada environment.');
    err.status = 500;
    throw err;
  }
  return secret;
}

module.exports = {
  parsePositiveInt,
  parseNonNegativeInt,
  parseFiniteNumber,
  isValidDateString,
  parsePagination,
  roundCurrency,
  getJwtSecret,
};
