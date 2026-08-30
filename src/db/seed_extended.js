'use strict';

/**
 * src/db/seed_extended.js
 *
 * Extended seed with 54 products across 9 diverse platforms:
 * - Platform A: BookNest (books)
 * - Platform B: FreshCart (groceries)
 * - Platform C: GadgetHub (electronics)
 * - Platform D: MediCare Plus (healthcare)
 * - Platform E: FitZone Pro (fitness)
 * - Platform F: HomeStyle Furniture (furniture)
 * - Platform G: PetCare Haven (pets)
 * - Platform H: GreenThumb Nursery (plants)
 * - Platform I: ToyLand Express (toys)
 *
 * Run with: node src/db/seed_extended.js
 */

require('dotenv').config();
const { getDb } = require('./index');
const fs = require('fs');
const path = require('path');

function loadAllCatalogs() {
  const catalogDir = path.join(__dirname, '../../catalog');
  const products = [];
  
  // Get all JSON files from catalog directory
  const files = fs.readdirSync(catalogDir).filter(f => f.endsWith('.json') && f !== 'schema.json');
  
  for (const file of files) {
    const filePath = path.join(catalogDir, file);
    const catalog = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    
    if (catalog.products && Array.isArray(catalog.products)) {
      for (const product of catalog.products) {
        products.push({
          id: product.id,
          platform_id: product.platform_id,
          name: product.name,
          description: product.description,
          category: product.category,
          price: product.price,
          currency: product.currency || 'INR',
          in_stock: product.in_stock ? 1 : 0,
          tags: JSON.stringify(product.tags || [])
        });
      }
    }
  }
  
  return products;
}

function seed() {
  const db = getDb();
  
  console.log('🌱 Loading products from catalog files...\n');
  const PRODUCTS = loadAllCatalogs();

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

  console.log(`✅ Seed complete. Total products seeded: ${PRODUCTS.length}\n`);

  // Show breakdown by platform
  const platforms = db.prepare(`
    SELECT platform_id, category, COUNT(*) as count 
    FROM products 
    GROUP BY platform_id, category
    ORDER BY platform_id
  `).all();

  console.log('📦 Products by platform:\n');
  
  const platformNames = {
    platform_a: 'BookNest',
    platform_b: 'FreshCart',
    platform_c: 'GadgetHub',
    platform_d: 'MediCare Plus',
    platform_e: 'FitZone Pro',
    platform_f: 'HomeStyle Furniture',
    platform_g: 'PetCare Haven',
    platform_h: 'GreenThumb Nursery',
    platform_i: 'ToyLand Express'
  };
  
  for (const row of platforms) {
    const displayName = platformNames[row.platform_id] || row.platform_id;
    console.log(`   ${displayName.padEnd(25)} [${row.category.padEnd(12)}] → ${row.count} products`);
  }
  
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`✨ ${PRODUCTS.length} products across ${Object.keys(platformNames).length} diverse platforms ready!`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

seed();
