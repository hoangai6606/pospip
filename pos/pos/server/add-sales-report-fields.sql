-- Add discount and source columns to orders table
-- Run this SQL directly on your database

-- Add order_source enum type
CREATE TYPE IF NOT EXISTS order_source AS ENUM ('POS', 'Shopee', 'Website', 'Other');

-- Add discount column (default 0)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount INTEGER NOT NULL DEFAULT 0;

-- Add source column (default 'POS')
ALTER TABLE orders ADD COLUMN IF NOT EXISTS source order_source NOT NULL DEFAULT 'POS';
