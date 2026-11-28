const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  CATEGORIES,
  VALID_CATEGORY_IDS,
  mapProductCategory,
} = require('../constants/categories');
const {
  parsePositiveInt,
  parseNonNegativeInt,
  parseFiniteNumber,
  isValidDateString,
  parsePagination,
  roundCurrency,
  getJwtSecret,
} = require('../utils/validators');

describe('backend/utils/validators', () => {
  it('parsePositiveInt accepts integers >= 1 and rejects invalid inputs', () => {
    assert.equal(parsePositiveInt(1), 1);
    assert.equal(parsePositiveInt('42'), 42);
    assert.equal(parsePositiveInt(' 7 '), 7);
    assert.equal(parsePositiveInt(0), null);
    assert.equal(parsePositiveInt('0'), null);
    assert.equal(parsePositiveInt(-3), null);
    assert.equal(parsePositiveInt('12abc'), null);
    assert.equal(parsePositiveInt('1.5'), null);
    assert.equal(parsePositiveInt(1.5), null);
    assert.equal(parsePositiveInt(null), null);
    assert.equal(parsePositiveInt(undefined), null);
  });

  it('parseNonNegativeInt accepts integers >= 0 and rejects invalid inputs', () => {
    assert.equal(parseNonNegativeInt(0), 0);
    assert.equal(parseNonNegativeInt('0'), 0);
    assert.equal(parseNonNegativeInt('15'), 15);
    assert.equal(parseNonNegativeInt(-1), null);
    assert.equal(parseNonNegativeInt('-1'), null);
    assert.equal(parseNonNegativeInt('abc'), null);
    assert.equal(parseNonNegativeInt(2.2), null);
  });

  it('parseFiniteNumber rejects NaN, Infinity, booleans, and empty strings', () => {
    assert.equal(parseFiniteNumber(100), 100);
    assert.equal(parseFiniteNumber('25.5'), 25.5);
    assert.equal(parseFiniteNumber(0), 0);
    assert.equal(parseFiniteNumber(''), null);
    assert.equal(parseFiniteNumber('   '), null);
    assert.equal(parseFiniteNumber('abc'), null);
    assert.equal(parseFiniteNumber(NaN), null);
    assert.equal(parseFiniteNumber(Infinity), null);
    assert.equal(parseFiniteNumber(true), null);
    assert.equal(parseFiniteNumber(null), null);
  });

  it('isValidDateString validates real YYYY-MM-DD calendar dates', () => {
    assert.equal(isValidDateString('2026-11-29'), true);
    assert.equal(isValidDateString('2024-02-29'), true);
    assert.equal(isValidDateString('2026-02-29'), false);
    assert.equal(isValidDateString('2026-02-30'), false);
    assert.equal(isValidDateString('2026-13-01'), false);
    assert.equal(isValidDateString('29-11-2026'), false);
    assert.equal(isValidDateString('not-a-date'), false);
    assert.equal(isValidDateString(null), false);
  });

  it('parsePagination applies defaults and validates boundaries', () => {
    assert.deepEqual(parsePagination({}), { page: 1, limit: 20, offset: 0 });
    assert.deepEqual(parsePagination({ page: '3', limit: '10' }), {
      page: 3,
      limit: 10,
      offset: 20,
    });
    assert.ok(parsePagination({ page: '0' }).error);
    assert.ok(parsePagination({ page: '-1' }).error);
    assert.ok(parsePagination({ limit: '0' }).error);
    assert.ok(parsePagination({ limit: '101' }).error);
    assert.ok(parsePagination({ limit: 'abc' }).error);
  });

  it('roundCurrency rounds accurately to 2 decimal places', () => {
    assert.equal(roundCurrency(225000 * 0.1), 22500);
    assert.equal(roundCurrency(10.005), 10.01);
    assert.equal(roundCurrency(1.0000000001), 1);
  });

  it('getJwtSecret throws 500 error when missing and returns secret when set', () => {
    const prev = process.env.JWT_SECRET;
    try {
      delete process.env.JWT_SECRET;
      assert.throws(() => getJwtSecret(), (err) => err.status === 500);

      process.env.JWT_SECRET = 'test_secret_value';
      assert.equal(getJwtSecret(), 'test_secret_value');
    } finally {
      if (prev === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = prev;
    }
  });
});

describe('backend/constants/categories', () => {
  it('defines the 3 static watch categories and maps products properly', () => {
    assert.equal(CATEGORIES.length, 3);
    assert.deepEqual(Array.from(VALID_CATEGORY_IDS), [1, 2, 3]);

    const mapped = mapProductCategory({ id: 1, name: 'Seiko 5', category_id: 1 });
    assert.equal(mapped.category_name, 'Jam Tangan Analog');
    assert.equal(mapped.watch_type, 'analog');
    assert.equal(mapped.brand_origin, 'impor');

    const fallback = mapProductCategory({ id: 2, name: 'Unknown', category_id: 99 });
    assert.equal(fallback.category_name, '-');
    assert.equal(fallback.watch_type, null);
  });
});
