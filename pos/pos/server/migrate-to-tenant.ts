/**
 * Multi-Tenant Data Migration Script
 *
 * This script migrates existing PosPip data to the new multi-tenant structure.
 * It creates a default tenant and store, then assigns all existing data to them.
 *
 * Usage: npx tsx server/migrate-to-tenant.ts
 */

import { db } from "./db/db";
import {
  tenants,
  stores,
  tenantSettings,
  users,
  products,
  productLots,
  inventoryMovements,
  orders,
  stockChecks,
  customers,
  debtPayments,
  importReceipts,
  productScores,
  productScoreHistory,
  campaigns,
  actionRecommendations,
  strategyHistory,
  activityLogs,
} from "./db/schema";
import { eq, sql } from "drizzle-orm";
import { randomUUID } from "crypto";

// Configuration - change these as needed
const DEFAULT_TENANT_NAME = "Default Tenant";
const DEFAULT_STORE_NAME = "Cửa hàng chính";

async function migrateToTenant() {
  console.log("=".repeat(60));
  console.log("Multi-Tenant Migration Script");
  console.log("=".repeat(60));

  try {
    // Check if migration already ran
    const existingTenant = await db.select().from(tenants).limit(1);
    if (existingTenant.length > 0) {
      console.log("\n⚠️  Migration already detected (tenants table is not empty).");
      console.log("Skipping migration to avoid duplicate data.");
      console.log("If you want to re-run, drop the tenant data first.");
      return;
    }

    // ============================================================================
    // STEP 1: Create default tenant
    // ============================================================================
    console.log("\n📦 STEP 1: Creating default tenant...");
    const tenantId = randomUUID();
    const now = new Date();

    await db.insert(tenants).values({
      id: tenantId,
      name: DEFAULT_TENANT_NAME,
      type: "single_store",
      status: "active",
      maxStores: 1,
      maxUsers: 100,
      createdAt: now,
      updatedAt: now,
    });
    console.log(`✅ Created tenant: ${DEFAULT_TENANT_NAME} (ID: ${tenantId})`);

    // ============================================================================
    // STEP 2: Create default store
    // ============================================================================
    console.log("\n🏪 STEP 2: Creating default store...");
    const storeId = `STORE-${Date.now()}`;

    await db.insert(stores).values({
      id: storeId,
      tenantId: tenantId,
      name: DEFAULT_STORE_NAME,
      address: "",
      phone: "",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    console.log(`✅ Created store: ${DEFAULT_STORE_NAME} (ID: ${storeId})`);

    // ============================================================================
    // STEP 3: Create tenant settings
    // ============================================================================
    console.log("\n⚙️  STEP 3: Creating tenant settings...");
    await db.insert(tenantSettings).values({
      tenantId: tenantId,
      logoUrl: null,
      primaryColor: null,
      currency: "VND",
      dateFormat: "DD/MM/YYYY",
    });
    console.log(`✅ Created tenant settings`);

    // ============================================================================
    // STEP 4: Migrate users
    // ============================================================================
    console.log("\n👤 STEP 4: Migrating users...");
    const userResult = await db
      .update(users)
      .set({
        tenantId: tenantId,
        storeId: storeId,
        assignedStores: [storeId],
      })
      .where(sql`${users.tenantId} IS NULL`);
    console.log(`✅ Migrated users to tenant/store`);

    // ============================================================================
    // STEP 5: Migrate products
    // ============================================================================
    console.log("\n📦 STEP 5: Migrating products...");
    await db
      .update(products)
      .set({ tenantId: tenantId, storeId: storeId })
      .where(sql`${products.tenantId} IS NULL`);
    console.log(`✅ Migrated products to tenant/store`);

    // ============================================================================
    // STEP 6: Migrate product lots
    // ============================================================================
    console.log("\n📦 STEP 6: Migrating product lots...");
    await db
      .update(productLots)
      .set({ tenantId: tenantId, storeId: storeId })
      .where(sql`${productLots.tenantId} IS NULL`);
    console.log(`✅ Migrated product lots to tenant/store`);

    // ============================================================================
    // STEP 7: Migrate inventory movements
    // ============================================================================
    console.log("\n📦 STEP 7: Migrating inventory movements...");
    await db
      .update(inventoryMovements)
      .set({ tenantId: tenantId, storeId: storeId })
      .where(sql`${inventoryMovements.tenantId} IS NULL`);
    console.log(`✅ Migrated inventory movements to tenant/store`);

    // ============================================================================
    // STEP 8: Migrate orders
    // ============================================================================
    console.log("\n📦 STEP 8: Migrating orders...");
    await db
      .update(orders)
      .set({ tenantId: tenantId, storeId: storeId })
      .where(sql`${orders.tenantId} IS NULL`);
    console.log(`✅ Migrated orders to tenant/store`);

    // ============================================================================
    // STEP 9: Migrate stock checks
    // ============================================================================
    console.log("\n📦 STEP 9: Migrating stock checks...");
    await db
      .update(stockChecks)
      .set({ tenantId: tenantId, storeId: storeId })
      .where(sql`${stockChecks.tenantId} IS NULL`);
    console.log(`✅ Migrated stock checks to tenant/store`);

    // ============================================================================
    // STEP 10: Migrate customers
    // ============================================================================
    console.log("\n📦 STEP 10: Migrating customers...");
    await db
      .update(customers)
      .set({ tenantId: tenantId, storeId: storeId })
      .where(sql`${customers.tenantId} IS NULL`);
    console.log(`✅ Migrated customers to tenant/store`);

    // ============================================================================
    // STEP 11: Migrate debt payments
    // ============================================================================
    console.log("\n📦 STEP 11: Migrating debt payments...");
    await db
      .update(debtPayments)
      .set({ tenantId: tenantId, storeId: storeId })
      .where(sql`${debtPayments.tenantId} IS NULL`);
    console.log(`✅ Migrated debt payments to tenant/store`);

    // ============================================================================
    // STEP 12: Migrate import receipts
    // ============================================================================
    console.log("\n📦 STEP 12: Migrating import receipts...");
    await db
      .update(importReceipts)
      .set({ tenantId: tenantId, storeId: storeId })
      .where(sql`${importReceipts.tenantId} IS NULL`);
    console.log(`✅ Migrated import receipts to tenant/store`);

    // ============================================================================
    // STEP 13: Migrate product scores
    // ============================================================================
    console.log("\n📦 STEP 13: Migrating product scores...");
    await db
      .update(productScores)
      .set({ tenantId: tenantId })
      .where(sql`${productScores.tenantId} IS NULL`);
    console.log(`✅ Migrated product scores to tenant`);

    // ============================================================================
    // STEP 14: Migrate product score history
    // ============================================================================
    console.log("\n📦 STEP 14: Migrating product score history...");
    await db
      .update(productScoreHistory)
      .set({ tenantId: tenantId })
      .where(sql`${productScoreHistory.tenantId} IS NULL`);
    console.log(`✅ Migrated product score history to tenant`);

    // ============================================================================
    // STEP 15: Migrate campaigns
    // ============================================================================
    console.log("\n📦 STEP 15: Migrating campaigns...");
    await db
      .update(campaigns)
      .set({ tenantId: tenantId, storeId: storeId })
      .where(sql`${campaigns.tenantId} IS NULL`);
    console.log(`✅ Migrated campaigns to tenant/store`);

    // ============================================================================
    // STEP 16: Migrate action recommendations
    // ============================================================================
    console.log("\n📦 STEP 16: Migrating action recommendations...");
    await db
      .update(actionRecommendations)
      .set({ tenantId: tenantId, storeId: storeId })
      .where(sql`${actionRecommendations.tenantId} IS NULL`);
    console.log(`✅ Migrated action recommendations to tenant/store`);

    // ============================================================================
    // STEP 17: Migrate strategy history
    // ============================================================================
    console.log("\n📦 STEP 17: Migrating strategy history...");
    await db
      .update(strategyHistory)
      .set({ tenantId: tenantId })
      .where(sql`${strategyHistory.tenantId} IS NULL`);
    console.log(`✅ Migrated strategy history to tenant`);

    // ============================================================================
    // STEP 18: Migrate activity logs
    // ============================================================================
    console.log("\n📦 STEP 18: Migrating activity logs...");
    await db
      .update(activityLogs)
      .set({ tenantId: tenantId, storeId: storeId })
      .where(sql`${activityLogs.tenantId} IS NULL`);
    console.log(`✅ Migrated activity logs to tenant/store`);

    // ============================================================================
    // Summary
    // ============================================================================
    console.log("\n" + "=".repeat(60));
    console.log("✅ MIGRATION COMPLETED SUCCESSFULLY!");
    console.log("=".repeat(60));
    console.log(`\nTenant ID: ${tenantId}`);
    console.log(`Store ID: ${storeId}`);
    console.log(`\nYou can now use the application with multi-tenant support.`);
    console.log(`\nTo upgrade this tenant to multi-store, use the upgrade script.`);
    console.log("=".repeat(60));

  } catch (error) {
    console.error("\n❌ MIGRATION FAILED!");
    console.error(error);
    process.exit(1);
  }
}

// Run the migration
migrateToTenant()
  .then(() => {
    console.log("\n✨ All done!");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n💥 Fatal error:", error);
    process.exit(1);
  });
