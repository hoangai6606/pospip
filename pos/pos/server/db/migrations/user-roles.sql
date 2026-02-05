-- Migration: Add user role, member code, expires_at and user counter table

-- Create user_role enum type
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('AdminPip', 'MemberPip');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Add new columns to users table
ALTER TABLE users 
  ADD COLUMN IF NOT EXISTS role user_role NOT NULL DEFAULT 'MemberPip',
  ADD COLUMN IF NOT EXISTS member_code VARCHAR UNIQUE,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW();

-- Create user counter table for sequential member codes
CREATE TABLE IF NOT EXISTS user_counter (
  id INTEGER PRIMARY KEY DEFAULT 1,
  counter INTEGER NOT NULL DEFAULT 0
);

-- Initialize counter if empty
INSERT INTO user_counter (id, counter) 
VALUES (1, 0) 
ON CONFLICT (id) DO NOTHING;

-- Update existing users with member codes based on their order
DO $$
DECLARE
  user_record RECORD;
  current_counter INTEGER := 0;
BEGIN
  -- Get current max counter if any users already have member codes
  SELECT COALESCE(MAX(counter), 0) INTO current_counter FROM user_counter WHERE id = 1;
  
  -- Assign member codes to users that don't have one
  FOR user_record IN 
    SELECT id FROM users WHERE member_code IS NULL ORDER BY id
  LOOP
    current_counter := current_counter + 1;
    UPDATE users SET member_code = 'Pip' || LPAD(current_counter::text, 3, '0') WHERE id = user_record.id;
  END LOOP;
  
  -- Update the counter
  UPDATE user_counter SET counter = current_counter WHERE id = 1;
  
  -- Set first user (if exists) as AdminPip
  UPDATE users SET role = 'AdminPip' WHERE id = (SELECT id FROM users ORDER BY id LIMIT 1);
END $$;
