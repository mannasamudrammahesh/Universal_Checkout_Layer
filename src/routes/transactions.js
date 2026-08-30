'use strict';

/**
 * src/routes/transactions.js
 *
 * Transaction query endpoints for checking payment state and audit tracking.
 *
 * GET /transactions/:id
 * GET /transactions (recent list)
 * GET /transactions/audit (recent audit logs)
 */

const express = require('express');
const { getDb } = require('../db');
const { AppError } = require('../utils/errors');

const router = express.Router();

// ─── GET /transactions/:id ───────────────────────────────────────────────────
router.get('/:id', (req, res, next) => {
  try {
    const db = getDb();
    const txn = db
      .prepare(`
        SELECT t.*, p.name as product_name, p.category as product_category
        FROM transactions t
        LEFT JOIN products p ON t.product_id = p.id
        WHERE t.id = ?
      `)
      .get(req.params.id);

    if (!txn) {
      throw new AppError(`Transaction '${req.params.id}' not found`, 404, 'TRANSACTION_NOT_FOUND');
    }

    res.json({
      transaction: {
        ...txn,
        amount_rupees: `₹${(txn.amount / 100).toFixed(2)}`,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /transactions (recent transactions) ──────────────────────────────────
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const transactions = db
      .prepare(`
        SELECT t.*, p.name as product_name, p.category as product_category
        FROM transactions t
        LEFT JOIN products p ON t.product_id = p.id
        ORDER BY t.created_at DESC
        LIMIT 50
      `)
      .all();

    res.json({
      count: transactions.length,
      transactions: transactions.map(t => ({
        ...t,
        amount_rupees: `₹${(t.amount / 100).toFixed(2)}`,
      })),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
