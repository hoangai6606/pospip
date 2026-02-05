// Script để thêm cột unit vào bảng order_items
// Chạy bằng: node server/fix-unit-column.js

const { Client } = require('pg');
require('dotenv').config();

async function fixUnitColumn() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('Đã kết nối database');

    // Kiểm tra xem cột unit đã tồn tại chưa
    const checkResult = await client.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_name = 'order_items' AND column_name = 'unit'
    `);

    if (checkResult.rows.length > 0) {
      console.log('✓ Cột unit đã tồn tại trong bảng order_items');
    } else {
      // Thêm cột unit
      await client.query(`
        ALTER TABLE order_items
        ADD COLUMN unit text NOT NULL DEFAULT 'cái'
      `);
      console.log('✓ Đã thêm cột unit vào bảng order_items');
    }

    // Cập nhật các bản ghi cũ (nếu có)
    const updateResult = await client.query(`
      UPDATE order_items
      SET unit = 'cái'
      WHERE unit IS NULL OR unit = ''
    `);
    console.log(`✓ Đã cập nhật ${updateResult.rowCount} bản ghi`);

    console.log('\nHoàn thành! Vui lòng restart server.');
  } catch (error) {
    console.error('Lỗi:', error.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

fixUnitColumn();
