'use strict';

/**
 * src/routes/dashboard.js
 *
 * Analytics & Metrics API for the Universal Checkout Layer Dashboard.
 *
 * GET /dashboard/stats
 * Returns:
 *   - metrics: total_attempts, total_approved, total_rejected, total_settled, total_revenue_rupees
 *   - split: human vs agent metrics
 *   - rejection_breakdown: counts by rejection reason category
 *   - active_mandates: list of current mandates
 */

const express = require('express');
const { getDb } = require('../db');

const router = express.Router();

router.get('/stats', (req, res, next) => {
  try {
    const db = getDb();

    // 1. Overall counts by action
    const actionCounts = db.prepare(`
      SELECT action, COUNT(*) as count, SUM(COALESCE(amount, 0)) as total_paise
      FROM audit_log
      GROUP BY action
    `).all();

    const counts = {
      checkout_attempt: 0,
      checkout_approved: 0,
      checkout_rejected: 0,
      payment_settled: 0,
      payment_failed: 0,
    };

    let totalRevenuePaise = 0;

    actionCounts.forEach(row => {
      counts[row.action] = row.count;
      if (row.action === 'checkout_approved' || row.action === 'payment_settled') {
        // Track transaction volume
      }
    });

    // Calculate settled revenue from transactions table — ONLY status='paid' (actually settled)
    // Bug fix: previously included status='created' (pending), causing total_settled_txns inflation
    const revenueRow = db.prepare(`
      SELECT 
        SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END) as total_paise,
        SUM(CASE WHEN status = 'paid' AND mandate_id IS NULL THEN amount ELSE 0 END) as human_paise,
        SUM(CASE WHEN status = 'paid' AND mandate_id IS NOT NULL THEN amount ELSE 0 END) as agent_paise,
        COUNT(CASE WHEN status = 'paid' AND mandate_id IS NULL THEN 1 END) as human_txns,
        COUNT(CASE WHEN status = 'paid' AND mandate_id IS NOT NULL THEN 1 END) as agent_txns
      FROM transactions
    `).get();

    totalRevenuePaise = revenueRow?.total_paise || 0;

    // 2. Buyer split from audit log
    const buyerSplit = db.prepare(`
      SELECT 
        buyer_type,
        COUNT(CASE WHEN action = 'checkout_attempt' THEN 1 END) as attempts,
        COUNT(CASE WHEN action = 'checkout_approved' THEN 1 END) as approved,
        COUNT(CASE WHEN action = 'checkout_rejected' THEN 1 END) as rejected
      FROM audit_log
      GROUP BY buyer_type
    `).all();

    const split = {
      human: { attempts: 0, approved: 0, rejected: 0, txns: revenueRow?.human_txns || 0, revenue_rupees: `₹${((revenueRow?.human_paise || 0) / 100).toFixed(2)}` },
      agent: { attempts: 0, approved: 0, rejected: 0, txns: revenueRow?.agent_txns || 0, revenue_rupees: `₹${((revenueRow?.agent_paise || 0) / 100).toFixed(2)}` }
    };

    buyerSplit.forEach(b => {
      if (split[b.buyer_type]) {
        split[b.buyer_type].attempts = b.attempts;
        split[b.buyer_type].approved = b.approved;
        split[b.buyer_type].rejected = b.rejected;
      }
    });

    // 3. Rejection reasons categorization
    const rejections = db.prepare(`
      SELECT reason, COUNT(*) as count
      FROM audit_log
      WHERE action = 'checkout_rejected' AND reason IS NOT NULL
      GROUP BY reason
      ORDER BY count DESC
    `).all();

    // Bug fix: added 'gateway_error' bucket for Razorpay-failure-caused rejections.
    // Previously these fell into 'other', making platform+budget+category sum != total_rejected.
    const rejectionBreakdown = {
      platform_mismatch: 0,
      budget_exceeded: 0,
      category_mismatch: 0,
      expired_revoked: 0,
      gateway_error: 0,
      other: 0,
      details: rejections
    };

    rejections.forEach(r => {
      const reasonLower = r.reason.toLowerCase();
      if (reasonLower.includes('platform')) {
        rejectionBreakdown.platform_mismatch += r.count;
      } else if (reasonLower.includes('exceeds mandate limit') || reasonLower.includes('exceeds')) {
        rejectionBreakdown.budget_exceeded += r.count;
      } else if (reasonLower.includes('category')) {
        rejectionBreakdown.category_mismatch += r.count;
      } else if (reasonLower.includes('expired') || reasonLower.includes('revoked')) {
        rejectionBreakdown.expired_revoked += r.count;
      } else if (reasonLower.includes('razorpay') || reasonLower.includes('payment link') || reasonLower.includes('gateway') || reasonLower.includes('failed')) {
        rejectionBreakdown.gateway_error += r.count;
      } else {
        rejectionBreakdown.other += r.count;
      }
    });

    // 4. Mandates overview
    const mandates = db.prepare(`
      SELECT * FROM mandates
      ORDER BY created_at DESC
      LIMIT 20
    `).all().map(m => {
      // auto expire check
      let status = m.status;
      if (status === 'active' && new Date(m.expires_at) < new Date()) {
        status = 'expired';
      }
      return {
        id: m.id,
        user_id: m.user_id,
        agent_id: m.agent_id,
        max_amount_paise: m.max_amount,
        max_amount_rupees: `₹${(m.max_amount / 100).toFixed(2)}`,
        category_restriction: m.category_restriction || 'Any Category',
        platform_restriction: m.platform_restriction || 'Any Platform',
        created_at: m.created_at,
        expires_at: m.expires_at,
        status,
      };
    });

    res.json({
      summary: {
        total_attempts: counts.checkout_attempt,
        total_approved: counts.checkout_approved,
        total_rejected: counts.checkout_rejected,
        total_settled_txns: (revenueRow?.human_txns || 0) + (revenueRow?.agent_txns || 0),
        total_revenue_rupees: `₹${(totalRevenuePaise / 100).toFixed(2)}`,
        total_revenue_paise: totalRevenuePaise,
      },
      split,
      rejectionBreakdown,
      mandates,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
