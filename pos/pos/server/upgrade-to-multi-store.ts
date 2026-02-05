/**
 * Upgrade Script: Single-Store → Multi-Store
 *
 * This script upgrades a single-store tenant to multi-store.
 * It changes the tenant type and enables the store selector UI.
 *
 * Usage: npx tsx server/upgrade-to-multi-store.ts <tenant-id>
 */

import { db } from "./db/db";
import { tenants, stores, users } from "./db/schema";
import { eq } from "drizzle-orm";

async function upgradeToMultiStore(tenantId: string) {
  console.log("=".repeat(60));
  console.log("Single-Store → Multi-Store Upgrade Script");
  console.log("=".repeat(60));
  console.log(`\n📦 Upgrading tenant: ${tenantId}`);

  try {
    // Get the tenant
    const tenantList = await db.select().from(tenants).where(eq(tenants.id, tenantId));
    if (tenantList.length === 0) {
      console.error(`\n❌ Tenant not found: ${tenantId}`);
      process.exit(1);
    }
    const tenant = tenantList[0];

    // Check if already multi-store
    if (tenant.type === "multi_store") {
      console.log("\n⚠️  This tenant is already multi-store!");
      console.log("No changes needed.");
      return;
    }

    console.log(`\nCurrent type: ${tenant.type}`);
    console.log(`Current maxStores: ${tenant.maxStores}`);

    // Confirm upgrade
    console.log("\n⚠️  This will:");
    console.log("  - Change tenant type to 'multi_store'");
    console.log("  - Update maxStores limit");
    console.log("  - Enable store selector UI for all users");
    console.log("\n⚠️  This action CANNOT be undone!");

    // In production, you might want to add a confirmation prompt

    // ============================================================================
    // STEP 1: Update tenant type
    // ============================================================================
    console.log("\n📦 STEP 1: Updating tenant type...");
    await db
      .update(tenants)
      .set({
        type: "multi_store",
        maxStores: -1, // Unlimited stores
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, tenantId));
    console.log(`✅ Updated tenant to multi-store`);

    // ============================================================================
    // STEP 2: Ensure all users have assignedStores set
    // ============================================================================
    console.log("\n👤 STEP 2: Updating user store assignments...");
    const storeId = `STORE-${tenantId.substring(0, 8)}`; // Default store for existing users

    // Update users who don't have assignedStores set
    await db
      .update(users)
      .set({ assignedStores: [storeId] })
      .where(eq(users.tenantId, tenantId));
    console.log(`✅ Updated user store assignments`);

    // ============================================================================
    // Summary
    // ============================================================================
    console.log("\n" + "=".repeat(60));
    console.log("✅ UPGRADE COMPLETED SUCCESSFULLY!");
    console.log("=".repeat(60));
    console.log(`\nTenant ${tenantId} is now multi-store!`);
    console.log(`\nNext steps:`);
    console.log(`  1. Create additional stores using the Admin Portal`);
    console.log(`  2. Assign users to specific stores`);
    console.log(`  3. Users will see store selector in the UI`);
    console.log("=".repeat(60));

  } catch (error) {
    console.error("\n❌ UPGRADE FAILED!");
    console.error(error);
    process.exit(1);
  }
}

// Get tenant ID from command line
const tenantId = process.argv[2];

if (!tenantId) {
  console.error("Usage: npx tsx server/upgrade-to-multi-store.ts <tenant-id>");
  console.error("\nTo find your tenant ID, run:");
  console.error("  psql -d pospip -c 'SELECT id, name FROM tenants;'");
  process.exit(1);
}

// Run the upgrade
upgradeToMultiStore(tenantId)
  .then(() => {
    console.log("\n✨ All done!");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n💥 Fatal error:", error);
    process.exit(1);
  });
