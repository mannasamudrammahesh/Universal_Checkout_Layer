'use strict';

/**
 * src/routes/agent.js
 *
 * Agentic Commerce Routes.
 *
 * POST /agent/purchase
 * Accepts:
 * {
 *   prompt: string,       // e.g. "Buy me a chemistry textbook under ₹500 from BookNest"
 *   mandate_id: string,   // active human mandate
 *   user_id?: string,
 *   agent_id?: string
 * }
 */

const express = require('express');
const { processAgentPurchase } = require('../services/agentService');

const router = express.Router();

router.post('/purchase', async (req, res, next) => {
  try {
    const { prompt, mandate_id, user_id, agent_id } = req.body;

    const result = await processAgentPurchase({
      prompt,
      mandate_id,
      user_id,
      agent_id,
    });

    const statusCode = result.approved ? 201 : (result.status === 'blocked_by_mandate' ? 403 : 200);
    return res.status(statusCode).json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
