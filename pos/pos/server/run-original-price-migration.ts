import { db } from "./db/db";
import { sql } from "drizzle-orm";

async function runMigration() {
  console.log("Running original_price migration...");

  try {
    // Add original_price column to order_items table
    await db.execute(sql`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS original_price integer`);
    console.log("✓ Added original_price column");

    // For existing records, set original_price = price
    await db.execute(sql`UPDATE order_items SET original_price = price WHERE original_price IS NULL`);
    console.log("✓ Updated existing records");

    console.log("Migration completed successfully!");
    process.exit(0);
  } catch (error: any) {
    console.error("Migration failed:", error.message);
    process.exit(1);
  }
}

runMigration();
