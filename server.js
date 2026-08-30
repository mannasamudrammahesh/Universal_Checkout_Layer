'use strict';

/**
 * server.js — Universal Checkout Layer entry point
 *
 * Razorpay AI Buildathon | Track: AI Growth & Agentic Commerce
 *
 * Exposes:
 *   GET  /health                   — liveness check
 *   GET  /catalog                  — list all platforms
 *   GET  /catalog/:platformId      — list products for a platform
 *   POST /mandates                 — create a mandate
 *   GET  /mandates/:id             — get a mandate
 *   DELETE /mandates/:id           — revoke a mandate
 *   POST /checkout                 — unified checkout (human + agent)
 *   POST /agent/purchase           — natural language agent commerce
 *   GET  /transactions/:id         — query transaction status
 *   GET  /audit                    — live explainable audit log
 *   POST /webhook/razorpay         — Razorpay payment event webhook
 *   Static Portal (/)              — Multi-platform storefronts + AI agent chat
 */

require('dotenv').config();

const express = require('express');
const path = require('path');
const { getDb }        = require('./src/db');
const { errorHandler } = require('./src/utils/errors');

// ─── Import Routes ──────────────────────────────────────────────────────────
const catalogRouter      = require('./src/routes/catalog');
const mandatesRouter     = require('./src/routes/mandates');
const checkoutRouter     = require('./src/routes/checkout');
const webhookRouter      = require('./src/routes/webhook');
const agentRouter        = require('./src/routes/agent');
const transactionsRouter = require('./src/routes/transactions');
const auditRouter        = require('./src/routes/audit');
const dashboardRouter    = require('./src/routes/dashboard');

// ─── App Setup ───────────────────────────────────────────────────────────────
const app  = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

// ── Global Middleware ────────────────────────────────────────────────────────
// NOTE: /webhook/razorpay MUST receive the raw body for HMAC verification.
// The webhook route handles its own express.raw() middleware internally.
app.use('/webhook/razorpay', webhookRouter);

// All other routes can use parsed JSON
app.use(express.json());

// Serve static frontend portal
app.use(express.static(path.join(__dirname, 'public')));

// ── API Routes ───────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({
    status:    'ok',
    service:   'Universal Checkout Layer',
    timestamp: new Date().toISOString(),
    version:   require('./package.json').version,
  });
});

app.use('/catalog',          catalogRouter);
app.use('/mandates',         mandatesRouter);
app.use('/checkout',         checkoutRouter);
app.use('/agent',            agentRouter);
app.use('/transactions',     transactionsRouter);
app.use('/audit',            auditRouter);
app.use('/dashboard',        dashboardRouter);

// ── 404 Handler ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    error: {
      code:    'NOT_FOUND',
      message: `Route ${req.method} ${req.path} does not exist`,
    },
  });
});

// ── Global Error Handler (must be last) ──────────────────────────────────────
app.use(errorHandler);

// ─── Boot ─────────────────────────────────────────────────────────────────────
function boot() {
  try {
    getDb();
    console.log('✅ Database initialised');
  } catch (err) {
    console.error('❌ Database init failed:', err.message);
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════════════════════╗
║         Universal Checkout Layer  —  v${require('./package.json').version}              ║
║         Razorpay AI Buildathon | Agentic Commerce        ║
╠══════════════════════════════════════════════════════════╣
║  Web Portal: http://localhost:${PORT}                       ║
║  Health:     http://localhost:${PORT}/health                ║
║  Catalog:    http://localhost:${PORT}/catalog               ║
║  Agent NLP:  POST http://localhost:${PORT}/agent/purchase  ║
║  Checkout:   POST http://localhost:${PORT}/checkout         ║
╚══════════════════════════════════════════════════════════╝
`);
  });
}

boot();

module.exports = app;
