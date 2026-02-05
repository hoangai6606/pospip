CREATE TYPE "public"."order_source" AS ENUM('POS', 'Shopee', 'Website', 'Other');--> statement-breakpoint
CREATE TYPE "public"."stock_check_status" AS ENUM('draft', 'completed');--> statement-breakpoint
ALTER TYPE "public"."activity_action" ADD VALUE 'order_return';--> statement-breakpoint
CREATE TABLE "stock_check_counter" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"counter" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_check_items" (
	"id" text PRIMARY KEY NOT NULL,
	"stock_check_id" text NOT NULL,
	"product_id" text NOT NULL,
	"sku" text NOT NULL,
	"product_name" text NOT NULL,
	"expected_quantity" integer NOT NULL,
	"actual_quantity" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_checks" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"status" "stock_check_status" DEFAULT 'draft' NOT NULL,
	"notes" text,
	"created_by_id" text,
	"created_by_name" varchar,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "discount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "source" "order_source" DEFAULT 'POS' NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "expiry_date" timestamp;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "expiry_warning" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "supplier" text;--> statement-breakpoint
ALTER TABLE "stock_check_items" ADD CONSTRAINT "stock_check_items_stock_check_id_stock_checks_id_fk" FOREIGN KEY ("stock_check_id") REFERENCES "public"."stock_checks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_check_items" ADD CONSTRAINT "stock_check_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;