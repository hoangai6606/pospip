-- Create sessions table for connect-pg-simple
-- connect-pg-simple will auto-create this, but here's the explicit SQL for reference
CREATE TABLE IF NOT EXISTS session (
  sid VARCHAR(255) PRIMARY KEY,
  sess JSONB NOT NULL,
  expire TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_session_sid ON session(sid);

-- For cleanup of expired sessions
CREATE INDEX IF NOT EXISTS idx_session_expire ON session(expire);
