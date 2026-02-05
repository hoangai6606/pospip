ALTER TABLE "order_items" ALTER COLUMN "product_sku" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "subtotal" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "created_by_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "created_by_name" varchar;