-- Migration: Add notifications table
-- Description: Add notifications system for campaigns, actions, and alerts

-- Create notification_type enum
CREATE TYPE notification_type AS ENUM (
  'campaign_milestone',
  'action_urgent',
  'campaign_ending',
  'budget_warning',
  'stock_alert',
  'expiry_alert',
  'daily_summary'
);

-- Create notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  type notification_type NOT NULL,
  title VARCHAR NOT NULL,
  message TEXT NOT NULL,
  link TEXT,
  metadata JSONB,
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Create notification_counter table
CREATE TABLE IF NOT EXISTS notification_counter (
  id INTEGER PRIMARY KEY DEFAULT 1,
  counter INTEGER NOT NULL DEFAULT 0
);

-- Insert initial counter value if not exists
INSERT INTO notification_counter (id, counter)
VALUES (1, 0)
ON CONFLICT (id) DO NOTHING;

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_notifications_user_tenant ON notifications(user_id, tenant_id);
CREATE INDEX IF NOT EXISTS idx_notifications_tenant ON notifications(tenant_id);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(tenant_id, read) WHERE read = FALSE;
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC);

-- Add comment for documentation
COMMENT ON TABLE notifications IS 'User notifications for campaigns, actions, and system alerts';
COMMENT ON COLUMN notifications.user_id IS 'NULL means broadcast to all users in tenant';
COMMENT ON COLUMN notifications.type IS 'Type of notification: campaign_milestone, action_urgent, campaign_ending, budget_warning, stock_alert, expiry_alert, daily_summary';
