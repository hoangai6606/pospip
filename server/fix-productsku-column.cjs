// Script để thêm cột product_sku vào bảng order_items
// Chạy bằng: node server/fix-productsku-column.cjs

const { Client } = require('pg');
require('dotenv').config();

async function fixProductSkuColumn() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('Đã kết nối database');

    // Kiểm tra xem cột product_sku đã tồn tại chưa
    const checkResult = await client.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_name = 'order_items' AND column_name = 'product_sku'
    `);

    if (checkResult.rows.length > 0) {
      console.log('✓ Cột product_sku đã tồn tại trong bảng order_items');
    } else {
      // Thêm cột product_sku
      await client.query(`
        ALTER TABLE order_items
        ADD COLUMN product_sku text
      `);
      console.log('✓ Đã thêm cột product_sku vào bảng order_items');
    }

    console.log('\nHoàn thành! Vui lòng restart server.');
  } catch (error) {
    console.error('Lỗi:', error.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

fixProductSkuColumn();
