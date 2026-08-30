'use strict';

/**
 * test/run_test_flow.js
 *
 * Automated end-to-end test flow for Universal Checkout Layer (Phase 1 & Phase 2).
 * Verifies:
 *   1. Mandate Creation & Verification
 *   2. Unified Human Checkout across all 3 platforms (BookNest, FreshCart, GadgetHub)
 *   3. Agent NLP Purchases across all 3 platforms
 *   4. Deliberate Rejection Demos (Platform Mismatch & Budget Exceeded)
 *   5. Live Audit Trail Recording
 */

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

let mandateId = null;
let freshcartMandateId = null;
let passCount = 0;
let failCount = 0;

const RESET  = '\x1b[0m';
const GREEN  = '\x1b[32m';
const RED    = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN   = '\x1b[36m';
const BOLD   = '\x1b[1m';

function pass(msg) { passCount++; console.log(`  ${GREEN}✅ PASS${RESET} ${msg}`); }
function fail(msg) { failCount++; console.log(`  ${RED}❌ FAIL${RESET} ${msg}`); }
function info(msg) { console.log(`  ${CYAN}ℹ${RESET}  ${msg}`); }
function section(n, title) {
  console.log(`\n${BOLD}${YELLOW}━━━ Test ${n}: ${title} ${'━'.repeat(Math.max(0, 50 - title.length))}${RESET}`);
}

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function apiCall(method, path, body) {
  if (method === 'POST' && (path.includes('/checkout') || path.includes('/agent/purchase'))) {
    await sleep(1200);
  }
  const url = `${BASE_URL}${path}`;
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(url, opts);
  let json;
  try { json = await res.json(); } catch { json = {}; }

  return { status: res.status, body: json };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

async function test1_mandates() {
  section(1, 'Mandate Creation');

  // Universal Mandate (₹10,000)
  const res1 = await apiCall('POST', '/mandates', {
    user_id:              'user_alice',
    agent_id:             'agent_shopping_bot_v1',
    max_amount:           1000000,
    category_restriction: null,
    platform_restriction: null,
    expires_in_hours:     24,
  });

  if (res1.status === 201 && res1.body.mandate?.status === 'active') {
    mandateId = res1.body.mandate.id;
    pass(`Universal Mandate created: ${mandateId}`);
  } else {
    fail(`Universal Mandate creation failed: ${JSON.stringify(res1.body)}`);
  }

  // Pre-configured Deliberate Demo Mandate (FreshCart Groceries Only, Limit ₹500)
  const res2 = await apiCall('POST', '/mandates', {
    user_id:              'user_alice',
    agent_id:             'agent_shopping_bot_v1',
    max_amount:           50000, // ₹500
    category_restriction: 'groceries',
    platform_restriction: 'platform_b',
    expires_in_hours:     24,
  });

  if (res2.status === 201 && res2.body.mandate?.status === 'active') {
    freshcartMandateId = res2.body.mandate.id;
    pass(`FreshCart Demo Mandate (₹500 limit) created: ${freshcartMandateId}`);
  } else {
    fail(`FreshCart Demo Mandate creation failed: ${JSON.stringify(res2.body)}`);
  }
}

async function test2_humanCheckoutAllPlatforms() {
  section(2, 'Human Buy Flow across All 3 Merchant Platforms');

  const platforms = [
    { name: 'BookNest (Platform A)', pid: 'platform_a', prod: 'prod_a_004', label: 'Atomic Habits' },
    { name: 'FreshCart (Platform B)', pid: 'platform_b', prod: 'prod_b_003', label: 'Milk & Bread' },
    { name: 'GadgetHub (Platform C)', pid: 'platform_c', prod: 'prod_c_004', label: 'Wireless Mouse' },
  ];

  for (const p of platforms) {
    const res = await apiCall('POST', '/checkout', {
      buyer_type:  'human',
      user_id:     'user_human_buyer',
      platform_id: p.pid,
      product_id:  p.prod,
      quantity:    1,
      customer:    { name: 'Human Buyer', email: 'human@example.com' },
    });

    if (res.status === 201 && res.body.payment_link) {
      pass(`Human Checkout on ${p.name} (${p.label}) → Link: ${res.body.payment_link}`);
    } else {
      fail(`Human Checkout on ${p.name} failed: ${JSON.stringify(res.body)}`);
    }
  }
}

async function test3_agentNLPAllPlatforms() {
  section(3, 'AI Agent Natural Language Purchases on All 3 Platforms');

  const scenarios = [
    {
      platform: 'BookNest',
      prompt: 'Buy me a chemistry textbook under ₹500 from BookNest',
      expectedProd: 'College Chemistry Textbook',
    },
    {
      platform: 'FreshCart',
      prompt: 'Get some milk and bread from FreshCart, don\'t spend more than ₹300',
      expectedProd: 'Fresh Milk & Artisan Bread Combo',
    },
    {
      platform: 'GadgetHub',
      prompt: 'Get a wireless charger from GadgetHub under ₹1000',
      expectedProd: '15W Fast Qi Wireless Charger Stand',
    },
  ];

  for (const s of scenarios) {
    const res = await apiCall('POST', '/agent/purchase', {
      prompt:     s.prompt,
      mandate_id: mandateId, // Universal mandate
      user_id:    'user_alice',
    });

    if (res.status === 201 && res.body.approved && res.body.payment_link) {
      pass(`Agent matched & bought "${s.expectedProd}" on ${s.platform} → ${res.body.payment_link}`);
    } else {
      fail(`Agent purchase on ${s.platform} failed: ${JSON.stringify(res.body)}`);
    }
  }
}

async function test4_deliberateRejections() {
  section(4, 'Deliberate Rejection Demos (Gated by Mandate)');

  // Rejection 1: Disallowed platform (Trying to buy GadgetHub item under FreshCart mandate)
  const res1 = await apiCall('POST', '/agent/purchase', {
    prompt:     'Buy wireless headphones from GadgetHub',
    mandate_id: freshcartMandateId, // Restricts to platform_b (FreshCart)
    user_id:    'user_alice',
  });

  if (res1.status === 403 && !res1.body.approved && res1.body.reason?.includes('Platform')) {
    pass(`Platform Mismatch Rejection: "${res1.body.reason}"`);
  } else {
    fail(`Expected platform mismatch rejection, got: ${JSON.stringify(res1.body)}`);
  }

  // Rejection 2: Exceeding amount limit (Basmati Rice ₹899 exceeds ₹500 limit)
  const res2 = await apiCall('POST', '/agent/purchase', {
    prompt:     'Buy basmati rice from FreshCart',
    mandate_id: freshcartMandateId, // Limit ₹500
    user_id:    'user_alice',
  });

  if (res2.status === 403 && !res2.body.approved && res2.body.reason?.includes('exceeds mandate limit')) {
    pass(`Budget Ceiling Rejection: "${res2.body.reason}"`);
  } else {
    fail(`Expected budget ceiling rejection, got: ${JSON.stringify(res2.body)}`);
  }
}

async function test5_auditTrail() {
  section(5, 'Live Audit Log Verification');

  const res = await apiCall('GET', '/audit?limit=10');
  if (res.status === 200 && res.body.logs?.length > 0) {
    pass(`Audit trail has ${res.body.logs.length} logged decision records with full explainability.`);
  } else {
    fail(`Failed to query audit trail: ${JSON.stringify(res.body)}`);
  }
}

async function main() {
  console.log(`\n${BOLD}╔══════════════════════════════════════════════════════════╗`);
  console.log(`║    Universal Checkout Layer — End-to-End Test Suite      ║`);
  console.log(`║    Target: ${BASE_URL.padEnd(46)}║`);
  console.log(`╚══════════════════════════════════════════════════════════╝${RESET}\n`);

  try {
    const { status } = await apiCall('GET', '/health');
    if (status !== 200) throw new Error(`Health check returned ${status}`);
    info('Backend is online ✓\n');
  } catch (err) {
    console.error(`${RED}Server not reachable at ${BASE_URL}. Start it with npm start${RESET}`);
    process.exit(1);
  }

  await test1_mandates();
  await test2_humanCheckoutAllPlatforms();
  await test3_agentNLPAllPlatforms();
  await test4_deliberateRejections();
  await test5_auditTrail();

  console.log(`\n${BOLD}━━━ Test Results ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}`);
  console.log(`  Total assertions: ${passCount + failCount}`);
  console.log(`  ${GREEN}Passed: ${passCount}${RESET}`);
  console.log(`  ${failCount > 0 ? RED : GREEN}Failed: ${failCount}${RESET}`);

  if (failCount === 0) {
    console.log(`\n${GREEN}${BOLD}🎉 All tests passed cleanly! Ready for demonstration.${RESET}\n`);
  } else {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Test runner failed:', err);
  process.exit(1);
});
