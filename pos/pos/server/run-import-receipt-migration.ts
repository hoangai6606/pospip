import { db } from "./db/db.js";
import { sql } from "drizzle-orm";

async function runMigration() {
  console.log("Running Import Receipt migration...");

  try {
    // Create enum (Postgres doesn't support IF NOT EXISTS for TYPE, so we catch the error)
    try {
      await db.execute(sql`
        CREATE TYPE import_receipt_status AS ENUM ('draft', 'confirmed', 'cancelled');
      `);
      console.log("✓ Created enum import_receipt_status");
    } catch (e: any) {
      if (e.message.includes("already exists")) {
        console.log("✓ Enum import_receipt_status already exists");
      } else {
        throw e;
      }
    }

    // Create import_receipts table
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS import_receipts (
        id TEXT PRIMARY KEY,
        supplier TEXT,
        status import_receipt_status NOT NULL DEFAULT 'draft',
        receipt_date TIMESTAMP NOT NULL DEFAULT NOW(),
        notes TEXT,
        created_by_id TEXT,
        created_by_name VARCHAR(255),
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        confirmed_at TIMESTAMP,
        total_cost INTEGER NOT NULL DEFAULT 0
      );
    `);
    console.log("✓ Created table import_receipts");

    // Create import_receipt_items table
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS import_receipt_items (
        id TEXT PRIMARY KEY,
        receipt_id TEXT NOT NULL REFERENCES import_receipts(id) ON DELETE CASCADE,
        product_id TEXT REFERENCES products(id) ON DELETE RESTRICT,
        product_data JSONB,
        quantity INTEGER NOT NULL,
        cost_price INTEGER NOT NULL,
        lot_number TEXT,
        expiry_date TIMESTAMP,
        subtotal INTEGER NOT NULL,
        is_new_product BOOLEAN NOT NULL DEFAULT FALSE
      );
    `);
    console.log("✓ Created table import_receipt_items");

    // Create import_receipt_counter table
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS import_receipt_counter (
        id INTEGER PRIMARY KEY DEFAULT 1,
        counter INTEGER NOT NULL DEFAULT 0
      );
    `);
    console.log("✓ Created table import_receipt_counter");

    // Insert initial counter value
    await db.execute(sql`
      INSERT INTO import_receipt_counter (id, counter)
      VALUES (1, 0)
      ON CONFLICT (id) DO NOTHING;
    `);
    console.log("✓ Inserted initial counter value");

    // Add activity actions (this might fail if already exists, which is fine)
    try {
      await db.execute(sql`ALTER TYPE activity_action ADD VALUE IF NOT EXISTS 'import_receipt_create';`);
      await db.execute(sql`ALTER TYPE activity_action ADD VALUE IF NOT EXISTS 'import_receipt_confirm';`);
      await db.execute(sql`ALTER TYPE activity_action ADD VALUE IF NOT EXISTS 'import_receipt_cancel';`);
      console.log("✓ Added activity actions");
    } catch (e) {
      console.log("  (Activity actions might already exist)");
    }

    // Create indexes
    await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_import_receipt_items_receipt_id ON import_receipt_items(receipt_id);`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_import_receipt_items_product_id ON import_receipt_items(product_id);`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_import_receipts_status ON import_receipts(status);`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_import_receipts_created_at ON import_receipts(created_at);`);
    console.log("✓ Created indexes");

    console.log("\n✅ Migration completed successfully!");
  } catch (error) {
    console.error("❌ Migration failed:", error);
    process.exit(1);
  }
}

runMigration().then(() => process.exit(0));
