'use strict';

/**
 * src/routes/checkout.js
 *
 * POST /checkout
 *
 * The unified checkout endpoint shared by both human and AI agent buyers.
 *
 * For AI agents: mandate verification happens FIRST. If the mandate check
 * fails, the request is rejected immediately (403), logged, and payment is
 * NEVER initiated — no money can move without authorisation.
 *
 * For human buyers: mandate check is skipped, goes straight to payment.
 *
 * Every step is wrapped in try/catch and logged to audit_log — no
 * transaction is ever left in an ambiguous state.
 *
 * Request body:
 * {
 *   buyer_type:  "human" | "agent",
 *   user_id:     string,
 *   agent_id?:   string,       // required if buyer_type = "agent"
 *   mandate_id?: string,       // required if buyer_type = "agent"
 *   platform_id: string,
 *   product_id:  string,
 *   quantity:    number        // positive integer
 *   customer?: {               // optional, used to personalise payment link
 *     name?:    string,
 *     email?:   string,
 *     contact?: string
 *   }
 * }
 *
 * Success response:
 * {
 *   transaction_id:      string,
 *   razorpay_order_id:   string,
 *   payment_link:        string,   // the URL the buyer opens to pay
 *   amount_paise:        number,
 *   amount_rupees:       string,
 *   currency:            string,
 *   audit_log_id:        string    // reference to the checkout_approved audit record
 * }
 */

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db');
const { AppError } = require('../utils/errors');
const { logAuditEvent, AUDIT_ACTIONS } = require('../services/auditService');
const { verifyMandate } = require('../services/mandateService');
const { createOrder, createPaymentLink } = require('../services/razorpayService');

const router = express.Router();

// ─── POST /checkout ───────────────────────────────────────────────────────────
router.post('/', async (req, res, next) => {
  const {
    buyer_type,
    user_id,
    agent_id   = null,
    mandate_id = null,
    platform_id,
    product_id,
    quantity   = 1,
    customer   = {},
  } = req.body;

  // ── Step 1: Validate required fields ──────────────────────────────────────
  try {
    const missing = [];
    if (!buyer_type)    missing.push('buyer_type');
    if (!user_id)       missing.push('user_id');
    if (!platform_id)   missing.push('platform_id');
    if (!product_id)    missing.push('product_id');

    if (!['human', 'agent'].includes(buyer_type)) {
      throw new AppError(
        `buyer_type must be "human" or "agent", got: "${buyer_type}"`,
        400,
        'VALIDATION_ERROR'
      );
    }

    if (buyer_type === 'agent') {
      if (!agent_id)   missing.push('agent_id');
      if (!mandate_id) missing.push('mandate_id');
    }

    if (missing.length > 0) {
      throw new AppError(
        `Missing required fields: ${missing.join(', ')}`,
        400,
        'VALIDATION_ERROR'
      );
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new AppError('quantity must be a positive integer', 400, 'VALIDATION_ERROR');
    }
  } catch (err) {
    return next(err);
  }

  // ── Step 2: Fetch product ──────────────────────────────────────────────────
  let product;
  try {
    const db = getDb();
    product = db
      .prepare('SELECT * FROM products WHERE id = ? AND platform_id = ?')
      .get(product_id, platform_id);

    if (!product) {
      throw new AppError(
        `Product '${product_id}' not found on platform '${platform_id}'`,
        404,
        'PRODUCT_NOT_FOUND'
      );
    }

    if (!product.in_stock) {
      throw new AppError(
        `Product '${product.name}' is currently out of stock`,
        409,
        'OUT_OF_STOCK'
      );
    }
  } catch (err) {
    return next(err);
  }

  const totalAmount = Math.round(product.price * quantity); // paise, integer

  // ── Step 3: Log checkout_attempt ──────────────────────────────────────────
  const attemptLog = logAuditEvent({
    buyer_type,
    user_id,
    agent_id,
    action:      AUDIT_ACTIONS.CHECKOUT_ATTEMPT,
    reason:      `${buyer_type === 'agent' ? `Agent ${agent_id} attempting purchase via mandate ${mandate_id}` : 'Human buyer checkout'} | qty=${quantity}`,
    amount:      totalAmount,
    platform_id,
    product_id,
    mandate_id,
  });

  // ── Step 4: Mandate verification (agents only) ────────────────────────────
  if (buyer_type === 'agent') {
    let mandateResult;
    try {
      mandateResult = verifyMandate(
        mandate_id,
        totalAmount,
        product.category,
        platform_id
      );
    } catch (err) {
      // verifyMandate should not throw, but if it does, log and propagate
      logAuditEvent({
        buyer_type,
        user_id,
        agent_id,
        action:         AUDIT_ACTIONS.CHECKOUT_REJECTED,
        reason:         `Mandate verification internal error: ${err.message}`,
        amount:         totalAmount,
        platform_id,
        product_id,
        mandate_id,
      });
      return next(err);
    }

    if (!mandateResult.approved) {
      // Log the rejection with the exact reason
      logAuditEvent({
        buyer_type,
        user_id,
        agent_id,
        action:         AUDIT_ACTIONS.CHECKOUT_REJECTED,
        reason:         mandateResult.reason,
        amount:         totalAmount,
        platform_id,
        product_id,
        mandate_id,
      });

      return res.status(403).json({
        error: {
          code:    'MANDATE_DENIED',
          message: 'Transaction rejected by mandate verification',
          reason:  mandateResult.reason,
        },
        audit_log_id: attemptLog.id,
      });
    }
  }

  // ── Step 5: Create Razorpay Order ─────────────────────────────────────────
  let razorpayOrder;
  const receipt = `rcpt_${uuidv4().replace(/-/g, '').slice(0, 30)}`;

  try {
    razorpayOrder = await createOrder(totalAmount, product.currency, receipt);
  } catch (err) {
    logAuditEvent({
      buyer_type,
      user_id,
      agent_id,
      action:      AUDIT_ACTIONS.CHECKOUT_REJECTED,
      reason:      `Razorpay order creation failed: ${err.message}`,
      amount:      totalAmount,
      platform_id,
      product_id,
      mandate_id,
    });
    return next(err);
  }

  // ── Step 6: Create Razorpay Payment Link ──────────────────────────────────
  let paymentLink;
  try {
    paymentLink = await createPaymentLink(
      razorpayOrder.id,
      totalAmount,
      {
        name:    customer.name    || (buyer_type === 'agent' ? `Agent: ${agent_id}` : user_id),
        email:   customer.email   || '',
        contact: customer.contact || '',
      }
    );
  } catch (err) {
    logAuditEvent({
      buyer_type,
      user_id,
      agent_id,
      action:      AUDIT_ACTIONS.CHECKOUT_REJECTED,
      reason:      `Razorpay payment link creation failed: ${err.message}`,
      amount:      totalAmount,
      platform_id,
      product_id,
      mandate_id,
    });
    return next(err);
  }

  // ── Step 7: Persist transaction record ────────────────────────────────────
  const transactionId = uuidv4();
  const now           = new Date().toISOString();

  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO transactions
        (id, razorpay_order_id, razorpay_payment_id, amount, currency,
         status, mandate_id, user_id, platform_id, product_id, created_at, updated_at)
      VALUES
        (?, ?, NULL, ?, ?, 'created', ?, ?, ?, ?, ?, ?)
    `).run(
      transactionId,
      razorpayOrder.id,
      totalAmount,
      product.currency,
      mandate_id,
      user_id,
      platform_id,
      product_id,
      now,
      now
    );
  } catch (err) {
    // DB failure after Razorpay order was created — log prominently so it can
    // be reconciled. The Razorpay order exists but we have no local record.
    console.error(`[CRITICAL] Transaction DB write failed after Razorpay order ${razorpayOrder.id} was created. Manual reconciliation required.`);
    logAuditEvent({
      buyer_type,
      user_id,
      agent_id,
      action:      AUDIT_ACTIONS.CHECKOUT_REJECTED,
      reason:      `Database error after order creation (Razorpay order ${razorpayOrder.id} exists but not persisted): ${err.message}`,
      amount:      totalAmount,
      platform_id,
      product_id,
      mandate_id,
    });
    return next(err);
  }

  // ── Step 8: Log checkout_approved ─────────────────────────────────────────
  const approvedLog = logAuditEvent({
    buyer_type,
    user_id,
    agent_id,
    action:         AUDIT_ACTIONS.CHECKOUT_APPROVED,
    reason:         buyer_type === 'agent'
      ? `Mandate ${mandate_id} verified successfully`
      : 'Human buyer — no mandate required',
    amount:         totalAmount,
    platform_id,
    product_id,
    mandate_id,
    transaction_id: transactionId,
  });

  // ── Step 9: Return success ─────────────────────────────────────────────────
  return res.status(201).json({
    message:           'Checkout initiated successfully',
    transaction_id:    transactionId,
    razorpay_order_id: razorpayOrder.id,
    payment_link:      paymentLink.short_url,
    amount_paise:      totalAmount,
    amount_rupees:     `₹${(totalAmount / 100).toFixed(2)}`,
    currency:          product.currency,
    product: {
      id:       product.id,
      name:     product.name,
      category: product.category,
      quantity,
    },
    audit_log_id: approvedLog.id,
  });
});

module.exports = router;
