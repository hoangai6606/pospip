import postgres from 'postgres';
import { config } from 'dotenv';

config();

async function createSessionTable() {
  const conn = postgres(process.env.DATABASE_URL);

  try {
    await conn`
      CREATE TABLE IF NOT EXISTS session (
        sid text PRIMARY KEY,
        sess jsonb NOT NULL,
        expire timestamp NOT NULL
      )
    `;
    console.log('Table session created successfully!');
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await conn.end();
  }
}

createSessionTable();
