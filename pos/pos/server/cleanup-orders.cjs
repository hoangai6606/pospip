/**
 * Script to delete orders that have no items
 * Run this with: node server/cleanup-orders.cjs
 */

const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/pos_db'
});

async function cleanupOrders() {
  const client = await pool.connect();

  try {
    console.log('=== CLEANING UP ORDERS WITHOUT ITEMS ===\n');

    // Find orders without items
    const emptyOrdersResult = await client.query(`
      SELECT o.id, o.customer_name, o.created_at
      FROM orders o
      LEFT JOIN order_items oi ON o.id = oi.order_id
      WHERE oi.id IS NULL
      ORDER BY o.created_at DESC
    `);

    console.log(`Found ${emptyOrdersResult.rowCount} orders without items`);

    if (emptyOrdersResult.rowCount > 0) {
      for (const order of emptyOrdersResult.rows) {
        console.log(`- ${order.id}: ${order.customer_name} (${order.created_at})`);
      }

      // Delete these orders
      const orderIds = emptyOrdersResult.rows.map(o => o.id);
      await client.query('DELETE FROM orders WHERE id = ANY($1)', [orderIds]);
      console.log(`\nDeleted ${orderIds.length} orders without items`);
    } else {
      console.log('No cleanup needed.');
    }

    // Show current stats
    const stats = await client.query(`
      SELECT
        (SELECT COUNT(*) FROM orders) as total_orders,
        (SELECT COUNT(*) FROM order_items) as total_items
    `);

    console.log('\n=== CURRENT STATS ===');
    console.log(`Total orders: ${stats.rows[0].total_orders}`);
    console.log(`Total order items: ${stats.rows[0].total_items}`);

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    client.release();
    await pool.end();
  }
}

cleanupOrders().then(() => {
  console.log('\nDone!');
  process.exit(0);
}).catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
