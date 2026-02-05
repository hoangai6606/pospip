import { sqlClient } from "./db/db";
import { readFileSync } from "fs";

async function runMigration() {
  try {
    const sql = readFileSync("server/migrations/add-campaign-multi-store-columns.sql", "utf-8");
    console.log("Running campaign multi-store migration...");

    await sqlClient.unsafe(sql);
    console.log("Migration completed successfully!");
    process.exit(0);
  } catch (error) {
    console.error("Migration failed:", error);
    process.exit(1);
  }
}

runMigration();
