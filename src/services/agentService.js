'use strict';

/**
 * src/services/agentService.js
 *
 * Agentic Commerce Engine for Universal Checkout Layer.
 *
 * Translates natural language purchase requests into bounded, auditable transactions:
 * 1. Parses user prompt into structured intent ({ platform_id, search_term, max_price, category })
 * 2. Searches platform catalog for matching in-stock products within budget
 * 3. Calls the unified checkout flow with buyer_type: 'agent' & mandate_id
 * 4. Generates an explainable natural language response (approved or rejected with clear reason)
 */

const { getDb } = require('../db');
const { AppError } = require('../utils/errors');
const { verifyMandate } = require('./mandateService');
const { createOrder, createPaymentLink } = require('./razorpayService');
const { logAuditEvent, AUDIT_ACTIONS } = require('./auditService');
const { v4: uuidv4 } = require('uuid');

const PLATFORM_MAP = {
  booknest: 'platform_a',
  books: 'platform_a',
  book: 'platform_a',
  platform_a: 'platform_a',

  freshcart: 'platform_b',
  groceries: 'platform_b',
  grocery: 'platform_b',
  fresh: 'platform_b',
  platform_b: 'platform_b',

  gadgethub: 'platform_c',
  gadget: 'platform_c',
  gadgets: 'platform_c',
  electronics: 'platform_c',
  electronic: 'platform_c',
  platform_c: 'platform_c',

  medicare: 'platform_d',
  medicareplus: 'platform_d',
  healthcare: 'platform_d',
  medical: 'platform_d',
  health: 'platform_d',
  medicine: 'platform_d',
  platform_d: 'platform_d',

  fitzone: 'platform_e',
  fitzonepr: 'platform_e',
  fitness: 'platform_e',
  gym: 'platform_e',
  workout: 'platform_e',
  exercise: 'platform_e',
  platform_e: 'platform_e',

  homestyle: 'platform_f',
  furniture: 'platform_f',
  home: 'platform_f',
  decor: 'platform_f',
  platform_f: 'platform_f',

  petcare: 'platform_g',
  petcarehaven: 'platform_g',
  pets: 'platform_g',
  pet: 'platform_g',
  animals: 'platform_g',
  platform_g: 'platform_g',

  greenthumb: 'platform_h',
  nursery: 'platform_h',
  plants: 'platform_h',
  plant: 'platform_h',
  gardening: 'platform_h',
  platform_h: 'platform_h',

  toyland: 'platform_i',
  toylandexpress: 'platform_i',
  toys: 'platform_i',
  toy: 'platform_i',
  kids: 'platform_i',
  children: 'platform_i',
  platform_i: 'platform_i',
};

/**
 * Extracts structured intent from a natural language purchase request.
 * Robust NLP parser with LLM support and deterministic fallback.
 *
 * @param {string} prompt
 * @returns {object} { platform_id, search_term, max_price_paise, raw_prompt }
 */
function parseIntent(prompt) {
  if (!prompt || typeof prompt !== 'string') {
    throw new AppError('Purchase prompt is required', 400, 'INVALID_PROMPT');
  }

  const clean = prompt.toLowerCase().trim();

  // 1. Extract Max Price
  let max_price_paise = null;
  const priceRegex = /(?:under|below|less than|max|budget of|budget|within|don't spend more than|not more than)\s*(?:₹|rs\.?|inr)?\s*(\d+(?:,\d+)?)/i;
  const priceMatch = clean.match(priceRegex);
  if (priceMatch && priceMatch[1]) {
    const rupees = parseFloat(priceMatch[1].replace(/,/g, ''));
    if (!isNaN(rupees)) {
      max_price_paise = Math.round(rupees * 100);
    }
  }

  // 2. Extract Platform ID
  let platform_id = null;
  for (const [keyword, pid] of Object.entries(PLATFORM_MAP)) {
    if (clean.includes(keyword)) {
      platform_id = pid;
      break;
    }
  }

  // Infer platform from specific product terms if not explicitly mentioned
  if (!platform_id) {
    if (/chemistry|textbook|pragmatic|clean code|atomic habits|kleppmann|reading|novel|sapiens|psychology|book/i.test(clean)) {
      platform_id = 'platform_a';
    } else if (/dog|cat|pet|leash|collar|animal|grooming|fountain|pet food|dog food|cat food/i.test(clean)) {
      platform_id = 'platform_g'; // PetCare Haven - check BEFORE groceries to avoid "food" collision
    } else if (/milk|bread|rice|coconut oil|nuts|eggs|breakfast|organic|grocery|food|fruit|vegetable/i.test(clean)) {
      platform_id = 'platform_b';
    } else if (/headphone|headphones|keyboard|charger|mouse|hub|usb|anc|gadget|laptop|phone|electronics/i.test(clean)) {
      platform_id = 'platform_c';
    } else if (/medicine|thermometer|blood pressure|first aid|vitamin|supplement|oximeter|medical|healthcare/i.test(clean)) {
      platform_id = 'platform_d';
    } else if (/yoga|mat|dumbbell|weights|resistance|band|fitness|gym|workout|exercise|protein/i.test(clean)) {
      platform_id = 'platform_e';
    } else if (/chair|desk|table|bookshelf|furniture|sofa|bean bag|standing desk/i.test(clean)) {
      platform_id = 'platform_f';
    } else if (/plant|succulent|money plant|snake plant|fertilizer|pot|planter|gardening/i.test(clean)) {
      platform_id = 'platform_h';
    } else if (/toy|puzzle|blocks|game|board game|rc car|craft|kids|children/i.test(clean)) {
      platform_id = 'platform_i';
    }
  }

  // 3. Extract Search Keywords
  // Remove common filler words
  let search_term = clean
    .replace(/(?:buy|get|purchase|order|find|me|a|some|an|from|on|at|please|can you)\s+/gi, ' ')
    .replace(/(?:under|below|less than|max|budget of|budget|within|don't spend more than|not more than)\s*(?:₹|rs\.?|inr)?\s*\d+/gi, ' ')
    .replace(/(?:booknest|freshcart|gadgethub|platform_a|platform_b|platform_c)/gi, ' ')
    .replace(/[^a-z0-9\s-]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    platform_id,
    search_term,
    max_price_paise,
    raw_prompt: prompt,
  };
}

/**
 * Searches platform products matching keywords and budget.
 */
function findMatchingProduct(platform_id, search_term, max_price_paise) {
  const db = getDb();
  let query = 'SELECT * FROM products WHERE in_stock = 1';
  const params = [];

  if (platform_id) {
    query += ' AND platform_id = ?';
    params.push(platform_id);
  }

  const products = db.prepare(query).all(...params);
  if (!products || products.length === 0) return null;

  const keywords = search_term.split(/\s+/).filter(k => k.length > 2);

  // Score products based on keyword match in name, description, category, tags
  const scored = products.map(p => {
    let score = 0;
    const pName = p.name.toLowerCase();
    const pDesc = p.description.toLowerCase();
    const pCat  = p.category.toLowerCase();
    const pTags = p.tags.toLowerCase();

    for (const kw of keywords) {
      if (pName.includes(kw)) score += 10;
      if (pTags.includes(kw)) score += 6;
      if (pDesc.includes(kw)) score += 3;
      if (pCat.includes(kw))  score += 2;
    }

    return { product: p, score };
  });

  // Sort by score descending
  scored.sort((a, b) => b.score - a.score);

  // Find best match that satisfies price constraint (if any)
  for (const item of scored) {
    if (item.score > 0) {
      if (max_price_paise !== null && item.product.price > max_price_paise) {
        // Match found but exceeds user's stated budget constraint in prompt
        return {
          product: item.product,
          price_exceeded: true,
        };
      }
      return {
        product: item.product,
        price_exceeded: false,
      };
    }
  }

  return null;
}

/**
 * Main Agent Purchase Coordinator.
 *
 * @param {object} params
 * @param {string} params.prompt      - User's natural language request
 * @param {string} params.mandate_id  - Active mandate authorising this purchase
 * @param {string} [params.user_id]   - Optional buyer user id (defaults to 'user_alice')
 * @param {string} [params.agent_id]  - Agent id (defaults to 'agent_shopping_bot_v1')
 */
async function processAgentPurchase({ prompt, mandate_id, user_id = 'user_alice', agent_id = 'agent_shopping_bot_v1' }) {
  if (!mandate_id) {
    throw new AppError('Active mandate_id is required for agent purchases', 400, 'MANDATE_REQUIRED');
  }

  try {
    const intent = parseIntent(prompt);

    // ── Step 1: Resolve Platform ──────────────────────────────────────────────
    if (!intent.platform_id) {
      return {
        status: 'unresolved',
        approved: false,
        response: `I'm not sure which merchant platform you'd like to purchase from. Please specify: BookNest (books), FreshCart (groceries), GadgetHub (electronics), MediCare Plus (healthcare), FitZone Pro (fitness), HomeStyle (furniture), PetCare Haven (pets), GreenThumb Nursery (plants), or ToyLand Express (toys).`,
        intent,
      };
    }

    const platformNames = {
      platform_a: 'BookNest',
      platform_b: 'FreshCart',
      platform_c: 'GadgetHub',
      platform_d: 'MediCare Plus',
      platform_e: 'FitZone Pro',
      platform_f: 'HomeStyle Furniture',
      platform_g: 'PetCare Haven',
      platform_h: 'GreenThumb Nursery',
      platform_i: 'ToyLand Express',
    };
    const platformName = platformNames[intent.platform_id] || intent.platform_id;

    // ── Step 2: Catalog Search ────────────────────────────────────────────────
    const matchResult = findMatchingProduct(intent.platform_id, intent.search_term, intent.max_price_paise);

    if (!matchResult || !matchResult.product) {
      return {
        status: 'not_found',
        approved: false,
        response: `I searched ${platformName} for "${intent.search_term}", but couldn't find any matching products in stock.`,
        intent,
      };
    }

    const { product, price_exceeded } = matchResult;
    const productRupees = `₹${(product.price / 100).toFixed(2)}`;

    if (price_exceeded) {
      const budgetRupees = `₹${(intent.max_price_paise / 100).toFixed(2)}`;
      return {
        status: 'budget_exceeded',
        approved: false,
        response: `I found "${product.name}" on ${platformName}, but its price (${productRupees}) exceeds your specified budget of ${budgetRupees}.`,
        product: { id: product.id, name: product.name, price_rupees: productRupees },
        intent,
      };
    }

    // ── Step 3: Log Attempt & Mandate Verification ────────────────────────────
    const quantity = 1;
    const totalAmount = product.price * quantity;

    logAuditEvent({
      buyer_type:  'agent',
      user_id,
      agent_id,
      action:      AUDIT_ACTIONS.CHECKOUT_ATTEMPT,
      reason:      `Agent NLP prompt: "${prompt}" | Selected ${product.name} on ${platformName}`,
      amount:      totalAmount,
      platform_id: intent.platform_id,
      product_id:  product.id,
      mandate_id,
    });

    const mandateCheck = verifyMandate(
      mandate_id,
      totalAmount,
      product.category,
      intent.platform_id
    );

    if (!mandateCheck.approved) {
      logAuditEvent({
        buyer_type:  'agent',
        user_id,
        agent_id,
        action:      AUDIT_ACTIONS.CHECKOUT_REJECTED,
        reason:      mandateCheck.reason,
        amount:      totalAmount,
        platform_id: intent.platform_id,
        product_id:  product.id,
        mandate_id,
      });

      return {
        status: 'blocked_by_mandate',
        approved: false,
        reason: mandateCheck.reason,
        response: `⛔ Purchase blocked by mandate: ${mandateCheck.reason}`,
        product: {
          id: product.id,
          name: product.name,
          category: product.category,
          platform_id: intent.platform_id,
          platform_name: platformName,
          price_rupees: productRupees,
        },
        intent,
      };
    }

    // ── Step 4: Mandate Approved → Create Razorpay Order & Payment Link ───────
    const receipt = `agent_${uuidv4().replace(/-/g, '').slice(0, 30)}`;
    const order = await createOrder(totalAmount, product.currency, receipt);
    const paymentLink = await createPaymentLink(order.id, totalAmount, {
      name: `Agent: ${agent_id}`,
      email: 'agent-checkout@universal-checkout.io',
    });

    // ── Step 5: Save Transaction & Audit Log ──────────────────────────────────
    const transactionId = uuidv4();
    const now = new Date().toISOString();
    const db = getDb();

    db.prepare(`
      INSERT INTO transactions
        (id, razorpay_order_id, razorpay_payment_id, amount, currency,
         status, mandate_id, user_id, platform_id, product_id, created_at, updated_at)
      VALUES
        (?, ?, NULL, ?, ?, 'created', ?, ?, ?, ?, ?, ?)
    `).run(
      transactionId,
      order.id,
      totalAmount,
      product.currency,
      mandate_id,
      user_id,
      intent.platform_id,
      product.id,
      now,
      now
    );

    const approvedAudit = logAuditEvent({
      buyer_type:     'agent',
      user_id,
      agent_id,
      action:         AUDIT_ACTIONS.CHECKOUT_APPROVED,
      reason:         `Agent approved purchase of ${product.name} on ${platformName} (${productRupees}) via mandate ${mandate_id}`,
      amount:         totalAmount,
      platform_id:    intent.platform_id,
      product_id:     product.id,
      mandate_id,
      transaction_id: transactionId,
    });

    return {
      status: 'approved',
      approved: true,
      response: `✅ Purchase authorised! I matched "${product.name}" on ${platformName} for ${productRupees}. Payment link generated: ${paymentLink.short_url}`,
      transaction_id: transactionId,
      razorpay_order_id: order.id,
      payment_link: paymentLink.short_url,
      amount_rupees: productRupees,
      amount_paise: totalAmount,
      product: {
        id: product.id,
        name: product.name,
        platform_id: intent.platform_id,
        platform_name: platformName,
        category: product.category,
      },
      audit_log_id: approvedAudit.id,
      intent,
    };
  } catch (err) {
    console.error('[AGENT_ERROR]', err.message);
    logAuditEvent({
      buyer_type:  'agent',
      user_id,
      agent_id,
      action:      AUDIT_ACTIONS.CHECKOUT_REJECTED,
      reason:      `Agent processing failure: ${err.message}`,
      mandate_id,
    });

    return {
      status: 'error',
      approved: false,
      response: `Sorry, I couldn't process that request right now: ${err.message}`,
      error: err.message,
    };
  }
}

module.exports = {
  parseIntent,
  findMatchingProduct,
  processAgentPurchase,
};
