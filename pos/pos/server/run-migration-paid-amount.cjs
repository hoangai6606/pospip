const { Pool } = require('pg');
const { readFileSync } = require('fs');
const { join } = require('path');

require('dotenv').config();

// Use DATABASE_URL from .env
const connectionString = process.env.DATABASE_URL;

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false },
});

async function runMigration() {
  const client = await pool.connect();
  try {
    console.log('Starting migration...');

    // Step 1: Check if paid_amount column exists
    const checkColumn = await client.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'orders' AND column_name = 'paid_amount'
    `);

    if (checkColumn.rows.length === 0) {
      console.log('Adding paid_amount column...');
      await client.query(`ALTER TABLE orders ADD COLUMN paid_amount integer DEFAULT 0 NOT NULL`);
      console.log('✓ paid_amount column added');
    } else {
      console.log('✓ paid_amount column already exists');
    }

    // Step 2: Update existing orders: set paid_amount = total
    console.log('Updating existing orders...');
    const updateResult = await client.query(`
      UPDATE orders SET paid_amount = total WHERE paid_amount = 0
    `);
    console.log(`✓ Updated ${updateResult.rowCount} orders`);

    // Step 3: Check current payment_method values
    console.log('Checking payment_method values...');
    const pmCheck = await client.query(`
      SELECT DISTINCT payment_method FROM orders
    `);
    console.log('Current payment_method values:', pmCheck.rows.map(r => r.payment_method));

    // Step 4: Update 'mobile' to 'transfer' if exists
    const updateMobile = await client.query(`
      UPDATE orders SET payment_method = 'transfer' WHERE payment_method = 'mobile'
    `);
    if (updateMobile.rowCount > 0) {
      console.log(`✓ Updated ${updateMobile.rowCount} orders from 'mobile' to 'transfer'`);
    }

    // Step 5: Verify the migration
    console.log('\n--- Verification ---');
    const result = await client.query(`
      SELECT
        payment_method,
        COUNT(*) as count,
        SUM(paid_amount) as total_paid,
        SUM(total) as total_billed
      FROM orders
      GROUP BY payment_method
    `);
    console.log('Payment method summary:', result.rows);

    // Check if paid_amount column is working correctly
    const sampleOrders = await client.query(`
      SELECT id, total, paid_amount, payment_method FROM orders LIMIT 5
    `);
    console.log('\nSample orders:', sampleOrders.rows);

    console.log('\n✓ Migration completed successfully!');

  } catch (err) {
    console.error('Migration failed:', err.message);
    console.error(err);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
