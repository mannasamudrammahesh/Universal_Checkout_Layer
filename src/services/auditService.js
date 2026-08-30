'use strict';

/**
 * src/services/auditService.js
 *
 * Central audit logging service.
 * Every meaningful action in the system calls logAuditEvent().
 * This is what makes the Universal Checkout Layer "explainable".
 *
 * All audit records are immutable after creation — we only INSERT, never UPDATE.
 */

const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db');

/**
 * Valid action types.
 * Using a frozen object so we get autocomplete and catch typos at runtime.
 */
const AUDIT_ACTIONS = Object.freeze({
  CHECKOUT_ATTEMPT:   'checkout_attempt',
  CHECKOUT_APPROVED:  'checkout_approved',
  CHECKOUT_REJECTED:  'checkout_rejected',
  PAYMENT_SETTLED:    'payment_settled',
  PAYMENT_FAILED:     'payment_failed',
});

/**
 * Writes a single row to the audit_log table.
 *
 * @param {object} params
 * @param {string} params.buyer_type       - "human" | "agent"
 * @param {string} params.user_id
 * @param {string} [params.agent_id]       - null for human buyers
 * @param {string} params.action           - one of AUDIT_ACTIONS values
 * @param {string} [params.reason]         - human-readable context or rejection reason
 * @param {number} [params.amount]         - in paise
 * @param {string} [params.platform_id]
 * @param {string} [params.product_id]
 * @param {string} [params.mandate_id]
 * @param {string} [params.transaction_id]
 * @returns {object} The inserted audit log row (with generated id and timestamp)
 */
function logAuditEvent(params) {
  const {
    buyer_type,
    user_id,
    agent_id       = null,
    action,
    reason         = null,
    amount         = null,
    platform_id    = null,
    product_id     = null,
    mandate_id     = null,
    transaction_id = null,
  } = params;

  const id        = uuidv4();
  const timestamp = new Date().toISOString();

  const db = getDb();

  db.prepare(`
    INSERT INTO audit_log
      (id, timestamp, buyer_type, user_id, agent_id, action, reason,
       amount, platform_id, product_id, mandate_id, transaction_id)
    VALUES
      (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    timestamp,
    buyer_type,
    user_id,
    agent_id,
    action,
    reason,
    amount,
    platform_id,
    product_id,
    mandate_id,
    transaction_id
  );

  // Also echo to console with a clear prefix so it's visible during development
  console.log(`[AUDIT] ${timestamp} | ${action.toUpperCase().padEnd(20)} | buyer=${buyer_type} user=${user_id}${agent_id ? ` agent=${agent_id}` : ''}${amount != null ? ` amount=₹${(amount / 100).toFixed(2)}` : ''}${reason ? ` | ${reason}` : ''}`);

  return { id, timestamp, buyer_type, user_id, agent_id, action, reason, amount, platform_id, product_id, mandate_id, transaction_id };
}

module.exports = { logAuditEvent, AUDIT_ACTIONS };
