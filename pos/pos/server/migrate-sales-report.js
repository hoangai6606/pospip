import pg from "postgres";
import { config } from "dotenv";

// Load .env file
config();

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("DATABASE_URL environment variable is not set");
  process.exit(1);
}

async function runMigration() {
  const sql = pg(DATABASE_URL);

  try {
    console.log("Starting migration for sales report feature...");

    // Create order_source enum type
    console.log("Creating order_source enum type...");
    await sql`
      DO $$ BEGIN
        CREATE TYPE order_source AS ENUM ('POS', 'Shopee', 'Website', 'Other');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `;
    console.log("✓ order_source enum created");

    // Add discount column
    console.log("Adding discount column to orders table...");
    await sql`
      DO $$ BEGIN
        ALTER TABLE orders ADD COLUMN discount INTEGER NOT NULL DEFAULT 0;
      EXCEPTION
        WHEN duplicate_column THEN null;
      END $$;
    `;
    console.log("✓ discount column added");

    // Add source column
    console.log("Adding source column to orders table...");
    await sql`
      DO $$ BEGIN
        ALTER TABLE orders ADD COLUMN source order_source NOT NULL DEFAULT 'POS';
      EXCEPTION
        WHEN duplicate_column THEN null;
      END $$;
    `;
    console.log("✓ source column added");

    // Verify the columns
    const columns = await sql`
      SELECT column_name, data_type, column_default
      FROM information_schema.columns
      WHERE table_name = 'orders'
      AND column_name IN ('discount', 'source')
      ORDER BY column_name
    `;

    console.log("\n✅ Migration completed successfully!");
    console.log("Columns added:", columns);

  } catch (error) {
    console.error("❌ Migration failed:", error);
    process.exit(1);
  } finally {
    await sql.end();
  }
}

runMigration();
