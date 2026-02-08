const { Client } = require('pg');

const client = new Client({
  connectionString: 'postgresql://neondb_owner:npg_RtMxCwj7Be9s@ep-late-waterfall-a1p860cd-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require'
});

async function check() {
  try {
    await client.connect();
    console.log('Connected to database');

    // Check enum values
    const enums = await client.query(`
      SELECT enumlabel
      FROM pg_enum
      WHERE enumtypid = 'user_role'::regtype
      ORDER BY enumsortorder;
    `);
    console.log('Current user_role enum values:', enums.rows.map(r => r.enumlabel));

    // Check users
    const users = await client.query(`SELECT username, role FROM users;`);
    console.log('\nCurrent users:');
    users.rows.forEach(u => {
      console.log(`- ${u.username}: ${u.role}`);
    });
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await client.end();
  }
}

check();
