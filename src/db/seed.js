'use strict';

/**
 * src/db/seed.js
 *
 * Seeds the products table with 15 realistic products across three platforms:
 * - Platform A: BookNest (books)
 * - Platform B: FreshCart (groceries)
 * - Platform C: GadgetHub (electronics)
 *
 * Run with: npm run seed
 */

require('dotenv').config();
const { getDb } = require('./index');

const PRODUCTS = [
  // ─── Platform A: BookNest (Books) ─────────────────────────────────────────
  {
    id: 'prod_a_001',
    platform_id: 'platform_a',
    name: 'Atomic Habits',
    description: 'By James Clear — An easy & proven way to build good habits & break bad ones',
    category: 'books',
    price: 49900,    // ₹499 in paise
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['self-help', 'habits', 'productivity', 'psychology']),
  },
  {
    id: 'prod_a_002',
    platform_id: 'platform_a',
    name: 'The Psychology of Money',
    description: 'By Morgan Housel — Timeless lessons on wealth, greed, and happiness',
    category: 'books',
    price: 39900,   // ₹399
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['finance', 'psychology', 'investing', 'money', 'bestseller']),
  },
  {
    id: 'prod_a_003',
    platform_id: 'platform_a',
    name: 'Designing Data-Intensive Applications',
    description: 'By Martin Kleppmann — the definitive guide to distributed data architectures',
    category: 'books',
    price: 399900,   // ₹3,999
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['engineering', 'distributed-systems', 'databases', 'architecture']),
  },
  {
    id: 'prod_a_004',
    platform_id: 'platform_a',
    name: 'The Pragmatic Programmer',
    description: '20th Anniversary Edition — modern journey to mastery',
    category: 'books',
    price: 349900,   // ₹3,499
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['engineering', 'programming', 'best-practices', 'career']),
  },
  {
    id: 'prod_a_005',
    platform_id: 'platform_a',
    name: 'Clean Code: A Handbook of Agile Craftsmanship',
    description: 'By Robert C. Martin — Essential guide to writing clean, maintainable software',
    category: 'books',
    price: 289900,   // ₹2,899
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['software', 'clean-code', 'craftsmanship', 'refactoring']),
  },
  {
    id: 'prod_a_006',
    platform_id: 'platform_a',
    name: 'Sapiens: A Brief History of Humankind',
    description: 'By Yuval Noah Harari — From animals to gods, the epic journey of humanity',
    category: 'books',
    price: 59900,   // ₹599
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['history', 'anthropology', 'science', 'bestseller', 'non-fiction']),
  },
  {
    id: 'prod_a_007',
    platform_id: 'platform_a',
    name: 'Thinking, Fast and Slow',
    description: 'By Daniel Kahneman — Nobel Prize winner reveals the two systems that drive thinking',
    category: 'books',
    price: 69900,   // ₹699
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['psychology', 'decision-making', 'cognitive-science', 'bestseller']),
  },
  {
    id: 'prod_a_008',
    platform_id: 'platform_a',
    name: 'Rich Dad Poor Dad',
    description: 'By Robert Kiyosaki — What the rich teach their kids about money',
    category: 'books',
    price: 35900,   // ₹359
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['finance', 'investing', 'wealth', 'business', 'classic']),
  },

  // ─── Platform B: FreshCart (Groceries) ────────────────────────────────────
  {
    id: 'prod_b_001',
    platform_id: 'platform_b',
    name: 'Fresh Milk & Artisan Bread Combo',
    description: 'Farm fresh whole milk (1L) paired with whole-wheat artisan loaf',
    category: 'groceries',
    price: 22000,    // ₹220
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['milk', 'bread', 'dairy', 'breakfast', 'fresh']),
  },
  {
    id: 'prod_b_002',
    platform_id: 'platform_b',
    name: 'Free-Range Organic Eggs (Pack of 12)',
    description: 'Pasture-raised grade A brown organic farm eggs',
    category: 'groceries',
    price: 18000,    // ₹180
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['eggs', 'organic', 'protein', 'breakfast', 'dairy']),
  },
  {
    id: 'prod_b_003',
    platform_id: 'platform_b',
    name: 'Cold-Pressed Coconut Oil (1L)',
    description: '100% pure virgin coconut oil, zero preservatives, wood cold-pressed',
    category: 'groceries',
    price: 45000,    // ₹450
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['oil', 'coconut', 'organic', 'cooking']),
  },
  {
    id: 'prod_b_004',
    platform_id: 'platform_b',
    name: 'Mixed Premium Nuts & Berries (500g)',
    description: 'Handpicked almonds, cashews, cranberries, walnuts and pistachios',
    category: 'groceries',
    price: 79900,    // ₹799
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['nuts', 'dry-fruits', 'healthy', 'snacks', 'berries']),
  },
  {
    id: 'prod_b_005',
    platform_id: 'platform_b',
    name: 'Organic Basmati Rice (5kg)',
    description: 'Royal long-grain aged basmati rice, naturally aromatic & organic',
    category: 'groceries',
    price: 89900,    // ₹899
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['rice', 'organic', 'staples', 'grains']),
  },
  {
    id: 'prod_b_006',
    platform_id: 'platform_b',
    name: 'Fresh Seasonal Fruits Basket (2kg)',
    description: 'Handpicked apples, oranges, bananas, and seasonal berries',
    category: 'groceries',
    price: 39900,    // ₹399
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['fruits', 'fresh', 'organic', 'healthy', 'seasonal']),
  },
  {
    id: 'prod_b_007',
    platform_id: 'platform_b',
    name: 'Premium Honey (500g)',
    description: 'Raw unprocessed wildflower honey, pure and natural sweetness',
    category: 'groceries',
    price: 54900,    // ₹549
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['honey', 'organic', 'sweetener', 'natural', 'healthy']),
  },
  {
    id: 'prod_b_008',
    platform_id: 'platform_b',
    name: 'Whole Wheat Flour (10kg)',
    description: 'Stone-ground chakki atta, 100% whole wheat with natural fiber',
    category: 'groceries',
    price: 49900,    // ₹499
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['flour', 'wheat', 'staples', 'baking', 'healthy']),
  },

  // ─── Platform C: GadgetHub (Electronics) ──────────────────────────────────
  {
    id: 'prod_c_001',
    platform_id: 'platform_c',
    name: '15W Fast Qi Wireless Charger Stand',
    description: 'Fast dual-coil wireless charging stand with LED indicator & overheat protection',
    category: 'electronics',
    price: 89900,    // ₹899
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['charger', 'wireless', 'fast-charging', 'phone', 'accessories']),
  },
  {
    id: 'prod_c_002',
    platform_id: 'platform_c',
    name: 'Ergonomic Wireless Mouse',
    description: 'Precision optical sensor with silent clicks and dual Bluetooth + 2.4G',
    category: 'electronics',
    price: 129900,   // ₹1,299
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['mouse', 'wireless', 'ergonomic', 'office', 'peripherals']),
  },
  {
    id: 'prod_c_003',
    platform_id: 'platform_c',
    name: 'USB-C 7-in-1 Aluminium Hub',
    description: '4K HDMI, 100W Power Delivery, SD/TF card reader, 3x USB 3.0',
    category: 'electronics',
    price: 249900,   // ₹2,499
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['hub', 'usb-c', 'dongle', 'accessories', 'laptop']),
  },
  {
    id: 'prod_c_004',
    platform_id: 'platform_c',
    name: 'RGB Mechanical Gaming Keyboard',
    description: 'Hot-swappable mechanical switches with per-key RGB backlighting',
    category: 'electronics',
    price: 499900,   // ₹4,999
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['keyboard', 'mechanical', 'gaming', 'rgb', 'peripherals']),
  },
  {
    id: 'prod_c_005',
    platform_id: 'platform_c',
    name: 'ANC Wireless Over-Ear Headphones',
    description: 'Hybrid Active Noise Cancelling with 35-hour battery and spatial audio',
    category: 'electronics',
    price: 799900,   // ₹7,999
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['audio', 'wireless', 'anc', 'headphones', 'bluetooth']),
  },
  {
    id: 'prod_c_006',
    platform_id: 'platform_c',
    name: '4K Webcam with Autofocus',
    description: 'Crystal clear 4K video calling with AI-powered autofocus and noise reduction',
    category: 'electronics',
    price: 349900,   // ₹3,499
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['webcam', '4k', 'video', 'streaming', 'work-from-home']),
  },
  {
    id: 'prod_c_007',
    platform_id: 'platform_c',
    name: 'Portable SSD 1TB USB 3.2',
    description: 'Ultra-fast portable storage with 1050MB/s read speed and hardware encryption',
    category: 'electronics',
    price: 899900,   // ₹8,999
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['storage', 'ssd', 'portable', 'backup', 'usb']),
  },
  {
    id: 'prod_c_008',
    platform_id: 'platform_c',
    name: 'Smart LED Desk Lamp',
    description: 'Adjustable color temperature, touch control, USB charging port, eye-care technology',
    category: 'electronics',
    price: 199900,   // ₹1,999
    currency: 'INR',
    in_stock: 1,
    tags: JSON.stringify(['lamp', 'led', 'smart', 'desk', 'lighting']),
  },
];

function seed() {
  const db = getDb();

  const insert = db.prepare(`
    INSERT OR REPLACE INTO products
      (id, platform_id, name, description, category, price, currency, in_stock, tags)
    VALUES
      (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN');
  let inserted = 0;
  for (const p of PRODUCTS) {
    const result = insert.run(
      p.id,
      p.platform_id,
      p.name,
      p.description,
      p.category,
      p.price,
      p.currency,
      p.in_stock,
      p.tags
    );
    if (result.changes) inserted += result.changes;
  }
  db.exec('COMMIT');

  console.log(`✅ Seed complete. Total products seeded: ${PRODUCTS.length}.`);

  const platforms = db.prepare(`
    SELECT platform_id, COUNT(*) as count FROM products GROUP BY platform_id
  `).all();

  console.log('\n📦 Products by platform:');
  for (const row of platforms) {
    console.log(`   ${row.platform_id}: ${row.count} product(s)`);
  }
}

seed();
