import { Pool } from 'pg';
import { readFileSync } from 'fs';
import { join } from 'path';

const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  port: parseInt(process.env.PGPORT || '5432'),
  database: process.env.PGDATABASE || 'pospip_db',
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'postgres',
});

async function runMigration() {
  const client = await pool.connect();
  try {
    // Read migration file
    const migrationSQL = readFileSync(join(__dirname, '../migrations/0004_odd_captain_marvel.sql'), 'utf8');

    // Split by statement delimiter and execute each statement
    const statements = migrationSQL.split('--> statement-breakpoint').map(s => s.trim()).filter(s => s.length > 0);

    console.log(`Executing ${statements.length} statements...`);

    for (let i = 0; i < statements.length; i++) {
      const stmt = statements[i];
      // Skip comments-only statements
      if (stmt.startsWith('--') || stmt.trim().startsWith('--')) {
        console.log(`Statement ${i + 1}: Skipping comment`);
        continue;
      }

      console.log(`Statement ${i + 1}:`, stmt.substring(0, 100) + '...');
      await client.query(stmt);
      console.log(`Statement ${i + 1}: ✓ Done`);
    }

    console.log('Migration completed successfully!');

    // Verify the migration
    const result = await client.query(`
      SELECT
        payment_method,
        COUNT(*) as count,
        SUM(paid_amount) as total_paid,
        SUM(total) as total_billed
      FROM orders
      GROUP BY payment_method
    `);
    console.log('Verification result:', result.rows);

  } catch (err) {
    console.error('Migration failed:', err);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
