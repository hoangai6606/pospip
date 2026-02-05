/**
 * Test the exact query used by super-admin API
 */

import { db } from "./db/db";
import { stores, tenants } from "./db/schema";
import { eq, desc, count, sql, or } from "drizzle-orm";

async function testQuery() {
  console.log("Testing the exact query used by /api/super-admin/tenants\n");

  // 1. Get all tenants (like the API does)
  const tenantsList = await db
    .select({
      id: tenants.id,
      name: tenants.name,
    })
    .from(tenants)
    .orderBy(desc(tenants.createdAt));

  console.log(`Found ${tenantsList.length} tenants:`);
  for (const t of tenantsList) {
    console.log(`  - ${t.name} (${t.id})`);
  }

  // 2. Get tenant IDs array
  const tenantIds = tenantsList.map((t) => t.id);
  console.log(`\nTenant IDs array:`, tenantIds);

  // 3. The NEW store count query (fixed)
  console.log("\n--- Store Count Query (FIXED using or()) ---");
  const storeCounts = await db
    .select({
      tenantId: stores.tenantId,
      count: count(),
    })
    .from(stores)
    .where(
      tenantIds.length > 0
        ? or(...tenantIds.map((id) => eq(stores.tenantId, id)))
        : undefined
    )
    .groupBy(stores.tenantId);

  console.log("Store counts result:");
  console.log(storeCounts);

  const storeCountMap = Object.fromEntries(
    storeCounts.map((sc) => [sc.tenantId, sc.count])
  );
  console.log("\nStore count map:");
  console.log(storeCountMap);

  // 4. Alternative: query each tenant individually
  console.log("\n--- Alternative: Individual queries ---");
  for (const tenant of tenantsList) {
    const storesForTenant = await db
      .select({ count: count() })
      .from(stores)
      .where(eq(stores.tenantId, tenant.id));

    console.log(`${tenant.name}: ${storesForTenant[0]?.count || 0} stores`);
  }

  // 5. Full API response simulation
  console.log("\n--- Simulated API Response ---");
  const result = tenantsList.map((tenant) => ({
    id: tenant.id,
    name: tenant.name,
    storeCount: storeCountMap[tenant.id] || 0,
  }));

  console.log(JSON.stringify(result, null, 2));
}

testQuery()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Error:", error);
    process.exit(1);
  });
