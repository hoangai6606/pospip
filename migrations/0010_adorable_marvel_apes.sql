CREATE TYPE "public"."action_outcome" AS ENUM('success', 'partial', 'failure', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."action_priority" AS ENUM('urgent', 'high', 'medium', 'low');--> statement-breakpoint
CREATE TYPE "public"."action_status" AS ENUM('pending', 'in_progress', 'completed', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."action_type" AS ENUM('inventory', 'pricing', 'marketing', 'promotion', 'strategic');--> statement-breakpoint
CREATE TYPE "public"."campaign_status" AS ENUM('planning', 'active', 'paused', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."campaign_type" AS ENUM('black_friday', 'tet', 'summer_sale', 'custom', 'daily_ops');--> statement-breakpoint
CREATE TYPE "public"."target_status" AS ENUM('green', 'yellow', 'red', 'not_started');--> statement-breakpoint
CREATE TABLE "action_counter" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"counter" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "action_recommendations" (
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
);
--> statement-breakpoint
CREATE TABLE "campaign_counter" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"counter" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaign_targets" (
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
);
--> statement-breakpoint
CREATE TABLE "campaigns" (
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
);
--> statement-breakpoint
CREATE TABLE "strategy_history" (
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
);
--> statement-breakpoint
ALTER TABLE "action_recommendations" ADD CONSTRAINT "action_recommendations_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action_recommendations" ADD CONSTRAINT "action_recommendations_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_targets" ADD CONSTRAINT "campaign_targets_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strategy_history" ADD CONSTRAINT "strategy_history_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE set null ON UPDATE no action;