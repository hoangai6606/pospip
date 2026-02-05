-- Migration: Quản lý công nợ khách hàng
-- Thêm các bảng và cột để quản lý công nợ tổng theo khách hàng

-- 1. Thêm unique constraint cho phone trong customers
-- Trước tiên, xóa các duplicate phone nếu có (giữ lại bản ghi mới nhất)
DELETE FROM customers c1
WHERE EXISTS (
  SELECT 1 FROM customers c2
  WHERE c2.phone = c1.phone
    AND c2.id > c1.id
);

-- Thêm unique constraint
ALTER TABLE customers ADD UNIQUE (phone);

-- 2. Thêm columns vào customers
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS total_debt INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_paid INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();

-- 3. Tạo bảng debt_payments
CREATE TABLE IF NOT EXISTS debt_payments (
  id TEXT PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  note TEXT,
  created_by_id TEXT,
  created_by_name VARCHAR(255),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 4. Thêm customer_id vào orders
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL;

-- 5. Migration data: Tạo customer từ orders chưa có
-- Chỉ tạo customer cho các customer_name chưa có trong bảng customers
INSERT INTO customers (name, phone, total_debt, total_paid, created_at, updated_at)
SELECT DISTINCT
  COALESCE(NULLIF(customer_name, ''), 'Khách lẻ') as name,
  NULL as phone,
  0 as total_debt,
  0 as total_paid,
  NOW() as created_at,
  NOW() as updated_at
FROM orders
WHERE customer_name IS NOT NULL
  AND customer_name != ''
  AND NOT EXISTS (
    SELECT 1 FROM customers c
    WHERE LOWER(c.name) = LOWER(COALESCE(NULLIF(orders.customer_name, ''), 'Khách lẻ'))
  );

-- 6. Update orders.customer_id dựa trên customerName
UPDATE orders
SET customer_id = (
  SELECT id FROM customers
  WHERE LOWER(customers.name) = LOWER(COALESCE(NULLIF(orders.customer_name, ''), 'Khách lẻ'))
  LIMIT 1
)
WHERE customer_id IS NULL AND customer_name IS NOT NULL;

-- 7. Tính lại total_debt cho customers từ orders có payment_method = 'debt'
UPDATE customers c
SET total_debt = (
  SELECT COALESCE(SUM(o.total), 0)
  FROM orders o
  WHERE o.customer_id = c.id
    AND o.payment_method = 'debt'
    AND o.status != 'cancelled'
),
updated_at = NOW();

-- 8. Tính lại total_paid cho customers từ orders.paid_amount
UPDATE customers c
SET total_paid = (
  SELECT COALESCE(SUM(o.paid_amount), 0)
  FROM orders o
  WHERE o.customer_id = c.id
    AND o.payment_method = 'debt'
    AND o.status != 'cancelled'
),
updated_at = NOW();
