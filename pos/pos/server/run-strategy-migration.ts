import { sqlClient } from "./db/db";

async function runStrategyMigration() {
  console.log("Running strategy & campaign migration...");

  // Helper to ignore errors for existing objects
  async function ignoreError(fn: () => Promise<any>, name: string) {
    try {
      await fn();
      console.log(`✓ Created ${name}`);
    } catch (e: any) {
      if (e.code === '42701' || e.code === '42P07') {
        console.log(`⊙ ${name} already exists, skipping...`);
      } else {
        console.log(`⚠ ${name} - ${e.message}`);
      }
    }
  }

  try {
    // Create enums - wrap in DO block to ignore duplicates
    await ignoreError(async () => {
      await sqlClient`DO $$ BEGIN
        CREATE TYPE "action_outcome" AS ENUM('success', 'partial', 'failure', 'unknown');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;`;
    }, "action_outcome enum");

    await ignoreError(async () => {
      await sqlClient`DO $$ BEGIN
        CREATE TYPE "action_priority" AS ENUM('urgent', 'high', 'medium', 'low');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;`;
    }, "action_priority enum");

    await ignoreError(async () => {
      await sqlClient`DO $$ BEGIN
        CREATE TYPE "action_status" AS ENUM('pending', 'in_progress', 'completed', 'dismissed');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;`;
    }, "action_status enum");

    await ignoreError(async () => {
      await sqlClient`DO $$ BEGIN
        CREATE TYPE "action_type" AS ENUM('inventory', 'pricing', 'marketing', 'promotion', 'strategic');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;`;
    }, "action_type enum");

    await ignoreError(async () => {
      await sqlClient`DO $$ BEGIN
        CREATE TYPE "campaign_status" AS ENUM('planning', 'active', 'paused', 'completed', 'cancelled');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;`;
    }, "campaign_status enum");

    await ignoreError(async () => {
      await sqlClient`DO $$ BEGIN
        CREATE TYPE "campaign_type" AS ENUM('black_friday', 'tet', 'summer_sale', 'custom', 'daily_ops');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;`;
    }, "campaign_type enum");

    await ignoreError(async () => {
      await sqlClient`DO $$ BEGIN
        CREATE TYPE "target_status" AS ENUM('green', 'yellow', 'red', 'not_started');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;`;
    }, "target_status enum");

    // Create tables
    await ignoreError(async () => {
      await sqlClient`
        CREATE TABLE IF NOT EXISTS "action_counter" (
          "id" integer PRIMARY KEY DEFAULT 1,
          "counter" integer DEFAULT 0 NOT NULL
        )
      `;
    }, "action_counter table");

    await ignoreError(async () => {
      await sqlClient`
        CREATE TABLE IF NOT EXISTS "action_recommendations" (
          "id" text PRIMARY KEY NOT NULL,
          "campaign_id" text,
          "product_id" text,
          "type" "action_type" NOT NULL,
          "priority" "action_priority" NOT NULL,
          "status" "action_status" DEFAULT 'pending' NOT NULL,
          "title" varchar NOT NULL,
          "description" text,
          "suggestion" text,
          "expected_impact" text,
          "effort_estimate" varchar,
          "context_data" jsonb,
          "assigned_to" text,
          "completed_at" timestamp,
          "effectiveness_score" integer,
          "user_feedback" text,
          "created_at" timestamp DEFAULT now() NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL,
          "expires_at" timestamp
        )
      `;
    }, "action_recommendations table");

    await ignoreError(async () => {
      await sqlClient`
        CREATE TABLE IF NOT EXISTS "campaign_counter" (
          "id" integer PRIMARY KEY DEFAULT 1,
          "counter" integer DEFAULT 0 NOT NULL
        )
      `;
    }, "campaign_counter table");

    await ignoreError(async () => {
      await sqlClient`
        CREATE TABLE IF NOT EXISTS "campaign_targets" (
          "id" text PRIMARY KEY NOT NULL,
          "campaign_id" text NOT NULL,
          "target_date" timestamp NOT NULL,
          "target_revenue" integer,
          "target_orders" integer,
          "actual_revenue" integer DEFAULT 0,
          "actual_orders" integer DEFAULT 0,
          "status" "target_status" DEFAULT 'not_started' NOT NULL,
          "check_in_times" jsonb,
          "notes" text,
          "actions_taken" jsonb,
          "created_at" timestamp DEFAULT now() NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL
        )
      `;
    }, "campaign_targets table");

    await ignoreError(async () => {
      await sqlClient`
        CREATE TABLE IF NOT EXISTS "campaigns" (
          "id" text PRIMARY KEY NOT NULL,
          "name" varchar NOT NULL,
          "description" text,
          "type" "campaign_type" DEFAULT 'custom' NOT NULL,
          "status" "campaign_status" DEFAULT 'planning' NOT NULL,
          "target_revenue" integer,
          "target_orders" integer,
          "target_conversion_rate" integer,
          "start_date" timestamp,
          "end_date" timestamp,
          "leading_indicators" jsonb,
          "created_by_id" text,
          "created_by_name" varchar,
          "created_at" timestamp DEFAULT now() NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL,
          "completed_at" timestamp,
          "actual_revenue" integer DEFAULT 0,
          "actual_orders" integer DEFAULT 0,
          "actual_conversion_rate" integer DEFAULT 0,
          "notes" text
        )
      `;
    }, "campaigns table");

    await ignoreError(async () => {
      await sqlClient`
        CREATE TABLE IF NOT EXISTS "strategy_history" (
          "id" text PRIMARY KEY NOT NULL,
          "campaign_id" text,
          "action_taken" varchar NOT NULL,
          "action_type" "action_type" NOT NULL,
          "context_before" jsonb,
          "outcome" "action_outcome" DEFAULT 'unknown' NOT NULL,
          "context_after" jsonb,
          "effectiveness_score" integer,
          "lessons_learned" text,
          "action_timestamp" timestamp DEFAULT now() NOT NULL,
          "result_timestamp" timestamp
        )
      `;
    }, "strategy_history table");

    // Create foreign keys
    await ignoreError(async () => {
      await sqlClient`
        DO $$
        BEGIN
          ALTER TABLE "action_recommendations"
          ADD CONSTRAINT "action_recommendations_campaign_id_campaigns_id_fk"
          FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id")
          ON DELETE cascade ON UPDATE no action;
        EXCEPTION
          WHEN duplicate_object WHEN null_violation THEN null;
        END $$;
      `;
    }, "FK: action_recommendations -> campaigns");

    await ignoreError(async () => {
      await sqlClient`
        DO $$
        BEGIN
          ALTER TABLE "action_recommendations"
          ADD CONSTRAINT "action_recommendations_product_id_products_id_fk"
          FOREIGN KEY ("product_id") REFERENCES "public"."products"("id")
          ON DELETE cascade ON UPDATE no action;
        EXCEPTION
          WHEN duplicate_object WHEN null_violation THEN null;
        END $$;
      `;
    }, "FK: action_recommendations -> products");

    await ignoreError(async () => {
      await sqlClient`
        DO $$
        BEGIN
          ALTER TABLE "campaign_targets"
          ADD CONSTRAINT "campaign_targets_campaign_id_campaigns_id_fk"
          FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id")
          ON DELETE cascade ON UPDATE no action;
        EXCEPTION
          WHEN duplicate_object WHEN null_violation THEN null;
        END $$;
      `;
    }, "FK: campaign_targets -> campaigns");

    await ignoreError(async () => {
      await sqlClient`
        DO $$
        BEGIN
          ALTER TABLE "strategy_history"
          ADD CONSTRAINT "strategy_history_campaign_id_campaigns_id_fk"
          FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id")
          ON DELETE set null ON UPDATE no action;
        EXCEPTION
          WHEN duplicate_object WHEN null_violation THEN null;
        END $$;
      `;
    }, "FK: strategy_history -> campaigns");

    console.log("\n✓ Migration completed successfully!");
    process.exit(0);
  } catch (error) {
    console.error("✗ Migration failed:", error);
    process.exit(1);
  }
}

runStrategyMigration();
