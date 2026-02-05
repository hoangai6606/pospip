/**
 * Auto-run Multi-Tenant Migration
 *
 * This script runs both SQL migration and data migration.
 * Run with: npx tsx server/run-migration.ts
 */

import { db, sqlClient } from "./db/db";
import { sql } from "drizzle-orm";

async function runMigration() {
  console.log("=".repeat(60));
  console.log("PosPip Multi-Tenant Migration");
  console.log("=".repeat(60));

  try {
    // Check if already migrated - try to query tenants table
    try {
      const checkResult = await db.execute(sql`
        SELECT EXISTS (
          SELECT FROM information_schema.tables
          WHERE table_schema = 'public'
          AND table_name = 'tenants'
        );
      `);

      // @ts-ignore - access rows based on driver
      const exists = checkResult?.rows?.[0]?.exists ?? checkResult?.[0]?.exists;
      if (exists === true) {
        console.log("\n⚠️  Migration đã chạy rồi (bảng 'tenants' đã tồn tại).");
        console.log("Nếu muốn chạy lại, hãy drop bảng tenants trước.");
        console.log("\nTiếp tục với data migration...");
        console.log("Chạy: npx tsx server/migrate-to-tenant.ts");
        return;
      }
    } catch (e) {
      // Table doesn't exist yet, continue with migration
      console.log("Chưa có bảng tenants, tiếp tục migration...");
    }

    console.log("\n📦 Bắt đầu migration...");

    // Step 1: Create enums (handle if exists)
    console.log("\n📝 Step 1: Tạo enums...");
    try {
      await db.execute(sql`CREATE TYPE tenant_type AS ENUM ('single_store', 'multi_store');`);
    } catch (e: any) {
      if (!e.message.includes("already exists")) {
        console.log("   tenant_type enum đã tồn tại, bỏ qua...");
      }
    }
    try {
      await db.execute(sql`CREATE TYPE tenant_status AS ENUM ('active', 'suspended', 'expired');`);
    } catch (e: any) {
      if (!e.message.includes("already exists")) {
        console.log("   tenant_status enum đã tồn tại, bỏ qua...");
      }
    }
    console.log("✅ Enums đã sẵn sàng");

    // Step 2: Add SuperAdmin to user_role (handle if already added)
    console.log("\n📝 Step 2: Cập nhật user_role enum...");

    // Check if SuperAdmin already exists
    const enumCheck = await db.execute(sql`
      SELECT enumlabel FROM pg_enum WHERE enumtypid = 'user_role'::regtype AND enumlabel = 'SuperAdmin';
    `);

    // @ts-ignore
    const hasSuperAdmin = enumCheck.rows?.some((r: any) => r.enumlabel === 'SuperAdmin') ||
                        enumCheck?.some((r: any) => r.enumlabel === 'SuperAdmin');

    if (!hasSuperAdmin) {
      await db.execute(sql`ALTER TABLE users ALTER COLUMN role DROP DEFAULT;`);
      await db.execute(sql`ALTER TYPE user_role RENAME TO user_role_old;`);
      await db.execute(sql`CREATE TYPE user_role AS ENUM ('AdminPip', 'StaffPip', 'StaffPipCustom', 'SuperAdmin');`);
      await db.execute(sql`ALTER TABLE users ALTER COLUMN role TYPE user_role USING role::text::user_role;`);
      await db.execute(sql`ALTER TABLE users ALTER COLUMN role SET DEFAULT 'StaffPip';`);
      await db.execute(sql`DROP TYPE user_role_old;`);
      console.log("✅ Đã cập nhật user_role enum");
    } else {
      console.log("✅ user_role enum đã có SuperAdmin, bỏ qua...");
    }

    // Step 3: Create new tables
    console.log("\n📝 Step 3: Tạo bảng tenants...");
    await db.execute(sql`
      CREATE TABLE tenants (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR NOT NULL,
        type tenant_type NOT NULL DEFAULT 'single_store',
        status tenant_status NOT NULL DEFAULT 'active',
        max_stores INTEGER NOT NULL DEFAULT 1,
        max_users INTEGER NOT NULL DEFAULT 5,
        expires_at TIMESTAMP,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `);
    console.log("✅ Đã tạo bảng tenants");

    console.log("\n📝 Step 4: Tạo bảng stores...");
    await db.execute(sql`
      CREATE TABLE stores (
        id TEXT PRIMARY KEY,
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        name VARCHAR NOT NULL,
        address TEXT,
        phone VARCHAR,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `);
    console.log("✅ Đã tạo bảng stores");

    console.log("\n📝 Step 5: Tạo bảng tenant_settings...");
    await db.execute(sql`
      CREATE TABLE tenant_settings (
        tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
        logo_url VARCHAR,
        primary_color VARCHAR,
        currency VARCHAR NOT NULL DEFAULT 'VND',
        date_format VARCHAR NOT NULL DEFAULT 'DD/MM/YYYY'
      );
    `);
    console.log("✅ Đã tạo bảng tenant_settings");

    // Step 6: Add columns to users
    console.log("\n📝 Step 6: Thêm cột vào users...");
    await db.execute(sql`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    await db.execute(sql`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
    `);
    await db.execute(sql`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS assigned_stores JSONB;
    `);
    await db.execute(sql`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_super_admin BOOLEAN NOT NULL DEFAULT FALSE;
    `);
    console.log("✅ Đã thêm cột vào users");

    // Step 7: Add columns to products
    console.log("\n📝 Step 7: Thêm cột vào products...");
    await db.execute(sql`
      ALTER TABLE products ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    await db.execute(sql`
      ALTER TABLE products ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
    `);
    console.log("✅ Đã thêm cột vào products");

    // Step 8: Add columns to product_lots
    console.log("\n📝 Step 8: Thêm cột vào product_lots...");
    await db.execute(sql`
      ALTER TABLE product_lots ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    await db.execute(sql`
      ALTER TABLE product_lots ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
    `);
    console.log("✅ Đã thêm cột vào product_lots");

    // Step 9: Add columns to inventory_movements
    console.log("\n📝 Step 9: Thêm cột vào inventory_movements...");
    await db.execute(sql`
      ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    await db.execute(sql`
      ALTER TABLE inventory_movements ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
    `);
    console.log("✅ Đã thêm cột vào inventory_movements");

    // Step 10: Add columns to orders
    console.log("\n📝 Step 10: Thêm cột vào orders...");
    await db.execute(sql`
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    await db.execute(sql`
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
    `);
    console.log("✅ Đã thêm cột vào orders");

    // Step 11: Add columns to stock_checks
    console.log("\n📝 Step 11: Thêm cột vào stock_checks...");
    await db.execute(sql`
      ALTER TABLE stock_checks ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    await db.execute(sql`
      ALTER TABLE stock_checks ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
    `);
    console.log("✅ Đã thêm cột vào stock_checks");

    // Step 12: Add columns to customers
    console.log("\n📝 Step 12: Thêm cột vào customers...");
    await db.execute(sql`
      ALTER TABLE customers ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    await db.execute(sql`
      ALTER TABLE customers ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
    `);
    console.log("✅ Đã thêm cột vào customers");

    // Step 13: Add columns to debt_payments
    console.log("\n📝 Step 13: Thêm cột vào debt_payments...");
    await db.execute(sql`
      ALTER TABLE debt_payments ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    await db.execute(sql`
      ALTER TABLE debt_payments ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
    `);
    console.log("✅ Đã thêm cột vào debt_payments");

    // Step 14: Add columns to import_receipts
    console.log("\n📝 Step 14: Thêm cột vào import_receipts...");
    await db.execute(sql`
      ALTER TABLE import_receipts ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    await db.execute(sql`
      ALTER TABLE import_receipts ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
    `);
    console.log("✅ Đã thêm cột vào import_receipts");

    // Step 15: Add columns to product_scores
    console.log("\n📝 Step 15: Thêm cột vào product_scores...");
    await db.execute(sql`
      ALTER TABLE product_scores ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    console.log("✅ Đã thêm cột vào product_scores");

    // Step 16: Add columns to product_score_history
    console.log("\n📝 Step 16: Thêm cột vào product_score_history...");
    await db.execute(sql`
      ALTER TABLE product_score_history ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    console.log("✅ Đã thêm cột vào product_score_history");

    // Step 17: Add columns to campaigns
    console.log("\n📝 Step 17: Thêm cột vào campaigns...");
    await db.execute(sql`
      ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    await db.execute(sql`
      ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
    `);
    console.log("✅ Đã thêm cột vào campaigns");

    // Step 18: Add columns to action_recommendations
    console.log("\n📝 Step 18: Thêm cột vào action_recommendations...");
    await db.execute(sql`
      ALTER TABLE action_recommendations ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    await db.execute(sql`
      ALTER TABLE action_recommendations ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
    `);
    console.log("✅ Đã thêm cột vào action_recommendations");

    // Step 19: Add columns to strategy_history
    console.log("\n📝 Step 19: Thêm cột vào strategy_history...");
    await db.execute(sql`
      ALTER TABLE strategy_history ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE;
    `);
    console.log("✅ Đã thêm cột vào strategy_history");

    // Step 20: Add columns to activity_logs
    console.log("\n📝 Step 20: Thêm cột vào activity_logs...");
    await db.execute(sql`
      ALTER TABLE activity_logs ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL;
    `);
    await db.execute(sql`
      ALTER TABLE activity_logs ADD COLUMN IF NOT EXISTS store_id TEXT REFERENCES stores(id) ON DELETE SET NULL;
    `);
    console.log("✅ Đã thêm cột vào activity_logs");

    // Step 21: Create indexes
    console.log("\n📝 Step 21: Tạo indexes...");
    await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_users_tenant_id ON users(tenant_id);`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_users_store_id ON users(store_id);`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_products_tenant_id ON products(tenant_id);`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_products_store_id ON products(store_id);`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_orders_tenant_id ON orders(tenant_id);`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_orders_store_id ON orders(store_id);`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_customers_tenant_id ON customers(tenant_id);`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_customers_store_id ON customers(store_id);`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_stores_tenant_id ON stores(tenant_id);`);
    console.log("✅ Đã tạo indexes");

    console.log("\n" + "=".repeat(60));
    console.log("✅ SQL MIGRATION HOÀN TẤT!");
    console.log("=".repeat(60));
    console.log("\nBây giờ chạy data migration:");
    console.log("  npx tsx server/migrate-to-tenant.ts");

  } catch (error: any) {
    console.error("\n❌ MIGRATION THẤT BẠI!");
    console.error(error.message);
    process.exit(1);
  }
}

runMigration()
  .then(() => {
    console.log("\n✨ Done! Chạy tiếp: npx tsx server/migrate-to-tenant.ts");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n💥 Fatal error:", error);
    process.exit(1);
  });
