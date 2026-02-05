ALTER TABLE "orders" ALTER COLUMN "payment_method" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."payment_method";--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('cash', 'card', 'transfer', 'debt');--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "payment_method" SET DATA TYPE "public"."payment_method" USING "payment_method"::"public"."payment_method";--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "paid_amount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Update existing orders: set paid_amount = total (they were fully paid)
UPDATE orders SET paid_amount = total WHERE paid_amount = 0;--> statement-breakpoint
-- Update existing 'mobile' payment methods to 'transfer'
UPDATE orders SET payment_method = 'transfer' WHERE payment_method = 'mobile';