-- Migration for Import Receipt feature
-- Run this with: psql -U postgres -d posdb -f server/migrations/add_import_receipts.sql

-- Create import_receipt_status enum
CREATE TYPE import_receipt_status AS ENUM ('draft', 'confirmed', 'cancelled');

-- Create import_receipts table
CREATE TABLE import_receipts (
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

-- Create import_receipt_items table
CREATE TABLE import_receipt_items (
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

-- Create import_receipt_counter table
CREATE TABLE import_receipt_counter (
  id INTEGER PRIMARY KEY DEFAULT 1,
  counter INTEGER NOT NULL DEFAULT 0
);

-- Insert initial counter value
INSERT INTO import_receipt_counter (id, counter)
VALUES (1, 0)
ON CONFLICT (id) DO NOTHING;

-- Add activity actions
ALTER TYPE activity_action ADD VALUE IF NOT EXISTS 'import_receipt_create';
ALTER TYPE activity_action ADD VALUE IF NOT EXISTS 'import_receipt_confirm';
ALTER TYPE activity_action ADD VALUE IF NOT EXISTS 'import_receipt_cancel';

-- Create indexes for better performance
CREATE INDEX idx_import_receipt_items_receipt_id ON import_receipt_items(receipt_id);
CREATE INDEX idx_import_receipt_items_product_id ON import_receipt_items(product_id);
CREATE INDEX idx_import_receipts_status ON import_receipts(status);
CREATE INDEX idx_import_receipts_created_at ON import_receipts(created_at);
