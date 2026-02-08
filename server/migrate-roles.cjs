const { Client } = require('pg');

const client = new Client({
  connectionString: 'postgresql://neondb_owner:npg_RtMxCwj7Be9s@ep-late-waterfall-a1p860cd-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require'
});

async function migrate() {
  try {
    await client.connect();
    console.log('Connected to database');

    // Step 1: Thêm cột permissions (nếu chưa có)
    console.log('Adding permissions column...');
    try {
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions jsonb DEFAULT '[]';`);
      console.log('Permissions column added or exists');
    } catch (e) {
      console.log('Permissions column check:', e.message);
    }

    // Step 2: Chuyển role sang text
    console.log('Converting role column to text...');
    await client.query(`ALTER TABLE ONLY users ALTER COLUMN role SET DATA TYPE text;`);

    // Step 3: Migrate data - MemberPip → StaffPip (nếu còn)
    console.log('Migrating remaining MemberPip to StaffPip...');
    const result = await client.query(`
      UPDATE users
      SET role = CASE
        WHEN role = 'MemberPip' THEN 'StaffPip'
        ELSE role
      END
      WHERE role = 'MemberPip'
      RETURNING id, username, role;
    `);
    console.log(`Migrated ${result.rowCount} users from MemberPip to StaffPip`);

    // Step 4: Drop và recreate enum
    console.log('Recreating user_role enum...');
    try {
      // Bỏ default constraint
      await client.query(`ALTER TABLE ONLY users ALTER COLUMN role DROP DEFAULT;`);
    } catch (e) {
      // Ignore
    }

    try {
      await client.query(`DROP TYPE user_role CASCADE;`);
    } catch (e) {
      console.log('Drop enum (might not exist):', e.message);
    }

    await client.query(`CREATE TYPE user_role AS ENUM ('AdminPip', 'StaffPip', 'StaffPipCustom');`);

    // Step 5: Chuyển role column sang enum mới
    console.log('Converting role column to new enum...');
    await client.query(`ALTER TABLE ONLY users ALTER COLUMN role SET DATA TYPE user_role USING role::text::user_role;`);

    // Set default lại
    await client.query(`ALTER TABLE ONLY users ALTER COLUMN role SET DEFAULT 'StaffPip'::user_role;`);

    // Verify
    const users = await client.query(`SELECT username, role, permissions FROM users;`);
    console.log('\nCurrent users:');
    users.rows.forEach(u => {
      console.log(`- ${u.username}: ${u.role}, permissions: ${JSON.stringify(u.permissions)}`);
    });

    // Check enum
    const enums = await client.query(`
      SELECT enumlabel FROM pg_enum WHERE enumtypid = 'user_role'::regtype ORDER BY enumsortorder;
    `);
    console.log('\nuser_role enum values:', enums.rows.map(r => r.enumlabel));

    console.log('\n✅ Migration completed successfully!');
  } catch (err) {
    console.error('❌ Error:', err);
  } finally {
    await client.end();
  }
}

migrate();
