/**
 * Script to check and fix order items data
 * Run this with: node server/check-fix-orders.cjs
 */

const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/pos_db'
});

async function checkAndFixOrders() {
  const client = await pool.connect();

  try {
    console.log('=== CHECKING ORDERS AND ORDER ITEMS ===\n');

    // 1. Check all orders
    const ordersResult = await client.query('SELECT id, customer_name, created_at FROM orders ORDER BY created_at DESC LIMIT 10');
    console.log('Total orders:', ordersResult.rowCount);

    if (ordersResult.rows.length === 0) {
      console.log('No orders found in database.');
      return;
    }

    // 2. For each order, check items
    for (const order of ordersResult.rows) {
      console.log(`\n--- Order: ${order.id} ---`);
      console.log(`Customer: ${order.customer_name}`);
      console.log(`Created: ${order.created_at}`);

      const itemsResult = await client.query(
        'SELECT id, product_id, product_name, product_sku, price, quantity, unit FROM order_items WHERE order_id = $1',
        [order.id]
      );

      console.log(`Items count: ${itemsResult.rowCount}`);

      if (itemsResult.rowCount === 0) {
        console.log('  WARNING: No items found for this order!');

        // Try to find if items exist with null/empty values
        const nullCheckResult = await client.query(
          'SELECT * FROM order_items WHERE order_id = $1',
          [order.id]
        );
        console.log('  Raw items data:', nullCheckResult.rows);
      } else {
        for (const item of itemsResult.rows) {
          console.log(`  - ${item.product_name || 'NO NAME'} (${item.product_sku || 'NO SKU'})`);
          console.log(`    Price: ${item.price}, Qty: ${item.quantity}, Unit: ${item.unit || 'NO UNIT'}`);

          // Check for missing data
          const missingFields = [];
          if (!item.product_name) missingFields.push('product_name');
          if (!item.product_sku) missingFields.push('product_sku');
          if (!item.price) missingFields.push('price');
          if (!item.quantity) missingFields.push('quantity');
          if (!item.unit) missingFields.push('unit');

          if (missingFields.length > 0) {
            console.log(`    WARNING: Missing fields: ${missingFields.join(', ')}`);
          }
        }
      }
    }

    // 3. Check for items with missing product info
    console.log('\n=== CHECKING FOR ITEMS WITH NULL VALUES ===');
    const nullItemsResult = await client.query(`
      SELECT oi.id, oi.order_id, oi.product_name, oi.product_sku, oi.quantity, oi.unit
      FROM order_items oi
      WHERE oi.product_name IS NULL
         OR oi.product_sku = ''
         OR oi.quantity IS NULL
         OR oi.unit IS NULL
         OR oi.unit = ''
      LIMIT 10
    `);

    console.log(`Items with null/empty values: ${nullItemsResult.rowCount}`);
    if (nullItemsResult.rowCount > 0) {
      console.log('Problematic items:', nullItemsResult.rows);
    }

    // 4. Check if products exist for order items
    console.log('\n=== CHECKING PRODUCT REFERENCES ===');
    const orphanItemsResult = await client.query(`
      SELECT oi.id, oi.order_id, oi.product_id
      FROM order_items oi
      LEFT JOIN products p ON oi.product_id = p.id
      WHERE p.id IS NULL
      LIMIT 10
    `);

    console.log(`Order items with non-existent products: ${orphanItemsResult.rowCount}`);
    if (orphanItemsResult.rowCount > 0) {
      console.log('Orphan items:', orphanItemsResult.rows);
    }

    // 5. Summary
    console.log('\n=== SUMMARY ===');
    const totalOrders = (await client.query('SELECT COUNT(*) FROM orders')).rows[0].count;
    const totalItems = (await client.query('SELECT COUNT(*) FROM order_items')).rows[0].count;
    const itemsWithNullName = (await client.query("SELECT COUNT(*) FROM order_items WHERE product_name IS NULL OR product_name = ''")).rows[0].count;
    const itemsWithNullSku = (await client.query("SELECT COUNT(*) FROM order_items WHERE product_sku IS NULL OR product_sku = ''")).rows[0].count;
    const itemsWithNullQty = (await client.query('SELECT COUNT(*) FROM order_items WHERE quantity IS NULL')).rows[0].count;
    const itemsWithNullUnit = (await client.query("SELECT COUNT(*) FROM order_items WHERE unit IS NULL OR unit = ''")).rows[0].count;

    console.log(`Total orders: ${totalOrders}`);
    console.log(`Total order items: ${totalItems}`);
    console.log(`Items with null/empty name: ${itemsWithNullName}`);
    console.log(`Items with null/empty SKU: ${itemsWithNullSku}`);
    console.log(`Items with null quantity: ${itemsWithNullQty}`);
    console.log(`Items with null/empty unit: ${itemsWithNullUnit}`);

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    client.release();
    await pool.end();
  }
}

checkAndFixOrders().then(() => {
  console.log('\nDone!');
  process.exit(0);
}).catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
