'use strict';

/**
 * src/db/index.js
 *
 * SQLite connection and schema initialisation.
 * Uses node:sqlite DatabaseSync (built into Node.js, synchronous, zero-dependency).
 *
 * Call `getDb()` anywhere in the app to get the singleton DB instance.
 * The database file is created automatically if it does not exist.
 */

const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const DB_PATH = process.env.DB_PATH || './data/checkout.db';

// Ensure the directory for the DB file exists
const dbDir = path.dirname(path.resolve(DB_PATH));
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Singleton instance
let _db = null;

/**
 * Returns the singleton SQLite database instance.
 * Creates and initialises the schema on first call.
 */
function getDb() {
  if (_db) return _db;

  _db = new DatabaseSync(path.resolve(DB_PATH));

  _initSchema(_db);

  return _db;
}

/**
 * Creates all tables if they do not already exist.
 * Idempotent — safe to call on every startup.
 */
function _initSchema(db) {
  db.exec(`
    -- ─── Products (Catalog) ────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS products (
      id          TEXT PRIMARY KEY,
      platform_id TEXT NOT NULL,
      name        TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category    TEXT NOT NULL,
      price       REAL NOT NULL,          -- in paise (INR smallest unit)
      currency    TEXT NOT NULL DEFAULT 'INR',
      in_stock    INTEGER NOT NULL DEFAULT 1,  -- 1 = true, 0 = false
      tags        TEXT NOT NULL DEFAULT '[]'   -- JSON array stored as string
    );

    CREATE INDEX IF NOT EXISTS idx_products_platform ON products(platform_id);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);

    -- ─── Mandates ──────────────────────────────────────────────────────────
    -- A mandate represents a human's authorisation for an AI agent to make
    -- purchases on their behalf, within defined limits.
    CREATE TABLE IF NOT EXISTS mandates (
      id                   TEXT PRIMARY KEY,
      user_id              TEXT NOT NULL,
      agent_id             TEXT NOT NULL,
      max_amount           REAL NOT NULL,   -- maximum allowed transaction in paise
      category_restriction TEXT,            -- NULL = any category allowed
      platform_restriction TEXT,            -- NULL = any platform allowed
      created_at           TEXT NOT NULL,
      expires_at           TEXT NOT NULL,
      status               TEXT NOT NULL DEFAULT 'active'
        CHECK(status IN ('active', 'expired', 'revoked'))
    );

    CREATE INDEX IF NOT EXISTS idx_mandates_user ON mandates(user_id);
    CREATE INDEX IF NOT EXISTS idx_mandates_agent ON mandates(agent_id);

    -- ─── Transactions ──────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS transactions (
      id                  TEXT PRIMARY KEY,
      razorpay_order_id   TEXT NOT NULL,
      razorpay_payment_id TEXT,            -- populated after payment webhook
      amount              REAL NOT NULL,   -- in paise
      currency            TEXT NOT NULL DEFAULT 'INR',
      status              TEXT NOT NULL DEFAULT 'created'
        CHECK(status IN ('created', 'paid', 'failed')),
      mandate_id          TEXT,            -- NULL for human buyers
      user_id             TEXT NOT NULL,
      platform_id         TEXT NOT NULL,
      product_id          TEXT NOT NULL,
      created_at          TEXT NOT NULL,
      updated_at          TEXT NOT NULL,
      FOREIGN KEY (mandate_id) REFERENCES mandates(id)
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_order ON transactions(razorpay_order_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_user  ON transactions(user_id);

    -- ─── Audit Log ─────────────────────────────────────────────────────────
    -- Every meaningful action in the system is written here.
    -- This is what makes the system "explainable".
    CREATE TABLE IF NOT EXISTS audit_log (
      id             TEXT PRIMARY KEY,
      timestamp      TEXT NOT NULL,
      buyer_type     TEXT NOT NULL CHECK(buyer_type IN ('human', 'agent')),
      user_id        TEXT NOT NULL,
      agent_id       TEXT,              -- NULL for human buyers
      action         TEXT NOT NULL
        CHECK(action IN (
          'checkout_attempt',
          'checkout_approved',
          'checkout_rejected',
          'payment_settled',
          'payment_failed'
        )),
      reason         TEXT,              -- human-readable context / rejection reason
      amount         REAL,              -- in paise
      platform_id    TEXT,
      product_id     TEXT,
      mandate_id     TEXT,
      transaction_id TEXT,
      FOREIGN KEY (mandate_id)    REFERENCES mandates(id),
      FOREIGN KEY (transaction_id) REFERENCES transactions(id)
    );

    CREATE INDEX IF NOT EXISTS idx_audit_user      ON audit_log(user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_action    ON audit_log(action);
    CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_log(timestamp);
  `);
}

module.exports = { getDb };
