'use strict';

/**
 * src/services/mandateService.js
 *
 * Mandate system — the core differentiator of Universal Checkout Layer.
 *
 * A "mandate" represents a human's authorisation for an AI agent to make
 * purchases on their behalf, within defined bounds:
 *   - max_amount           : per-transaction ceiling (in paise)
 *   - category_restriction : only a specific product category (nullable)
 *   - platform_restriction : only a specific merchant platform (nullable)
 *   - expires_at           : hard expiry timestamp
 *   - status               : active / expired / revoked
 *
 * The key function is verifyMandate(), which enforces all constraints and
 * returns either { approved: true } or { approved: false, reason: "..." }
 * where the reason is ALWAYS specific and human-readable.
 */

const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db');
const { AppError } = require('../utils/errors');

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Converts paise (integer) to a formatted rupee string like "₹1,000.00"
 */
function formatRupees(paise) {
  return `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Creates a new mandate.
 *
 * @param {object} params
 * @param {string} params.user_id
 * @param {string} params.agent_id
 * @param {number} params.max_amount            - in paise
 * @param {string|null} params.category_restriction - null = any
 * @param {string|null} params.platform_restriction - null = any
 * @param {number} params.expires_in_hours
 * @returns {object} Created mandate row
 */
function createMandate(params) {
  const {
    user_id,
    agent_id,
    max_amount,
    category_restriction = null,
    platform_restriction = null,
    expires_in_hours,
  } = params;

  if (!user_id || !agent_id) {
    throw new AppError('user_id and agent_id are required', 400, 'VALIDATION_ERROR');
  }
  if (!Number.isFinite(max_amount) || max_amount <= 0) {
    throw new AppError('max_amount must be a positive number (in paise)', 400, 'VALIDATION_ERROR');
  }
  if (!Number.isFinite(expires_in_hours)) {
    throw new AppError('expires_in_hours must be a number', 400, 'VALIDATION_ERROR');
  }

  const id         = uuidv4();
  const now        = new Date();
  const created_at = now.toISOString();
  const expires_at = new Date(now.getTime() + expires_in_hours * 60 * 60 * 1000).toISOString();
  const initialStatus = new Date(expires_at) < now ? 'expired' : 'active';

  const db = getDb();
  db.prepare(`
    INSERT INTO mandates
      (id, user_id, agent_id, max_amount, category_restriction, platform_restriction,
       created_at, expires_at, status)
    VALUES
      (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    user_id,
    agent_id,
    max_amount,
    category_restriction || null,
    platform_restriction || null,
    created_at,
    expires_at,
    initialStatus
  );

  console.log(`[MANDATE] Created ${id} | user=${user_id} agent=${agent_id} max=${formatRupees(max_amount)} expires=${expires_at}`);

  return getMandateById(id);
}

/**
 * Retrieves a mandate by ID.
 * Auto-expires the mandate in the DB if past expires_at.
 *
 * @param {string} id - Mandate UUID
 * @returns {object|null} Mandate row (with updated status) or null if not found
 */
function getMandateById(id) {
  const db = getDb();
  const mandate = db.prepare('SELECT * FROM mandates WHERE id = ?').get(id);

  if (!mandate) return null;

  // Auto-expire if the time has passed but DB still says 'active'
  if (mandate.status === 'active' && new Date(mandate.expires_at) < new Date()) {
    db.prepare("UPDATE mandates SET status = 'expired' WHERE id = ?").run(id);
    mandate.status = 'expired';
  }

  return mandate;
}

/**
 * Revokes a mandate immediately.
 * Revoked mandates cannot be re-activated.
 *
 * @param {string} id - Mandate UUID
 */
function revokeMandate(id) {
  const db = getDb();
  const result = db.prepare("UPDATE mandates SET status = 'revoked' WHERE id = ? AND status = 'active'").run(id);
  if (result.changes === 0) {
    throw new AppError(`Mandate ${id} not found or not in active state`, 404, 'MANDATE_NOT_FOUND');
  }
}

/**
 * ─── Core Verification Logic ────────────────────────────────────────────────
 *
 * Checks whether a proposed transaction is within the mandate's bounds.
 * Every rejection has a SPECIFIC, human-readable reason explaining exactly
 * what constraint was violated — this is critical for explainability.
 *
 * @param {string} mandateId          - UUID of the mandate to verify
 * @param {number} attemptedAmount    - Proposed transaction amount in paise
 * @param {string} attemptedCategory  - Product category of the item being purchased
 * @param {string} attemptedPlatform  - Platform ID where the purchase is happening
 *
 * @returns {{ approved: true }}
 *       OR {{ approved: false, reason: string }}
 */
function verifyMandate(mandateId, attemptedAmount, attemptedCategory, attemptedPlatform) {
  // ── Step 1: Retrieve mandate (auto-expires if needed) ──────────────────────
  const mandate = getMandateById(mandateId);

  if (!mandate) {
    return {
      approved: false,
      reason: `Mandate '${mandateId}' does not exist`,
    };
  }

  // ── Step 2: Check revocation ───────────────────────────────────────────────
  if (mandate.status === 'revoked') {
    return {
      approved: false,
      reason: `Mandate '${mandateId}' has been revoked and is no longer valid`,
    };
  }

  // ── Step 3: Check expiry ───────────────────────────────────────────────────
  if (mandate.status === 'expired') {
    const expiryDate = new Date(mandate.expires_at).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    return {
      approved: false,
      reason: `Mandate '${mandateId}' expired on ${expiryDate}`,
    };
  }

  // ── Step 4: Check platform restriction ────────────────────────────────────
  if (mandate.platform_restriction !== null) {
    if (attemptedPlatform !== mandate.platform_restriction) {
      return {
        approved: false,
        reason: `Platform '${attemptedPlatform}' is not permitted; this mandate restricts purchases to '${mandate.platform_restriction}'`,
      };
    }
  }

  // ── Step 5: Check category restriction ────────────────────────────────────
  if (mandate.category_restriction !== null) {
    if (attemptedCategory !== mandate.category_restriction) {
      return {
        approved: false,
        reason: `Category '${attemptedCategory}' is not permitted; this mandate restricts purchases to '${mandate.category_restriction}'`,
      };
    }
  }

  // ── Step 6: Check amount ───────────────────────────────────────────────────
  if (attemptedAmount > mandate.max_amount) {
    return {
      approved: false,
      reason: `Requested amount ${formatRupees(attemptedAmount)} exceeds mandate limit of ${formatRupees(mandate.max_amount)}`,
    };
  }

  // ── All checks passed ──────────────────────────────────────────────────────
  return { approved: true };
}

module.exports = {
  createMandate,
  getMandateById,
  revokeMandate,
  verifyMandate,
};
