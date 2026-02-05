-- Add multi-store columns to campaigns table
-- Run this to add missing columns for multi-store support

-- Add scope column if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'campaigns' AND column_name = 'scope'
    ) THEN
        ALTER TABLE campaigns ADD COLUMN scope VARCHAR(20) NOT NULL DEFAULT 'all_stores';
        RAISE NOTICE 'Added column: scope';
    ELSE
        RAISE NOTICE 'Column scope already exists';
    END IF;
END $$;

-- Add selected_store_ids column if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'campaigns' AND column_name = 'selected_store_ids'
    ) THEN
        ALTER TABLE campaigns ADD COLUMN selected_store_ids JSONB;
        RAISE NOTICE 'Added column: selected_store_ids';
    ELSE
        RAISE NOTICE 'Column selected_store_ids already exists';
    END IF;
END $$;

-- Add updated_at column if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'campaigns' AND column_name = 'updated_at'
    ) THEN
        ALTER TABLE campaigns ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT NOW();
        RAISE NOTICE 'Added column: updated_at';
    ELSE
        RAISE NOTICE 'Column updated_at already exists';
    END IF;
END $$;

-- Add completed_at column if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'campaigns' AND column_name = 'completed_at'
    ) THEN
        ALTER TABLE campaigns ADD COLUMN completed_at TIMESTAMP;
        RAISE NOTICE 'Added column: completed_at';
    ELSE
        RAISE NOTICE 'Column completed_at already exists';
    END IF;
END $$;

-- Add store_id column if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'campaigns' AND column_name = 'store_id'
    ) THEN
        ALTER TABLE campaigns ADD COLUMN store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
        RAISE NOTICE 'Added column: store_id';
    ELSE
        RAISE NOTICE 'Column store_id already exists';
    END IF;
END $$;

-- Add tenant_id column if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'campaigns' AND column_name = 'tenant_id'
    ) THEN
        ALTER TABLE campaigns ADD COLUMN tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE;
        RAISE NOTICE 'Added column: tenant_id';
    ELSE
        RAISE NOTICE 'Column tenant_id already exists';
    END IF;
END $$;

-- Update existing campaigns to have default values
UPDATE campaigns SET scope = 'all_stores' WHERE scope IS NULL;
UPDATE campaigns SET selected_store_ids = '[]'::jsonb WHERE selected_store_ids IS NULL;
UPDATE campaigns SET updated_at = NOW() WHERE updated_at IS NULL;
