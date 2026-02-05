-- Add new campaign types to the campaign_type enum
-- This adds support for: back_to_school, mid_year_sale, year_end_sale, flash_sale

-- Note: PostgreSQL enums cannot remove values, only add new ones
-- The order of adding matters - we need to add them in a specific sequence
-- to avoid issues with existing data

-- Add new campaign type values
ALTER TYPE campaign_type ADD VALUE IF NOT EXISTS 'back_to_school';
ALTER TYPE campaign_type ADD VALUE IF NOT EXISTS 'mid_year_sale';
ALTER TYPE campaign_type ADD VALUE IF NOT EXISTS 'year_end_sale';
ALTER TYPE campaign_type ADD VALUE IF NOT EXISTS 'flash_sale';

-- Verify the enum values (for manual verification)
-- SELECT unnest(enum_range(NULL::campaign_type));
