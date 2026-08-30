'use strict';

/**
 * src/routes/catalog.js
 *
 * GET /catalog/:platformId
 *
 * Returns all in-stock and out-of-stock products for a given platform.
 * Platform data is stored in the SQLite products table (seeded from src/db/seed.js).
 *
 * This endpoint is intentionally generic — any merchant platform can be added
 * by inserting rows with a new platform_id (no code changes required).
 *
 * Response shape:
 * {
 *   platform_id: string,
 *   count: number,
 *   products: [{ id, platform_id, name, description, category, price, currency, in_stock, tags }]
 * }
 */

const express = require('express');
const { getDb } = require('../db');
const { AppError } = require('../utils/errors');

const router = express.Router();

// ─── GET /catalog/:platformId ─────────────────────────────────────────────────
router.get('/:platformId', (req, res, next) => {
  try {
    const { platformId } = req.params;
    const { category, in_stock } = req.query;

    const db = getDb();

    // Verify the platform exists at all
    const platformExists = db
      .prepare('SELECT 1 FROM products WHERE platform_id = ? LIMIT 1')
      .get(platformId);

    if (!platformExists) {
      throw new AppError(
        `Platform '${platformId}' not found. Available platforms can be listed at /catalog.`,
        404,
        'PLATFORM_NOT_FOUND'
      );
    }

    // Build dynamic query with optional filters
    let query = 'SELECT * FROM products WHERE platform_id = ?';
    const queryParams = [platformId];

    if (category) {
      query += ' AND category = ?';
      queryParams.push(category);
    }

    if (in_stock !== undefined) {
      query += ' AND in_stock = ?';
      queryParams.push(in_stock === 'true' ? 1 : 0);
    }

    query += ' ORDER BY category, name';

    const rows = db.prepare(query).all(...queryParams);

    // Parse tags JSON string back to array
    const products = rows.map((row) => ({
      ...row,
      in_stock: Boolean(row.in_stock),
      tags: JSON.parse(row.tags),
      price_rupees: (row.price / 100).toFixed(2),  // convenience field
    }));

    res.json({
      platform_id: platformId,
      count: products.length,
      products,
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /catalog — list all known platforms ──────────────────────────────────
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const platforms = db
      .prepare(`
        SELECT platform_id, COUNT(*) as product_count,
               SUM(CASE WHEN in_stock = 1 THEN 1 ELSE 0 END) as in_stock_count
        FROM products
        GROUP BY platform_id
        ORDER BY platform_id
      `)
      .all();

    res.json({
      platforms,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
