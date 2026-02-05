const postgres = require('postgres');
require('dotenv').config({ path: '.env' });

const sql = postgres(process.env.DATABASE_URL);

async function fixActivityLogsTable() {
  try {
    console.log('Altering activity_logs table...');

    // Change user_id from uuid to text
    await sql`
      ALTER TABLE activity_logs
      ALTER COLUMN user_id TYPE TEXT USING user_id::TEXT
    `;
    console.log('✓ Changed user_id to TEXT');

    // Change entity_id from uuid to text
    await sql`
      ALTER TABLE activity_logs
      ALTER COLUMN entity_id TYPE TEXT USING entity_id::TEXT
    `;
    console.log('✓ Changed entity_id to TEXT');

    console.log('Done! Activity logs table fixed.');
    await sql.end();
  } catch (e) {
    console.error('Error:', e.message);
    await sql.end();
    process.exit(1);
  }
}

fixActivityLogsTable();
