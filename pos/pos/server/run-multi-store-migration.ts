/**
 * Migration script for multi-store support in strategy module
 * Adds new columns for store context to action_recommendations, product_scores, and strategy_history tables
 */

import { sqlClient } from "./db/db";

async function runMigration() {
  console.log("Starting multi-store strategy migration...");

  try {
    // Add store_context column to action_recommendations table
    console.log("Adding store_context to action_recommendations...");
    await sqlClient`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'action_recommendations' AND column_name = 'store_context'
        ) THEN
          ALTER TABLE action_recommendations
          ADD COLUMN store_context jsonb;
        END IF;
      END $$;
    `;
    console.log("✓ Added store_context to action_recommendations");

    // Add store_id column to product_scores table
    console.log("Adding store_id to product_scores...");
    await sqlClient`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'product_scores' AND column_name = 'store_id'
        ) THEN
          ALTER TABLE product_scores
          ADD COLUMN store_id text REFERENCES stores(id) ON DELETE CASCADE;
        END IF;
      END $$;
    `;
    console.log("✓ Added store_id to product_scores");

    // Add is_aggregate column to product_scores table
    console.log("Adding is_aggregate to product_scores...");
    await sqlClient`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'product_scores' AND column_name = 'is_aggregate'
        ) THEN
          ALTER TABLE product_scores
          ADD COLUMN is_aggregate boolean DEFAULT false NOT NULL;
        END IF;
      END $$;
    `;
    console.log("✓ Added is_aggregate to product_scores");

    // Add store_id column to strategy_history table
    console.log("Adding store_id to strategy_history...");
    await sqlClient`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'strategy_history' AND column_name = 'store_id'
        ) THEN
          ALTER TABLE strategy_history
          ADD COLUMN store_id text REFERENCES stores(id) ON DELETE SET NULL;
        END IF;
      END $$;
    `;
    console.log("✓ Added store_id to strategy_history");

    // Verify columns were added
    const actionRecsCheck = await sqlClient`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'action_recommendations' AND column_name = 'store_context'
    `;

    const productScoresCheck = await sqlClient`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'product_scores' AND column_name IN ('store_id', 'is_aggregate')
    `;

    const strategyHistoryCheck = await sqlClient`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'strategy_history' AND column_name = 'store_id'
    `;

    console.log("\n=== Migration Verification ===");
    console.log("action_recommendations.store_context:", actionRecsCheck.length > 0 ? "✓ Present" : "✗ Missing");
    console.log("product_scores.store_id:", productScoresCheck.find(c => c.column_name === 'store_id') ? "✓ Present" : "✗ Missing");
    console.log("product_scores.is_aggregate:", productScoresCheck.find(c => c.column_name === 'is_aggregate') ? "✓ Present" : "✗ Missing");
    console.log("strategy_history.store_id:", strategyHistoryCheck.length > 0 ? "✓ Present" : "✗ Missing");

    console.log("\n✅ Multi-store strategy migration completed successfully!");

  } catch (error) {
    console.error("❌ Migration failed:", error);
    throw error;
  }
}

// Run migration
runMigration()
  .then(() => {
    console.log("\nMigration script finished.");
    process.exit(0);
  })
  .catch((error) => {
    console.error("Migration error:", error);
    process.exit(1);
  });
