import { sqlClient } from './server/db/db';

async function runMigration() {
  console.log('Running stock check migration...');
  
  try {
    // Create enum
    await sqlClient`
      DO $$ BEGIN
        CREATE TYPE stock_check_status AS ENUM ('draft', 'completed');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$
    `;
    console.log('✓ Created stock_check_status enum');

    // Create stock_checks table
    await sqlClient`
      CREATE TABLE IF NOT EXISTS stock_checks (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        status stock_check_status NOT NULL DEFAULT 'draft',
        notes TEXT,
        created_by_id TEXT,
        created_by_name VARCHAR,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        completed_at TIMESTAMP
      )
    `;
    console.log('✓ Created stock_checks table');

    // Create stock_check_items table
    await sqlClient`
      CREATE TABLE IF NOT EXISTS stock_check_items (
        id TEXT PRIMARY KEY,
        stock_check_id TEXT NOT NULL REFERENCES stock_checks(id) ON DELETE CASCADE,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
        sku TEXT NOT NULL,
        product_name TEXT NOT NULL,
        expected_quantity INTEGER NOT NULL,
        actual_quantity INTEGER NOT NULL DEFAULT 0
      )
    `;
    console.log('✓ Created stock_check_items table');

    // Create counter table
    await sqlClient`
      CREATE TABLE IF NOT EXISTS stock_check_counter (
        id INTEGER PRIMARY KEY DEFAULT 1,
        counter INTEGER NOT NULL DEFAULT 0
      )
    `;
    console.log('✓ Created stock_check_counter table');

    // Initialize counter
    await sqlClient`
      INSERT INTO stock_check_counter (id, counter) VALUES (1, 0) ON CONFLICT (id) DO NOTHING
    `;
    console.log('✓ Initialized counter');

    // Create indexes
    await sqlClient`CREATE INDEX IF NOT EXISTS idx_stock_checks_status ON stock_checks(status)`;
    await sqlClient`CREATE INDEX IF NOT EXISTS idx_stock_checks_created_at ON stock_checks(created_at)`;
    await sqlClient`CREATE INDEX IF NOT EXISTS idx_stock_check_items_stock_check_id ON stock_check_items(stock_check_id)`;
    await sqlClient`CREATE INDEX IF NOT EXISTS idx_stock_check_items_product_id ON stock_check_items(product_id)`;
    console.log('✓ Created indexes');

    console.log('\n✅ Migration completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Migration error:', error);
    process.exit(1);
  }
}

runMigration();
