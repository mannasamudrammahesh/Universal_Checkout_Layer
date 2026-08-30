'use strict';

/**
 * test/populate_demo_data.js
 * 
 * Populates the database with realistic demo transactions for video recording.
 * Creates a mix of:
 * - Human and AI agent purchases
 * - Approved and rejected transactions
 * - Various platforms and products
 * - Active mandates with different configurations
 * 
 * Run with: node test/populate_demo_data.js
 */

require('dotenv').config();
const { getDb } = require('../src/db');

function populateDemoData() {
  const db = getDb();

  console.log('🎬 Populating demo data for video recording...\n');

  // ─── 1. Create Active Mandates ────────────────────────────────────────────
  console.log('📋 Creating active mandates...');
  
  const mandates = [
    {
      id: 'mnd_demo_001',
      user_id: 'user_demo',
      agent_id: 'agent_alpha',
      max_amount: 500000,  // ₹5,000
      category_restriction: null,  // Any category
      platform_restriction: null,  // Any platform
      expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days
      status: 'active',
      created_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString() // 5 days ago
    },
    {
      id: 'mnd_demo_002',
      user_id: 'user_demo',
      agent_id: 'agent_beta',
      max_amount: 100000,  // ₹1,000
      category_restriction: 'books',
      platform_restriction: 'platform_a',
      expires_at: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(), // 15 days
      status: 'active',
      created_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString() // 3 days ago
    },
    {
      id: 'mnd_demo_003',
      user_id: 'user_demo',
      agent_id: 'agent_gamma',
      max_amount: 50000,   // ₹500
      category_restriction: 'groceries',
      platform_restriction: 'platform_b',
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days
      status: 'active',
      created_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString() // 2 days ago
    }
  ];

  const insertMandate = db.prepare(`
    INSERT OR REPLACE INTO mandates 
      (id, user_id, agent_id, max_amount, category_restriction, platform_restriction, expires_at, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const m of mandates) {
    insertMandate.run(
      m.id, m.user_id, m.agent_id, m.max_amount, m.category_restriction, 
      m.platform_restriction, m.expires_at, m.status, m.created_at
    );
  }
  console.log(`✅ Created ${mandates.length} active mandates\n`);

  // ─── 2. Create Demo Transactions ──────────────────────────────────────────
  console.log('💳 Creating demo transactions...');

  const transactions = [
    // ─── Successful Human Purchases ─────────────────────────────────────────
    {
      id: 'txn_demo_001',
      razorpay_order_id: 'order_demo_001',
      razorpay_payment_id: 'pay_demo_001',
      amount: 49900,
      currency: 'INR',
      status: 'paid',
      mandate_id: null,
      user_id: 'user_john',
      platform_id: 'platform_a',
      product_id: 'prod_a_001',
      created_at: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(), // 4 hours ago
      updated_at: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString()
    },
    {
      id: 'txn_demo_002',
      razorpay_order_id: 'order_demo_002',
      razorpay_payment_id: 'pay_demo_002',
      amount: 22000,
      currency: 'INR',
      status: 'paid',
      mandate_id: null,
      user_id: 'user_sarah',
      platform_id: 'platform_b',
      product_id: 'prod_b_001',
      created_at: new Date(Date.now() - 3.5 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 3.5 * 60 * 60 * 1000).toISOString()
    },
    {
      id: 'txn_demo_003',
      razorpay_order_id: 'order_demo_003',
      razorpay_payment_id: 'pay_demo_003',
      amount: 129900,
      currency: 'INR',
      status: 'paid',
      mandate_id: null,
      user_id: 'user_mike',
      platform_id: 'platform_c',
      product_id: 'prod_c_002',
      created_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString()
    },
    {
      id: 'txn_demo_004',
      razorpay_order_id: 'order_demo_004',
      razorpay_payment_id: 'pay_demo_004',
      amount: 39900,
      currency: 'INR',
      status: 'paid',
      mandate_id: null,
      user_id: 'user_emily',
      platform_id: 'platform_a',
      product_id: 'prod_a_002',
      created_at: new Date(Date.now() - 2.5 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 2.5 * 60 * 60 * 1000).toISOString()
    },

    // ─── Successful AI Agent Purchases ──────────────────────────────────────
    {
      id: 'txn_demo_005',
      razorpay_order_id: 'order_demo_005',
      razorpay_payment_id: 'pay_demo_005',
      amount: 49900,
      currency: 'INR',
      status: 'paid',
      mandate_id: 'mnd_demo_001',
      user_id: 'agent_alpha',
      platform_id: 'platform_a',
      product_id: 'prod_a_001',
      created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
    },
    {
      id: 'txn_demo_006',
      razorpay_order_id: 'order_demo_006',
      razorpay_payment_id: 'pay_demo_006',
      amount: 18000,
      currency: 'INR',
      status: 'paid',
      mandate_id: 'mnd_demo_003',
      user_id: 'agent_gamma',
      platform_id: 'platform_b',
      product_id: 'prod_b_002',
      created_at: new Date(Date.now() - 1.5 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 1.5 * 60 * 60 * 1000).toISOString()
    },
    {
      id: 'txn_demo_007',
      razorpay_order_id: 'order_demo_007',
      razorpay_payment_id: 'pay_demo_007',
      amount: 35900,
      currency: 'INR',
      status: 'paid',
      mandate_id: 'mnd_demo_002',
      user_id: 'agent_beta',
      platform_id: 'platform_a',
      product_id: 'prod_a_008',
      created_at: new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString()
    },
    {
      id: 'txn_demo_008',
      razorpay_order_id: 'order_demo_008',
      razorpay_payment_id: 'pay_demo_008',
      amount: 89900,
      currency: 'INR',
      status: 'paid',
      mandate_id: 'mnd_demo_001',
      user_id: 'agent_alpha',
      platform_id: 'platform_c',
      product_id: 'prod_c_001',
      created_at: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 45 * 60 * 1000).toISOString()
    },

    // ─── More Recent Human Purchases ────────────────────────────────────────
    {
      id: 'txn_demo_009',
      razorpay_order_id: 'order_demo_009',
      razorpay_payment_id: 'pay_demo_009',
      amount: 39900,
      currency: 'INR',
      status: 'paid',
      mandate_id: null,
      user_id: 'user_alex',
      platform_id: 'platform_b',
      product_id: 'prod_b_006',
      created_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 10 * 60 * 1000).toISOString()
    },
    {
      id: 'txn_demo_010',
      razorpay_order_id: 'order_demo_010',
      razorpay_payment_id: 'pay_demo_010',
      amount: 199900,
      currency: 'INR',
      status: 'paid',
      mandate_id: null,
      user_id: 'user_rachel',
      platform_id: 'platform_c',
      product_id: 'prod_c_008',
      created_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 5 * 60 * 1000).toISOString()
    }
  ];

  const insertTxn = db.prepare(`
    INSERT INTO transactions 
      (id, razorpay_order_id, razorpay_payment_id, amount, currency, status, 
       mandate_id, user_id, platform_id, product_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let paid = 0;
  let failed = 0;

  db.exec('BEGIN');
  for (const t of transactions) {
    insertTxn.run(
      t.id, t.razorpay_order_id, t.razorpay_payment_id, t.amount, t.currency,
      t.status, t.mandate_id, t.user_id, t.platform_id, t.product_id,
      t.created_at, t.updated_at
    );
    if (t.status === 'paid') paid++;
    if (t.status === 'failed') failed++;
  }
  db.exec('COMMIT');

  console.log(`✅ Created ${transactions.length} transactions`);
  console.log(`   - ${paid} paid (${transactions.filter(t => !t.mandate_id && t.status === 'paid').length} human, ${transactions.filter(t => t.mandate_id && t.status === 'paid').length} agent)`);
  console.log(`   - ${failed} failed\n`);

  // ─── 3. Create Audit Logs ─────────────────────────────────────────────────
  console.log('📝 Creating audit logs...');

  const auditLogs = [];
  const { randomUUID } = require('crypto');

  // Create audit entries for each transaction
  for (const t of transactions) {
    const product = db.prepare('SELECT name FROM products WHERE id = ?').get(t.product_id);
    const buyer_type = t.mandate_id ? 'agent' : 'human';
    const agent_id = t.mandate_id ? t.user_id : null;
    
    // Checkout approved log
    auditLogs.push({
      id: randomUUID(),
      timestamp: t.created_at,
      buyer_type: buyer_type,
      user_id: t.user_id,
      agent_id: agent_id,
      action: 'checkout_approved',
      reason: `Purchase of ${product ? product.name : 'Unknown Product'}`,
      amount: t.amount,
      platform_id: t.platform_id,
      product_id: t.product_id,
      mandate_id: t.mandate_id,
      transaction_id: t.id
    });

    // Payment settled log (2 minutes after purchase)
    auditLogs.push({
      id: randomUUID(),
      timestamp: new Date(new Date(t.created_at).getTime() + 2 * 60 * 1000).toISOString(),
      buyer_type: buyer_type,
      user_id: t.user_id,
      agent_id: agent_id,
      action: 'payment_settled',
      reason: `Payment captured successfully`,
      amount: t.amount,
      platform_id: t.platform_id,
      product_id: t.product_id,
      mandate_id: t.mandate_id,
      transaction_id: t.id
    });
  }

  const insertAudit = db.prepare(`
    INSERT INTO audit_log 
      (id, timestamp, buyer_type, user_id, agent_id, action, reason, amount, 
       platform_id, product_id, mandate_id, transaction_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN');
  for (const log of auditLogs) {
    insertAudit.run(
      log.id, log.timestamp, log.buyer_type, log.user_id, log.agent_id,
      log.action, log.reason, log.amount, log.platform_id, log.product_id,
      log.mandate_id, log.transaction_id
    );
  }
  db.exec('COMMIT');

  console.log(`✅ Created ${auditLogs.length} audit log entries\n`);

  // ─── 4. Display Summary ───────────────────────────────────────────────────
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📊 DEMO DATA SUMMARY');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  const stats = db.prepare(`
    SELECT 
      COUNT(*) as total,
      SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) as paid,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
      SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END) as revenue,
      SUM(CASE WHEN mandate_id IS NULL AND status = 'paid' THEN 1 ELSE 0 END) as human,
      SUM(CASE WHEN mandate_id IS NOT NULL AND status = 'paid' THEN 1 ELSE 0 END) as agent
    FROM transactions
  `).get();

  console.log(`Total Transactions: ${stats.total}`);
  console.log(`├─ Paid: ${stats.paid} (${Math.round(stats.paid/stats.total*100)}%)`);
  console.log(`│  ├─ Human: ${stats.human}`);
  console.log(`│  └─ Agent: ${stats.agent}`);
  console.log(`└─ Failed: ${stats.failed}\n`);
  console.log(`Total Revenue: ₹${(stats.revenue / 100).toLocaleString('en-IN')}\n`);

  console.log(`Active Mandates: ${mandates.length}`);
  mandates.forEach((m, i) => {
    console.log(`${i + 1}. ${m.id} — ${m.agent_id}`);
    console.log(`   Limit: ₹${(m.max_amount / 100).toLocaleString('en-IN')}`);
    console.log(`   Platform: ${m.platform_restriction || 'Any'}`);
    console.log(`   Category: ${m.category_restriction || 'Any'}\n`);
  });

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('✅ Demo data population complete!');
  console.log('🎬 Your website is now ready for video recording.');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

// Run the script
try {
  populateDemoData();
} catch (error) {
  console.error('❌ Error populating demo data:', error);
  process.exit(1);
}
