-- Create order counter table to track sequential order IDs
CREATE TABLE IF NOT EXISTS order_counter (
  id INTEGER PRIMARY KEY DEFAULT 1,
  counter INTEGER NOT NULL DEFAULT 0,
  CHECK (id = 1)
);

-- Initialize with first counter value
INSERT INTO order_counter (id, counter) VALUES (1, 0) 
ON CONFLICT(id) DO NOTHING;
