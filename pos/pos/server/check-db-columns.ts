/**
 * Check actual database column names for products table
 */

import { db, sqlClient } from "./db/db";

async function checkDBColumns() {
  console.log("=".repeat(60));
  console.log("Checking Database Column Names");
  console.log("=".repeat(60));

  // Check products table columns
  console.log("\n📦 Products table columns:");
  const columns = await sqlClient`
    SELECT column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_name = 'products'
    ORDER BY ordinal_position
  `;

  columns.forEach((col: any) => {
    console.log(`  - ${col.column_name}: ${col.data_type} (nullable: ${col.is_nullable})`);
  });

  // Check sample data
  console.log("\n📊 Sample products data:");
  const sampleProducts = await sqlClient`
    SELECT id, sku, name, tenant_id, store_id
    FROM products
    LIMIT 5
  `;

  sampleProducts.forEach((p: any) => {
    console.log(`  - ${p.name}: tenant_id = ${p.tenant_id}, store_id = ${p.store_id}`);
  });

  console.log("\n" + "=".repeat(60));
}

checkDBColumns()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n💥 Error:", error);
    process.exit(1);
  });
