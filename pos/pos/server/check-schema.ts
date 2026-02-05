import { sqlClient } from "./db/db";

async function checkSchema() {
  try {
    console.log("=== Checking order_items table schema ===");

    const result = await sqlClient`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_name = 'order_items'
      ORDER BY ordinal_position;
    `;

    console.log("Columns:");
    for (const col of result) {
      console.log(`  - ${col.column_name}: ${col.data_type} (nullable: ${col.is_nullable})`);
    }

    console.log("\n=== Checking orders table schema ===");

    const ordersResult = await sqlClient`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_name = 'orders'
      ORDER BY ordinal_position;
    `;

    console.log("Columns:");
    for (const col of ordersResult) {
      console.log(`  - ${col.column_name}: ${col.data_type} (nullable: ${col.is_nullable})`);
    }

    await sqlClient.end();
  } catch (error) {
    console.error("Error:", error);
    await sqlClient.end();
    process.exit(1);
  }
}

checkSchema();
