const pg = require("pg");
const fs = require("fs");
require("dotenv").config();

const { Client } = pg;

async function runMigration() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    await client.connect();
    console.log("Connected to database");

    const sql = fs.readFileSync("server/create-product-scores-tables.sql", "utf8");
    await client.query(sql);
    console.log("Product scores tables created successfully");
  } catch (error) {
    console.error("Migration failed:", error);
    throw error;
  } finally {
    await client.end();
  }
}

runMigration().catch(console.error);
