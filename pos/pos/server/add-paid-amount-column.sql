-- Migration: Add paid_amount column and update payment_method enum
-- Date: 2025-12-31

-- Step 1: Add new enum values to payment_method
-- Note: PostgreSQL doesn't support renaming enum values directly, so we'll add new ones
ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'transfer';
ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'debt';

-- Step 2: Add paid_amount column to orders table
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_amount INTEGER NOT NULL DEFAULT 0;

-- Step 3: For existing orders, set paid_amount = total (they were fully paid)
UPDATE orders
SET paid_amount = total
WHERE paid_amount = 0 OR paid_amount IS NULL;

-- Step 4: (Optional) Update existing 'mobile' payment methods to 'transfer'
UPDATE orders
SET payment_method = 'transfer'
WHERE payment_method = 'mobile';

-- Verify the migration
SELECT
    payment_method,
    COUNT(*) as count,
    SUM(paid_amount) as total_paid,
    SUM(total) as total_billed
FROM orders
GROUP BY payment_method;
