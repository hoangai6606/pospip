const postgres = require('postgres');
require('dotenv').config({ path: '.env' });

const sql = postgres(process.env.DATABASE_URL);

async function createActivityLogsTable() {
  try {
    console.log('Creating activity_action enum...');

    // Create enum
    await sql`
      DO $$ BEGIN
          CREATE TYPE activity_action AS ENUM (
              'product_create',
              'product_update',
              'product_delete',
              'product_import',
              'product_export',
              'inventory_in',
              'inventory_out',
              'inventory_adjust'
          );
      EXCEPTION
          WHEN duplicate_object THEN null;
      END $$;
    `;
    console.log('✓ Enum activity_action created/exists');

    // Create table
    console.log('Creating activity_logs table...');
    await sql`
      CREATE TABLE IF NOT EXISTS activity_logs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL,
          username VARCHAR(255) NOT NULL,
          action activity_action NOT NULL,
          entity_type VARCHAR(255) NOT NULL DEFAULT 'product',
          entity_id UUID,
          entity_name TEXT,
          details JSONB DEFAULT '{}',
          ip_address VARCHAR(255),
          created_at TIMESTAMP NOT NULL DEFAULT NOW())
    `;
    console.log('✓ Table activity_logs created/exists');

    // Verify table exists
    const count = await sql`SELECT COUNT(*) FROM activity_logs`;
    console.log(`✓ Table verified. Current records: ${count[0].count}`);

    await sql.end();
    console.log('Done!');
  } catch (e) {
    console.error('Error:', e.message);
    await sql.end();
    process.exit(1);
  }
}

createActivityLogsTable();
