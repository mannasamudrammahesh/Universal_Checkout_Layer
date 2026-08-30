'use strict';

/**
 * src/utils/errors.js
 *
 * AppError — a structured error class for known, handleable errors.
 * errorHandler — Express middleware that catches all errors and returns
 *   a consistent JSON response shape:
 *   { error: { code, message, details? } }
 */

class AppError extends Error {
  /**
   * @param {string} message  - Human-readable error message
   * @param {number} status   - HTTP status code (default 500)
   * @param {string} code     - Short machine-readable code (e.g. "MANDATE_DENIED")
   * @param {*}      details  - Optional extra context (logged but not always surfaced)
   */
  constructor(message, status = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Express error-handling middleware.
 * Must be registered LAST in the middleware chain (after all routes).
 */
function errorHandler(err, req, res, _next) {
  const isAppError = err instanceof AppError;

  const status  = isAppError ? err.status  : 500;
  const code    = isAppError ? err.code    : 'INTERNAL_ERROR';
  const message = isAppError ? err.message : 'An unexpected error occurred';

  // Always log the full error server-side
  console.error(`[ERROR] ${new Date().toISOString()} ${req.method} ${req.path}`, {
    code,
    message: err.message,
    stack: process.env.NODE_ENV !== 'production' ? err.stack : undefined,
    details: isAppError ? err.details : undefined,
  });

  const body = {
    error: {
      code,
      message,
    },
  };

  // In development, attach extra debug info
  if (process.env.NODE_ENV !== 'production' && isAppError && err.details) {
    body.error.details = err.details;
  }

  res.status(status).json(body);
}

module.exports = { AppError, errorHandler };
