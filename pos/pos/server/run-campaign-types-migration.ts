import { sqlClient } from "./db/db";
import { readFileSync } from "fs";

/**
 * Migration: Add new campaign types to the campaign_type enum
 *
 * This adds support for:
 * - back_to_school
 * - mid_year_sale
 * - year_end_sale
 * - flash_sale
 */
async function runMigration() {
  try {
    const sql = readFileSync("server/migrations/add-campaign-types.sql", "utf-8");
    console.log("Running campaign types migration...");

    await sqlClient.unsafe(sql);
    console.log("Migration completed successfully!");
    console.log("New campaign types added: back_to_school, mid_year_sale, year_end_sale, flash_sale");
    process.exit(0);
  } catch (error) {
    console.error("Migration failed:", error);
    process.exit(1);
  }
}

runMigration();
