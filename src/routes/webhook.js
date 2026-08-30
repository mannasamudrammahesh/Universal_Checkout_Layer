'use strict';

/**
 * src/routes/webhook.js
 *
 * POST /webhook/razorpay
 *
 * Razorpay sends webhook events to this endpoint when payment status changes.
 * We handle:
 *   - payment.captured  → mark transaction as "paid",  log payment_settled
 *   - payment.failed    → mark transaction as "failed", log payment_failed
 *
 * IMPORTANT: This route must receive the RAW request body (not parsed JSON)
 * for HMAC signature verification to work. We use express.raw() here.
 *
 * Security: Every request is verified against the HMAC-SHA256 signature
 * in the X-Razorpay-Signature header before any processing happens.
 */

const express = require('express');
const { getDb } = require('../db');
const { AppError } = require('../utils/errors');
const { verifyWebhookSignature } = require('../services/razorpayService');
const { logAuditEvent, AUDIT_ACTIONS } = require('../services/auditService');

const router = express.Router();

// Must parse raw body for HMAC verification — NOT json()
router.post(
  '/',
  express.raw({ type: 'application/json' }),
  (req, res, next) => {
    // ── Step 1: Verify webhook signature ───────────────────────────────────
    const signature = req.headers['x-razorpay-signature'];

    if (!signature) {
      return next(new AppError('Missing X-Razorpay-Signature header', 400, 'MISSING_SIGNATURE'));
    }

    let rawBody;
    let event;

    try {
      rawBody = req.body.toString('utf8');
      verifyWebhookSignature(rawBody, signature);
      event = JSON.parse(rawBody);
    } catch (err) {
      console.warn(`[WEBHOOK] Rejected: ${err.message}`);
      return next(err instanceof AppError ? err : new AppError(err.message, 400, 'INVALID_PAYLOAD'));
    }

    const { event: eventType, payload } = event;

    console.log(`[WEBHOOK] Received event: ${eventType}`);

    // ── Step 2: Route by event type ────────────────────────────────────────
    try {
      const db = getDb();

      switch (eventType) {
        case 'payment.captured': {
          const payment  = payload.payment.entity;
          const orderId  = payment.order_id;
          const paymentId = payment.id;

          const txn = db
            .prepare('SELECT * FROM transactions WHERE razorpay_order_id = ?')
            .get(orderId);

          if (!txn) {
            console.warn(`[WEBHOOK] No transaction found for order ${orderId} — skipping`);
            return res.json({ status: 'ignored', reason: 'Transaction not in local DB' });
          }

          const now = new Date().toISOString();
          db.prepare(`
            UPDATE transactions
            SET status = 'paid', razorpay_payment_id = ?, updated_at = ?
            WHERE razorpay_order_id = ?
          `).run(paymentId, now, orderId);

          logAuditEvent({
            buyer_type:     txn.mandate_id ? 'agent' : 'human',
            user_id:        txn.user_id,
            agent_id:       null,  // not available from webhook payload
            action:         AUDIT_ACTIONS.PAYMENT_SETTLED,
            reason:         `Payment ${paymentId} captured successfully`,
            amount:         txn.amount,
            platform_id:    txn.platform_id,
            product_id:     txn.product_id,
            mandate_id:     txn.mandate_id,
            transaction_id: txn.id,
          });

          console.log(`[WEBHOOK] ✅ Payment settled | txn=${txn.id} payment=${paymentId}`);
          break;
        }

        case 'payment.failed': {
          const payment = payload.payment.entity;
          const orderId = payment.order_id;

          const txn = db
            .prepare('SELECT * FROM transactions WHERE razorpay_order_id = ?')
            .get(orderId);

          if (!txn) {
            console.warn(`[WEBHOOK] No transaction found for order ${orderId} — skipping`);
            return res.json({ status: 'ignored', reason: 'Transaction not in local DB' });
          }

          const now = new Date().toISOString();
          db.prepare(`
            UPDATE transactions
            SET status = 'failed', updated_at = ?
            WHERE razorpay_order_id = ?
          `).run(now, orderId);

          const failureReason = payment.error_description || payment.error_reason || 'Unknown reason';

          logAuditEvent({
            buyer_type:     txn.mandate_id ? 'agent' : 'human',
            user_id:        txn.user_id,
            agent_id:       null,
            action:         AUDIT_ACTIONS.PAYMENT_FAILED,
            reason:         `Payment failed: ${failureReason}`,
            amount:         txn.amount,
            platform_id:    txn.platform_id,
            product_id:     txn.product_id,
            mandate_id:     txn.mandate_id,
            transaction_id: txn.id,
          });

          console.log(`[WEBHOOK] ❌ Payment failed | txn=${txn.id} reason=${failureReason}`);
          break;
        }

        default:
          // Acknowledge unhandled event types without error
          console.log(`[WEBHOOK] Unhandled event type: ${eventType} — acknowledged`);
          return res.json({ status: 'acknowledged', event: eventType });
      }
    } catch (err) {
      return next(err);
    }

    // Razorpay requires a 200 response to stop retrying
    return res.json({ status: 'processed', event: eventType });
  }
);

module.exports = router;
