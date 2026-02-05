/**
 * Store-Tenant Linkage Diagnostic Script
 *
 * This script checks the relationship between stores and tenants
 * to identify why stores might not be showing up in the admin panel.
 *
 * Usage: npx tsx server/diagnose-stores.ts
 */

import { db } from "./db/db";
import { stores, tenants, users } from "./db/schema";
import { sql, eq, isNull, count } from "drizzle-orm";

async function diagnoseStoreTenantLinks() {
  console.log("=".repeat(60));
  console.log("Store-Tenant Linkage Diagnostic");
  console.log("=".repeat(60));

  // 1. Total stores
  const totalStoresResult = await db.select({ count: count() }).from(stores);
  const totalStores = totalStoresResult[0]?.count || 0;
  console.log(`\n📊 Total stores in database: ${totalStores}`);

  // 2. Stores with NULL tenant_id
  const storesWithNullTenant = await db.select().from(stores).where(isNull(stores.tenantId));
  console.log(`\n⚠️  Stores with NULL tenant_id: ${storesWithNullTenant.length}`);
  if (storesWithNullTenant.length > 0) {
    console.log("   Stores without tenant_id:");
    for (const store of storesWithNullTenant) {
      console.log(`     - ${store.name} (${store.id})`);
    }
  }

  // 3. Get all tenant IDs for validation
  const allTenants = await db.select({
    id: tenants.id,
    name: tenants.name
  }).from(tenants);
  console.log(`\n🏢 Total tenants in database: ${allTenants.length}`);

  // 4. Check each store's tenant_id
  const allStores = await db.select().from(stores);
  const invalidTenantStores: Array<{ store: typeof allStores[0]; reason: string }> = [];

  for (const store of allStores) {
    if (!store.tenantId) {
      invalidTenantStores.push({ store, reason: "NULL tenant_id" });
      continue;
    }

    const matchingTenant = allTenants.find(t => t.id === store.tenantId);
    if (!matchingTenant) {
      invalidTenantStores.push({ store, reason: `Invalid tenant_id: ${store.tenantId}` });
    }
  }

  console.log(`\n🔴 Stores with invalid tenant linkage: ${invalidTenantStores.length}`);
  if (invalidTenantStores.length > 0) {
    console.log("   Invalid stores:");
    for (const { store, reason } of invalidTenantStores) {
      console.log(`     - ${store.name} (${store.id}): ${reason}`);
    }
  }

  // 5. Stores per tenant (correctly linked)
  console.log(`\n✅ Stores per tenant (correctly linked):`);
  let hasValidLinks = false;
  for (const tenant of allTenants) {
    const tenantStores = await db.select()
      .from(stores)
      .where(eq(stores.tenantId, tenant.id));

    if (tenantStores.length > 0) {
      hasValidLinks = true;
      console.log(`   - ${tenant.name} (${tenant.id}): ${tenantStores.length} store(s)`);
      for (const store of tenantStores) {
        console.log(`       └─ ${store.name} (${store.id})`);
      }
    }
  }

  if (!hasValidLinks) {
    console.log("   (none)");
  }

  // 6. Check users table to find potential tenant associations
  console.log(`\n👤 User-store associations (for finding orphaned store tenants):`);
  for (const store of allStores) {
    if (!store.tenantId || invalidTenantStores.find(s => s.store.id === store.id)) {
      // Find users with this storeId
      const usersWithStore = await db.select()
        .from(users)
        .where(sql`${users.storeId} = ${store.id} OR ${users.assignedStores} @> ARRAY[${store.id}]::text[]`);

      if (usersWithStore.length > 0) {
        console.log(`   Store "${store.name}" (${store.id}):`);
        for (const user of usersWithStore) {
          console.log(`     └─ User: ${user.username} (tenant_id: ${user.tenantId || 'NULL'})`);
        }
      }
    }
  }

  // Summary
  console.log("\n" + "=".repeat(60));
  console.log("SUMMARY:");
  console.log("=".repeat(60));

  const validLinks = totalStores - invalidTenantStores.length;
  console.log(`✅ Valid store-tenant links: ${validLinks}/${totalStores}`);
  console.log(`❌ Invalid store-tenant links: ${invalidTenantStores.length}/${totalStores}`);

  if (invalidTenantStores.length === 0 && totalStores > 0) {
    console.log("\n✅ All stores are correctly linked to tenants!");
    console.log("   If stores still don't show, check the API response or frontend.");
  } else if (invalidTenantStores.length > 0) {
    console.log("\n⚠️  Action required: Run fix-store-tenant-links.ts to fix broken links.");
  }

  if (totalStores === 0) {
    console.log("\n⚠️  No stores found in database. Stores need to be created first.");
  }

  console.log("=".repeat(60));
}

diagnoseStoreTenantLinks()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n💥 Error:", error);
    process.exit(1);
  });
