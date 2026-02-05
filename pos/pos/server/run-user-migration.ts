// Run user roles migration
import { db } from "./db/db";
import { sql } from "drizzle-orm";

async function runMigration() {
  console.log("[MIGRATION] Starting user roles migration...");

  try {
    // Create user_role enum type
    console.log("[MIGRATION] Creating user_role enum...");
    await db.execute(sql`
      DO $$ BEGIN
        CREATE TYPE user_role AS ENUM ('AdminPip', 'MemberPip');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // Add new columns to users table
    console.log("[MIGRATION] Adding new columns to users table...");
    await db.execute(sql`
      ALTER TABLE users 
        ADD COLUMN IF NOT EXISTS role user_role NOT NULL DEFAULT 'MemberPip',
        ADD COLUMN IF NOT EXISTS member_code VARCHAR UNIQUE,
        ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP,
        ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW();
    `);

    // Create user counter table
    console.log("[MIGRATION] Creating user_counter table...");
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS user_counter (
        id INTEGER PRIMARY KEY DEFAULT 1,
        counter INTEGER NOT NULL DEFAULT 0
      );
    `);

    // Initialize counter if empty
    console.log("[MIGRATION] Initializing counter...");
    await db.execute(sql`
      INSERT INTO user_counter (id, counter) 
      VALUES (1, 0) 
      ON CONFLICT (id) DO NOTHING;
    `);

    // Update existing users with member codes
    console.log("[MIGRATION] Assigning member codes to existing users...");
    await db.execute(sql`
      DO $$
      DECLARE
        user_record RECORD;
        current_counter INTEGER := 0;
      BEGIN
        SELECT COALESCE(MAX(counter), 0) INTO current_counter FROM user_counter WHERE id = 1;
        
        FOR user_record IN 
          SELECT id FROM users WHERE member_code IS NULL ORDER BY id
        LOOP
          current_counter := current_counter + 1;
          UPDATE users SET member_code = 'Pip' || LPAD(current_counter::text, 3, '0') WHERE id = user_record.id;
        END LOOP;
        
        UPDATE user_counter SET counter = current_counter WHERE id = 1;
        
        -- Set first user as AdminPip
        UPDATE users SET role = 'AdminPip' WHERE id = (SELECT id FROM users ORDER BY id LIMIT 1);
      END $$;
    `);

    console.log("[MIGRATION] Migration completed successfully!");
  } catch (error) {
    console.error("[MIGRATION] Error:", error);
    throw error;
  }
}

runMigration()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
