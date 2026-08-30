'use strict';

/**
 * src/routes/audit.js
 *
 * GET /audit — returns system audit events with dynamic filtering:
 *   - ?platform=platform_a | platform_b | platform_c
 *   - ?buyer_type=human | agent
 *   - ?action=checkout_approved | checkout_rejected | checkout_attempt | payment_settled | payment_failed
 *   - ?limit=50
 */

const express = require('express');
const { getDb } = require('../db');

const router = express.Router();

router.get('/', (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit || '100', 10);
    const { platform, buyer_type, action } = req.query;

    let sql = `
      SELECT a.*, p.name as product_name
      FROM audit_log a
      LEFT JOIN products p ON a.product_id = p.id
      WHERE 1=1
    `;
    const params = [];

    if (platform && platform !== 'all') {
      sql += ' AND a.platform_id = ?';
      params.push(platform);
    }

    if (buyer_type && buyer_type !== 'all') {
      sql += ' AND a.buyer_type = ?';
      params.push(buyer_type);
    }

    if (action && action !== 'all') {
      sql += ' AND a.action = ?';
      params.push(action);
    }

    sql += ' ORDER BY a.timestamp DESC LIMIT ?';
    params.push(limit);

    const db = getDb();
    const logs = db.prepare(sql).all(...params);

    res.json({
      count: logs.length,
      logs: logs.map(l => ({
        ...l,
        amount_rupees: l.amount != null ? `₹${(l.amount / 100).toFixed(2)}` : null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
