-- Add original_price column to order_items table
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS original_price integer;

-- For existing records, set original_price = price (no discount was applied)
UPDATE order_items SET original_price = price WHERE original_price IS NULL;
