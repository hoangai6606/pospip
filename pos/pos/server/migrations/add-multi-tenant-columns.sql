-- Multi-Tenant Migration Script for PosPip
-- This script adds multi-tenant support to an existing PosPip database
-- Run this after updating the schema.ts file

-- ============================================================================
-- STEP 1: Create new enums
-- ============================================================================

CREATE TYPE tenant_type AS ENUM ('single_store', 'multi_store');
CREATE TYPE tenant_status AS ENUM ('active', 'suspended', 'expired');

-- Add SuperAdmin to user_role enum
-- Note: PostgreSQL doesn't support adding to enum directly, need to recreate
ALTER TYPE user_role RENAME TO user_role_old;
CREATE TYPE user_role AS ENUM ('AdminPip', 'StaffPip', 'StaffPipCustom', 'SuperAdmin');

-- Migrate existing data
ALTER TABLE users ALTER COLUMN role TYPE user_role USING role::text::user_role;

-- Drop old enum
DROP TYPE user_role_old;

-- ============================================================================
-- STEP 2: Create new tables
-- ============================================================================

-- Tenants table
CREATE TABLE IF NOT EXISTS tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR NOT NULL,
    type tenant_type NOT NULL DEFAULT 'single_store',
    status tenant_status NOT NULL DEFAULT 'active',
    max_stores INTEGER NOT NULL DEFAULT 1,
    max_users INTEGER NOT NULL DEFAULT 5,
    expires_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Stores table
CREATE TABLE IF NOT EXISTS stores (
    id TEXT PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR NOT NULL,
    address TEXT,
    phone VARCHAR,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Tenant settings table
CREATE TABLE IF NOT EXISTS tenant_settings (
    tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
    logo_url VARCHAR,
    primary_color VARCHAR,
    currency VARCHAR NOT NULL DEFAULT 'VND',
    date_format VARCHAR NOT NULL DEFAULT 'DD/MM/YYYY'
);

-- ============================================================================
-- STEP 3: Add multi-tenant columns to existing tables
-- ============================================================================

-- Users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS assigned_stores JSONB;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_super_admin BOOLEAN NOT NULL DEFAULT FALSE;

-- Products table
ALTER TABLE products ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE products ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;

-- Product lots table
ALTER TABLE product_lots ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE product_lots ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;

-- Inventory movements table
ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;

-- Orders table
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;

-- Stock checks table
ALTER TABLE stock_checks ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE stock_checks ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;

-- Customers table
ALTER TABLE customers ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;

-- Debt payments table
ALTER TABLE debt_payments ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE debt_payments ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;

-- Import receipts table
ALTER TABLE import_receipts ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE import_receipts ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;

-- Product scores table
ALTER TABLE product_scores ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;

-- Product score history table
ALTER TABLE product_score_history ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;

-- Campaigns table
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;

-- Action recommendations table
ALTER TABLE action_recommendations ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE action_recommendations ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;

-- Strategy history table
ALTER TABLE strategy_history ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;

-- Activity logs table
ALTER TABLE activity_logs ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL;
ALTER TABLE activity_logs ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;

-- ============================================================================
-- STEP 4: Add indexes for performance
-- ============================================================================

-- Tenant and store indexes
CREATE INDEX IF NOT EXISTS idx_users_tenant_id ON users(tenant_id);
CREATE INDEX IF NOT EXISTS idx_users_store_id ON users(store_id);
CREATE INDEX IF NOT EXISTS idx_products_tenant_id ON products(tenant_id);
CREATE INDEX IF NOT EXISTS idx_products_store_id ON products(store_id);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_id ON orders(tenant_id);
CREATE INDEX IF NOT EXISTS idx_orders_store_id ON orders(store_id);
CREATE INDEX IF NOT EXISTS idx_customers_tenant_id ON customers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_customers_store_id ON customers(store_id);
CREATE INDEX IF NOT EXISTS idx_stores_tenant_id ON stores(tenant_id);

-- ============================================================================
-- STEP 5: Create default tenant and store for existing data
-- ============================================================================

-- This will be done by the data migration script
-- See migrate-to-tenant.ts

-- ============================================================================
-- STEP 6: Add constraints (after data migration)
-- ============================================================================

-- Run these AFTER migrating data to ensure existing data has valid tenant_id

-- ALTER TABLE products ALTER COLUMN tenant_id SET NOT NULL;
-- ALTER TABLE product_lots ALTER COLUMN tenant_id SET NOT NULL;
-- ALTER TABLE inventory_movements ALTER COLUMN tenant_id SET NOT NULL;
-- ALTER TABLE orders ALTER COLUMN tenant_id SET NOT NULL;
-- ALTER TABLE stock_checks ALTER COLUMN tenant_id SET NOT NULL;
-- ALTER TABLE customers ALTER COLUMN tenant_id SET NOT NULL;
-- ALTER TABLE debt_payments ALTER COLUMN tenant_id SET NOT NULL;
-- ALTER TABLE import_receipts ALTER COLUMN tenant_id SET NOT NULL;
-- ALTER TABLE product_scores ALTER COLUMN tenant_id SET NOT NULL;
-- ALTER TABLE product_score_history ALTER COLUMN tenant_id SET NOT NULL;
-- ALTER TABLE campaigns ALTER COLUMN tenant_id SET NOT NULL;
-- ALTER TABLE action_recommendations ALTER COLUMN tenant_id SET NOT NULL;
-- ALTER TABLE strategy_history ALTER COLUMN tenant_id SET NOT NULL;

COMMIT;
