-- Migration: Add Stock Check tables
-- Created: 2025-12-30

-- Enum for stock check status
DO $$ BEGIN
    CREATE TYPE stock_check_status AS ENUM ('draft', 'completed');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Stock checks table
CREATE TABLE IF NOT EXISTS stock_checks (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    status stock_check_status NOT NULL DEFAULT 'draft',
    notes TEXT,
    created_by_id TEXT,
    created_by_name VARCHAR,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMP
);

-- Stock check items table
CREATE TABLE IF NOT EXISTS stock_check_items (
    id TEXT PRIMARY KEY,
    stock_check_id TEXT NOT NULL REFERENCES stock_checks(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    sku TEXT NOT NULL,
    product_name TEXT NOT NULL,
    expected_quantity INTEGER NOT NULL,
    actual_quantity INTEGER NOT NULL DEFAULT 0
);

-- Stock check counter table
CREATE TABLE IF NOT EXISTS stock_check_counter (
    id INTEGER PRIMARY KEY DEFAULT 1,
    counter INTEGER NOT NULL DEFAULT 0
);

-- Initialize counter
INSERT INTO stock_check_counter (id, counter) VALUES (1, 0) ON CONFLICT (id) DO NOTHING;

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_stock_checks_status ON stock_checks(status);
CREATE INDEX IF NOT EXISTS idx_stock_checks_created_at ON stock_checks(created_at);
CREATE INDEX IF NOT EXISTS idx_stock_check_items_stock_check_id ON stock_check_items(stock_check_id);
CREATE INDEX IF NOT EXISTS idx_stock_check_items_product_id ON stock_check_items(product_id);
