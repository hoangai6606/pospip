-- ============================================
-- Performance Optimization: Add Database Indexes
-- ============================================
-- This migration adds critical indexes for query performance
-- Expected improvement: 3-5x faster queries on large datasets

-- 1. Orders table indexes (most queried table)
-- Index for tenant filtering (multi-tenant queries)
CREATE INDEX IF NOT EXISTS orders_tenant_id_idx ON orders(tenant_id);
-- Index for store filtering
CREATE INDEX IF NOT EXISTS orders_store_id_idx ON orders(store_id);
-- Index for date range queries (dashboard reports)
CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders(created_at DESC);
-- Index for status filtering (completed, pending, cancelled)
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status);
-- Composite index for common query pattern (tenant + created_at)
CREATE INDEX IF NOT EXISTS orders_tenant_created_idx ON orders(tenant_id, created_at DESC);

-- 2. Order items table indexes
-- Index for joining orders with items (fixes N+1 query issue)
CREATE INDEX IF NOT EXISTS order_items_order_id_idx ON order_items(order_id);
-- Index for product lookups in order items
CREATE INDEX IF NOT EXISTS order_items_product_id_idx ON order_items(product_id);

-- 3. Products table indexes
-- Index for tenant filtering
CREATE INDEX IF NOT EXISTS products_tenant_id_idx ON products(tenant_id);
-- Index for store filtering (when products are store-specific)
CREATE INDEX IF NOT EXISTS products_store_id_idx ON products(store_id);
-- Index for SKU search (very common in POS)
CREATE INDEX IF NOT EXISTS products_sku_idx ON products(sku);
-- Index for category filtering
CREATE INDEX IF NOT EXISTS products_category_idx ON products(category);
-- Index for barcode search (POS scanner)
CREATE INDEX IF NOT EXISTS products_barcode_idx ON products(barcode);
-- Index for status filtering (active/inactive)
CREATE INDEX IF NOT EXISTS products_status_idx ON products(status);

-- 4. Inventory movements indexes
-- Index for product stock calculation (most expensive query)
CREATE INDEX IF NOT EXISTS inventory_movements_product_id_idx ON inventory_movements(product_id);
-- Index for lot tracking
CREATE INDEX IF NOT EXISTS inventory_movements_lot_id_idx ON inventory_movements(lot_id);
-- Index for movement type filtering (IN/OUT/ADJUST)
CREATE INDEX IF NOT EXISTS inventory_movements_type_idx ON inventory_movements(type);
-- Composite index for tenant + product queries
CREATE INDEX IF NOT EXISTS inventory_movements_tenant_product_idx ON inventory_movements(tenant_id, product_id);

-- 5. Product lots indexes
-- Index for finding lots by product
CREATE INDEX IF NOT EXISTS product_lots_product_id_idx ON product_lots(product_id);
-- Index for expiry date queries (expiring soon reports)
CREATE INDEX IF NOT EXISTS product_lots_expiry_date_idx ON product_lots(expiry_date);
-- Composite index for tenant + expiry queries
CREATE INDEX IF NOT EXISTS product_lots_tenant_expiry_idx ON product_lots(tenant_id, expiry_date);

-- 6. Users table indexes
-- Index for tenant filtering
CREATE INDEX IF NOT EXISTS users_tenant_id_idx ON users(tenant_id);
-- Index for username lookups (login)
CREATE INDEX IF NOT EXISTS users_username_idx ON users(username);

-- 7. Customers table indexes
-- Index for tenant filtering
CREATE INDEX IF NOT EXISTS customers_tenant_id_idx ON customers(tenant_id);
-- Index for phone lookups
CREATE INDEX IF NOT EXISTS customers_phone_idx ON customers(phone);

-- 8. Activity logs indexes
-- Index for user activity queries
CREATE INDEX IF NOT EXISTS activity_logs_user_id_idx ON activity_logs(user_id);
-- Index for tenant filtering
CREATE INDEX IF NOT EXISTS activity_logs_tenant_id_idx ON activity_logs(tenant_id);
-- Index for date range queries
CREATE INDEX IF NOT EXISTS activity_logs_created_at_idx ON activity_logs(created_at DESC);
-- Composite index for tenant + date queries
CREATE INDEX IF NOT EXISTS activity_logs_tenant_created_idx ON activity_logs(tenant_id, created_at DESC);

-- 9. Campaigns table indexes
CREATE INDEX IF NOT EXISTS campaigns_tenant_id_idx ON campaigns(tenant_id);
CREATE INDEX IF NOT EXISTS campaigns_status_idx ON campaigns(status);
CREATE INDEX IF NOT EXISTS campaigns_type_idx ON campaigns(type);

-- 10. Action recommendations indexes
CREATE INDEX IF NOT EXISTS action_recommendations_tenant_id_idx ON action_recommendations(tenant_id);
CREATE INDEX IF NOT EXISTS action_recommendations_status_idx ON action_recommendations(status);
CREATE INDEX IF NOT EXISTS action_recommendations_priority_idx ON action_recommendations(priority);

-- ============================================
-- Index Statistics for Verification
-- ============================================
-- After running this migration, verify indexes with:
-- SELECT tablename, indexname FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename, indexname;
