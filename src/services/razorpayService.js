'use strict';

/**
 * src/services/razorpayService.js
 *
 * Razorpay integration service.
 * Wraps the official razorpay npm SDK with structured error handling.
 *
 * Exposed functions:
 *   - createOrder(amount, currency, receipt)
 *   - createPaymentLink(orderId, amount, customerDetails)
 *
 * All amounts are in paise (INR smallest unit). Razorpay requires this.
 */

require('dotenv').config();
const Razorpay = require('razorpay');
const { AppError } = require('../utils/errors');

// ─── Validate env vars at module load time ──────────────────────────────────
const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = process.env;

if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
  throw new Error(
    'Missing Razorpay credentials. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env'
  );
}

// ─── SDK Instance ───────────────────────────────────────────────────────────
const razorpay = new Razorpay({
  key_id:     RAZORPAY_KEY_ID,
  key_secret: RAZORPAY_KEY_SECRET,
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Formats a Razorpay API error into a structured AppError.
 * Razorpay SDK throws objects like:
 *   { statusCode, error: { code, description, field, source, step, reason } }
 */
function _wrapRazorpayError(err, context) {
  // Network / timeout errors (standard Error objects)
  if (err instanceof Error && !err.statusCode) {
    return new AppError(
      `Razorpay network error during ${context}: ${err.message}`,
      502,
      'RAZORPAY_NETWORK_ERROR',
      { originalMessage: err.message }
    );
  }

  // Razorpay API error response
  const rpError = err.error || err;
  return new AppError(
    `Razorpay API error during ${context}: ${rpError.description || rpError.message || 'Unknown error'}`,
    err.statusCode >= 400 && err.statusCode < 500 ? 400 : 502,
    'RAZORPAY_API_ERROR',
    {
      razorpay_code:        rpError.code,
      razorpay_description: rpError.description,
      razorpay_field:       rpError.field,
      http_status:          err.statusCode,
    }
  );
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Creates a Razorpay Order.
 *
 * @param {number} amount    - Amount in paise (e.g. 100000 = ₹1000)
 * @param {string} currency  - ISO currency code (default "INR")
 * @param {string} receipt   - Your internal reference (max 40 chars)
 * @returns {Promise<object>} Razorpay Order object
 *   { id, entity, amount, currency, receipt, status, ... }
 */
async function createOrder(amount, currency = 'INR', receipt) {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new AppError(
      `Invalid amount: ${amount}. Must be a positive integer in paise.`,
      400,
      'INVALID_AMOUNT'
    );
  }

  try {
    const order = await razorpay.orders.create({
      amount,
      currency,
      receipt: receipt.slice(0, 40),  // Razorpay limit
      payment_capture: 1,             // auto-capture on payment
    });

    console.log(`[RAZORPAY] Order created: ${order.id} | ₹${(amount / 100).toFixed(2)} ${currency}`);
    return order;
  } catch (err) {
    throw _wrapRazorpayError(err, 'createOrder');
  }
}

/**
 * Creates a Razorpay Payment Link tied to an existing Order.
 *
 * @param {string} orderId          - Razorpay order ID (e.g. "order_XXXXXXXX")
 * @param {number} amount           - Amount in paise
 * @param {object} customerDetails
 * @param {string} customerDetails.name
 * @param {string} customerDetails.email
 * @param {string} [customerDetails.contact]  - Phone number
 * @returns {Promise<object>} Razorpay Payment Link object
 *   { id, short_url, amount, currency, status, ... }
 */
async function createPaymentLink(orderId, amount, customerDetails = {}) {
  const { name = 'Customer', email, contact } = customerDetails;

  const customer = { name };
  if (email) customer.email = email;
  if (contact) customer.contact = contact;

  const payload = {
    amount,
    currency: 'INR',
    description: `Payment for Order ${orderId}`,
    reference_id: orderId,
    customer,
    notify: {
      sms: Boolean(contact),
      email: Boolean(email),
    },
    reminder_enable: false,
    // Payment link expires in 1 hour (3600 seconds from now)
    expire_by: Math.floor(Date.now() / 1000) + 3600,
    // Redirect to success page after payment
    callback_url: `${process.env.BASE_URL || 'http://localhost:3000'}/success.html`,
    callback_method: 'get',
  };

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const paymentLink = await razorpay.paymentLink.create(payload);
      console.log(`[RAZORPAY] Payment link created: ${paymentLink.short_url} | Order: ${orderId}`);
      return paymentLink;
    } catch (err) {
      const desc = (err?.error?.description || err?.description || err?.message || '').toLowerCase();
      const isRateLimit = err?.statusCode === 429 || desc.includes('too many requests') || desc.includes('rate limit');
      if (isRateLimit && attempt < 3) {
        console.log(`[RAZORPAY] Rate limit hit on ${orderId}, retrying in ${attempt * 1500}ms...`);
        await new Promise(r => setTimeout(r, attempt * 1500));
        continue;
      }
      
      // If payment link API is rate limited, gracefully fall back to hosted order link
      if (isRateLimit) {
        console.log(`[RAZORPAY] Payment link throttled by sandbox, using hosted order fallback for ${orderId}`);
        return {
          id: `plink_fallback_${orderId}`,
          short_url: `https://api.razorpay.com/v1/checkout/hosted?order_id=${orderId}`,
          amount,
          currency: 'INR',
          status: 'created',
        };
      }

      throw _wrapRazorpayError(err, 'createPaymentLink');
    }
  }
}

/**
 * Verifies a Razorpay webhook signature.
 * Throws AppError(401) if the signature is invalid.
 *
 * @param {string} rawBody  - Raw request body as a string
 * @param {string} signature - X-Razorpay-Signature header value
 */
function verifyWebhookSignature(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!secret) {
    throw new AppError(
      'RAZORPAY_WEBHOOK_SECRET is not configured',
      500,
      'WEBHOOK_SECRET_MISSING'
    );
  }

  const isValid = Razorpay.validateWebhookSignature(rawBody, signature, secret);

  if (!isValid) {
    throw new AppError(
      'Webhook signature verification failed — possible replay or spoofing attempt',
      401,
      'INVALID_WEBHOOK_SIGNATURE'
    );
  }
}

module.exports = { createOrder, createPaymentLink, verifyWebhookSignature };
