'use strict';

/**
 * src/routes/mandates.js
 *
 * POST /mandates      — Create a new mandate
 * GET  /mandates/:id  — Retrieve a mandate (with auto-expire check)
 * DELETE /mandates/:id — Revoke a mandate
 */

const express = require('express');
const { createMandate, getMandateById, revokeMandate } = require('../services/mandateService');
const { AppError } = require('../utils/errors');

const router = express.Router();

// ─── POST /mandates ───────────────────────────────────────────────────────────
// Creates a new mandate authorising an AI agent to purchase on a user's behalf.
//
// Request body:
// {
//   user_id: string,                      // who is granting the mandate
//   agent_id: string,                     // which AI agent is being authorised
//   max_amount: number,                   // maximum per-transaction amount in paise
//   category_restriction?: string|null,   // null = any category
//   platform_restriction?: string|null,   // null = any platform
//   expires_in_hours: number              // how long until the mandate expires
// }
router.post('/', (req, res, next) => {
  try {
    const {
      user_id,
      agent_id,
      max_amount,
      category_restriction = null,
      platform_restriction = null,
      expires_in_hours,
    } = req.body;

    // ── Input validation ───────────────────────────────────────────────────
    const missing = [];
    if (!user_id)                          missing.push('user_id');
    if (!agent_id)                         missing.push('agent_id');
    if (max_amount == null)                missing.push('max_amount');
    if (expires_in_hours == null)          missing.push('expires_in_hours');

    if (missing.length > 0) {
      throw new AppError(
        `Missing required fields: ${missing.join(', ')}`,
        400,
        'VALIDATION_ERROR'
      );
    }

    if (typeof max_amount !== 'number' || max_amount <= 0) {
      throw new AppError(
        'max_amount must be a positive number (in paise, e.g. 100000 = ₹1000)',
        400,
        'VALIDATION_ERROR'
      );
    }

    if (typeof expires_in_hours !== 'number') {
      throw new AppError('expires_in_hours must be a number', 400, 'VALIDATION_ERROR');
    }

    const mandate = createMandate({
      user_id,
      agent_id,
      max_amount,
      category_restriction,
      platform_restriction,
      expires_in_hours,
    });

    res.status(201).json({
      message: 'Mandate created successfully',
      mandate: _formatMandate(mandate),
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /mandates/:id ────────────────────────────────────────────────────────
// Retrieves a mandate. Automatically marks it as expired if past expires_at.
router.get('/:id', (req, res, next) => {
  try {
    const mandate = getMandateById(req.params.id);

    if (!mandate) {
      throw new AppError(`Mandate '${req.params.id}' not found`, 404, 'MANDATE_NOT_FOUND');
    }

    res.json({
      mandate: _formatMandate(mandate),
    });
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /mandates/:id ─────────────────────────────────────────────────────
// Revokes an active mandate immediately.
router.delete('/:id', (req, res, next) => {
  try {
    revokeMandate(req.params.id);
    res.json({ message: `Mandate '${req.params.id}' has been revoked` });
  } catch (err) {
    next(err);
  }
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Formats a raw DB mandate row for API response.
 * Adds human-readable rupee values alongside raw paise values.
 */
function _formatMandate(m) {
  return {
    id:                   m.id,
    user_id:              m.user_id,
    agent_id:             m.agent_id,
    max_amount_paise:     m.max_amount,
    max_amount_rupees:    `₹${(m.max_amount / 100).toFixed(2)}`,
    category_restriction: m.category_restriction,
    platform_restriction: m.platform_restriction,
    status:               m.status,
    created_at:           m.created_at,
    expires_at:           m.expires_at,
  };
}

module.exports = router;
