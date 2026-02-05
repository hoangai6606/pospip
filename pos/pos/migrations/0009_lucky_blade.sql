-- Migration: Add product_lots table for batch/lot management
-- This allows products to have multiple lots with different expiry dates

-- Step 1: Create product_lots table
CREATE TABLE IF NOT EXISTS "product_lots" (
  "id" TEXT PRIMARY KEY,
  "product_id" TEXT NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "lot_number" TEXT NOT NULL,
  "expiry_date" TIMESTAMP,
  "quantity" INTEGER NOT NULL DEFAULT 0,
  "cost_price" INTEGER NOT NULL,
  "supplier" TEXT,
  "received_date" TIMESTAMP NOT NULL DEFAULT NOW(),
  "notes" TEXT,
  "created_at" TIMESTAMP NOT NULL DEFAULT NOW()
);--> statement-breakpoint

-- Step 2: Create unique index on (product_id, lot_number, expiry_date)
-- This ensures no duplicate lots with same number and expiry
CREATE UNIQUE INDEX IF NOT EXISTS "product_lots_unique_lot" ON "product_lots" ("product_id", "lot_number", "expiry_date");--> statement-breakpoint

-- Step 3: Add lot_id column to inventory_movements
ALTER TABLE "inventory_movements" ADD COLUMN IF NOT EXISTS "lot_id" TEXT REFERENCES "product_lots"("id") ON DELETE SET NULL;--> statement-breakpoint

-- Step 4: Add lot columns to order_items
ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "lot_id" TEXT REFERENCES "product_lots"("id") ON DELETE SET NULL;--> statement-breakpoint

ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "lot_number" TEXT;--> statement-breakpoint

ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "lot_expiry_date" TIMESTAMP;--> statement-breakpoint

-- Step 5: Migrate existing products with lot_number to product_lots
-- Only migrate products that have lot_number or expiry_date
INSERT INTO "product_lots" ("id", "product_id", "lot_number", "expiry_date", "quantity", "cost_price", "supplier", "received_date")
SELECT
  'LOT-' || "id",
  "id",
  COALESCE("lot_number", 'DEFAULT'),
  "expiry_date",
  "current_stock",
  "cost_price",
  "supplier",
  NOW()
FROM "products"
WHERE ("lot_number" IS NOT NULL OR "expiry_date" IS NOT NULL)
ON CONFLICT DO NOTHING;--> statement-breakpoint

-- Step 6: Create index for faster queries on expiry date
CREATE INDEX IF NOT EXISTS "product_lots_expiry_idx" ON "product_lots" ("expiry_date");--> statement-breakpoint

-- Step 7: Create index for faster product lot lookups
CREATE INDEX IF NOT EXISTS "product_lots_product_id_idx" ON "product_lots" ("product_id");
