CREATE TYPE "public"."import_receipt_status" AS ENUM('draft', 'confirmed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."product_score_classification" AS ENUM('green', 'yellow', 'red', 'black');--> statement-breakpoint
ALTER TYPE "public"."activity_action" ADD VALUE 'import_receipt_create';--> statement-breakpoint
ALTER TYPE "public"."activity_action" ADD VALUE 'import_receipt_confirm';--> statement-breakpoint
ALTER TYPE "public"."activity_action" ADD VALUE 'import_receipt_cancel';--> statement-breakpoint
CREATE TABLE "debt_payments" (
	"id" text PRIMARY KEY NOT NULL,
	"customer_id" integer NOT NULL,
	"amount" integer NOT NULL,
	"note" text,
	"created_by_id" text,
	"created_by_name" varchar,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_receipt_counter" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"counter" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_receipt_items" (
	"id" text PRIMARY KEY NOT NULL,
	"receipt_id" text NOT NULL,
	"product_id" text,
	"product_data" jsonb,
	"quantity" integer NOT NULL,
	"cost_price" integer NOT NULL,
	"lot_number" text,
	"expiry_date" timestamp,
	"subtotal" integer NOT NULL,
	"is_new_product" integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_receipts" (
	"id" text PRIMARY KEY NOT NULL,
	"supplier" text,
	"status" "import_receipt_status" DEFAULT 'draft' NOT NULL,
	"receipt_date" timestamp DEFAULT now() NOT NULL,
	"notes" text,
	"created_by_id" text,
	"created_by_name" varchar,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"confirmed_at" timestamp,
	"total_cost" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_lots" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"lot_number" text NOT NULL,
	"expiry_date" timestamp,
	"quantity" integer DEFAULT 0 NOT NULL,
	"cost_price" integer NOT NULL,
	"supplier" text,
	"received_date" timestamp DEFAULT now() NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_score_counter" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"counter" integer DEFAULT 0 NOT NULL,
	"last_calculated_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "product_score_history" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"total_score" integer NOT NULL,
	"classification" "product_score_classification" NOT NULL,
	"recommendation" text,
	"recorded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_scores" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"total_score" integer NOT NULL,
	"classification" "product_score_classification" NOT NULL,
	"stock_status_score" integer NOT NULL,
	"turnover_score" integer NOT NULL,
	"repurchase_rate_score" integer NOT NULL,
	"expiry_warning_score" integer NOT NULL,
	"profit_margin_score" integer NOT NULL,
	"price_stability_score" integer NOT NULL,
	"market_trend_score" integer NOT NULL,
	"stock_status_raw" integer,
	"turnover_raw" integer,
	"repurchase_rate_raw" integer,
	"expiry_warning_raw" integer,
	"profit_margin_raw" integer,
	"price_stability_raw" integer,
	"market_trend_raw" integer,
	"recommendation" text,
	"recommendation_reason" text,
	"calculated_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "total_debt" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "total_paid" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD COLUMN "lot_id" text;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "lot_id" text;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "lot_number" text;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "lot_expiry_date" timestamp;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "original_price" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "customer_id" integer;--> statement-breakpoint
ALTER TABLE "debt_payments" ADD CONSTRAINT "debt_payments_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_receipt_items" ADD CONSTRAINT "import_receipt_items_receipt_id_import_receipts_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."import_receipts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_receipt_items" ADD CONSTRAINT "import_receipt_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_lots" ADD CONSTRAINT "product_lots_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_score_history" ADD CONSTRAINT "product_score_history_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_scores" ADD CONSTRAINT "product_scores_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_lot_id_product_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."product_lots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_lot_id_product_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."product_lots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_phone_unique" UNIQUE("phone");