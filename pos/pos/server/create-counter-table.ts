import { db } from "./db/db.js";
import { sql } from "drizzle-orm";

async function createOrderCounterTable() {
    try {
        console.log("Creating order_counter table...");

        // Create table with constraint
        await db.execute(sql`
      CREATE TABLE IF NOT EXISTS order_counter (
        id INTEGER PRIMARY KEY DEFAULT 1,
        counter INTEGER NOT NULL DEFAULT 0,
        CHECK (id = 1)
      )
    `);

        console.log("Table created successfully!");

        // Initialize with counter = 0
        await db.execute(sql`
      INSERT INTO order_counter (id, counter) 
      VALUES (1, 0) 
      ON CONFLICT (id) DO NOTHING
    `);

        console.log("Counter initialized to 0");
        console.log("✅ Migration complete!");

        process.exit(0);
    } catch (error) {
        console.error("❌ Migration failed:", error);
        process.exit(1);
    }
}

createOrderCounterTable();
