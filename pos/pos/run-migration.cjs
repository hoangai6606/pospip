const postgres = require('postgres');
const fs = require('fs');

const sql = postgres(process.env.DATABASE_URL);
const migration = fs.readFileSync('./migrations/stock_check_migration.sql', 'utf-8');

(async () => {
  try {
    console.log('Connecting to database...');
    console.log('Running migration...');
    await sql.unsafe(migration);
    console.log('Migration completed successfully!');
    await sql.end();
  } catch (e) {
    console.error('Migration error:', e);
    console.error('Full stack:', e.stack);
    await sql.end();
    process.exit(1);
  }
})();
