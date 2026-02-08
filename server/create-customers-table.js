const { Client } = require('pg');

const client = new Client({
  connectionString: 'postgresql://neondb_owner:npg_RtMxCwj7Be9s@ep-late-waterfall-a1p860cd-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require'
});

async function createTable() {
  try {
    await client.connect();
    console.log('Connected to database');

    const query = `
      CREATE TABLE IF NOT EXISTS customers (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `;

    await client.query(query);
    console.log('Table "customers" created successfully!');
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await client.end();
  }
}

createTable();
