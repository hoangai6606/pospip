import { db } from "./db/db.js";
import { sql } from "drizzle-orm";

async function runMigration() {
  console.log("Running Product Lots migration...");

  try {
    // Step 1: Create product_lots table
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS product_lots (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        lot_number TEXT NOT NULL,
        expiry_date TIMESTAMP,
        quantity INTEGER NOT NULL DEFAULT 0,
        cost_price INTEGER NOT NULL,
        supplier TEXT,
        received_date TIMESTAMP NOT NULL DEFAULT NOW(),
        notes TEXT,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `);
    console.log("✓ Created table product_lots");

    // Step 2: Create unique index
    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS product_lots_unique_lot
      ON product_lots (product_id, lot_number, expiry_date);
    `);
    console.log("✓ Created unique index on (product_id, lot_number, expiry_date)");

    // Step 3: Add lot_id to inventory_movements
    try {
      await db.execute(sql`
        ALTER TABLE inventory_movements
        ADD COLUMN IF NOT EXISTS lot_id TEXT
        REFERENCES product_lots(id) ON DELETE SET NULL;
      `);
      console.log("✓ Added lot_id to inventory_movements");
    } catch (e: any) {
      if (e.message.includes("already exists")) {
        console.log("✓ Column lot_id already exists in inventory_movements");
      } else {
        throw e;
      }
    }

    // Step 4: Add lot columns to order_items
    try {
      await db.execute(sql`
        ALTER TABLE order_items
        ADD COLUMN IF NOT EXISTS lot_id TEXT
        REFERENCES product_lots(id) ON DELETE SET NULL;
      `);
      console.log("✓ Added lot_id to order_items");
    } catch (e: any) {
      if (e.message.includes("already exists")) {
        console.log("✓ Column lot_id already exists in order_items");
      } else {
        throw e;
      }
    }

    try {
      await db.execute(sql`
        ALTER TABLE order_items
        ADD COLUMN IF NOT EXISTS lot_number TEXT;
      `);
      console.log("✓ Added lot_number to order_items");
    } catch (e: any) {
      if (e.message.includes("already exists")) {
        console.log("✓ Column lot_number already exists in order_items");
      } else {
        throw e;
      }
    }

    try {
      await db.execute(sql`
        ALTER TABLE order_items
        ADD COLUMN IF NOT EXISTS lot_expiry_date TIMESTAMP;
      `);
      console.log("✓ Added lot_expiry_date to order_items");
    } catch (e: any) {
      if (e.message.includes("already exists")) {
        console.log("✓ Column lot_expiry_date already exists in order_items");
      } else {
        throw e;
      }
    }

    // Step 5: Migrate existing products with lot_number to product_lots
    const result = await db.execute(sql`
      INSERT INTO product_lots (id, product_id, lot_number, expiry_date, quantity, cost_price, supplier, received_date)
      SELECT
        'LOT-' || id,
        id,
        COALESCE(lot_number, 'DEFAULT'),
        expiry_date,
        current_stock,
        cost_price,
        supplier,
        NOW()
      FROM products
      WHERE (lot_number IS NOT NULL OR expiry_date IS NOT NULL)
      ON CONFLICT DO NOTHING
      RETURNING *;
    `);
    console.log(`✓ Migrated ${result.rowCount ?? 0} existing products to product_lots`);

    // Step 6: Create indexes for performance
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS product_lots_expiry_idx
      ON product_lots (expiry_date);
    `);
    console.log("✓ Created index on expiry_date");

    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS product_lots_product_id_idx
      ON product_lots (product_id);
    `);
    console.log("✓ Created index on product_id");

    // Verify
    const lotCount = await db.execute(sql`
      SELECT COUNT(*) as count FROM product_lots;
    `);
    const count = lotCount.rows[0] ? (lotCount.rows[0] as any).count : 0;
    console.log(`\n✅ Migration completed! Total product lots: ${count}`);

  } catch (error) {
    console.error("❌ Migration failed:", error);
    process.exit(1);
  }
}

runMigration().then(() => process.exit(0));
