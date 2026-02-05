import { config } from "dotenv";
// Load .env from parent directory
config({ path: '../.env' });

import { db } from "./db/db";
import { products } from "./db/schema";

(async () => {
  try {
    // Check current status distribution
    const allProducts = await db.select({
      id: products.id,
      sku: products.sku,
      name: products.name,
      status: products.status
    }).from(products);

    const inactiveCount = allProducts.filter(p => p.status === 'inactive').length;
    const activeCount = allProducts.filter(p => p.status === 'active').length;
    const nullCount = allProducts.filter(p => !p.status || p.status === null).length;

    console.log('=== THỐNG KÊ TRƯỚC KHI UPDATE ===');
    console.log('Tổng số sản phẩm:', allProducts.length);
    console.log('Active:', activeCount);
    console.log('Inactive:', inactiveCount);
    console.log('Null:', nullCount);

    const toUpdate = allProducts.filter(p => p.status === 'inactive' || !p.status || p.status === null);
    console.log(`\nSẽ cập nhật ${toUpdate.length} sản phẩm sang Active...`);

    // Update all products to active
    await db.update(products)
      .set({ status: 'active' });

    console.log('\n✓ Đã cập nhật TẤT CẢ sản phẩm sang trạng thái ACTIVE');

    // Verify after update
    const afterProducts = await db.select({ status: products.status }).from(products);
    const afterActive = afterProducts.filter(p => p.status === 'active').length;
    console.log(`\n=== SAU KHI UPDATE ===`);
    console.log(`Active: ${afterActive}/${afterProducts.length}`);

    process.exit(0);
  } catch (e: any) {
    console.error('Error:', e.message);
    process.exit(1);
  }
})();
