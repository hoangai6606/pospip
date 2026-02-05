/**
 * Store assignment diagnostic script
 *
 * Usage: npx tsx server/check-store-data.ts
 */

import { db } from "./db/db";
import {
  products,
  orders,
  users,
  tenants,
  stores,
} from "./db/schema";
import { sql } from "drizzle-orm";

async function checkStoreData() {
  console.log("=".repeat(60));
  console.log("Store Assignment Analysis");
  console.log("=".repeat(60));

  // Get all stores
  console.log("\n🏪 All stores:");
  const allStores = await db.select().from(stores);
  for (const store of allStores) {
    const tenant = await db
      .select()
      .from(tenants)
      .where(sql`id = ${store.tenantId}`)
      .limit(1);
    const tenantName = tenant.length > 0 ? tenant[0].name : "UNKNOWN";
    console.log(`  - ${store.name} (${store.id}): tenant = ${tenantName}, active = ${store.isActive}`);
  }

  // Get products per store
  console.log("\n📦 Products per store:");
  const productsByStore = await db
    .select({
      storeId: products.storeId,
      count: sql<number>`count(*)::int`,
    })
    .from(products)
    .groupBy(products.storeId);

  for (const pbs of productsByStore) {
    const store = await db
      .select()
      .from(stores)
      .where(sql`id = ${pbs.storeId}`)
      .limit(1);

    const storeName = store.length > 0 ? store[0].name : "NULL";
    console.log(`  - ${storeName} (${pbs.storeId}): ${pbs.count} products`);
  }

  // Get orders per store
  console.log("\n🛒 Orders per store:");
  const ordersByStore = await db
    .select({
      storeId: orders.storeId,
      count: sql<number>`count(*)::int`,
    })
    .from(orders)
    .groupBy(orders.storeId);

  for (const obs of ordersByStore) {
    const store = await db
      .select()
      .from(stores)
      .where(sql`id = ${obs.storeId}`)
      .limit(1);

    const storeName = store.length > 0 ? store[0].name : "NULL";
    console.log(`  - ${storeName} (${obs.storeId}): ${obs.count} orders`);
  }

  // Get users with their store assignments
  console.log("\n👤 Users with store assignments:");
  const allUsers = await db
    .select({
      id: users.id,
      username: users.username,
      role: users.role,
      tenantId: users.tenantId,
      storeId: users.storeId,
      assignedStores: users.assignedStores,
    })
    .from(users);

  for (const user of allUsers) {
    const tenantName = user.tenantId
      ? (await db.select().from(tenants).where(sql`id = ${user.tenantId}`).limit(1))[0]?.name || "UNKNOWN"
      : "None";

    if (user.storeId) {
      const store = await db
        .select()
        .from(stores)
        .where(sql`id = ${user.storeId}`)
        .limit(1);
      const storeName = store.length > 0 ? store[0].name : "UNKNOWN";
      console.log(`  - ${user.username}: tenant = ${tenantName}, storeId = ${user.storeId} (${storeName})`);
    } else {
      console.log(`  - ${user.username}: tenant = ${tenantName}, storeId = NULL`);
    }

    if (user.assignedStores && Array.isArray(user.assignedStores) && user.assignedStores.length > 0) {
      console.log(`    assignedStores: [${user.assignedStores.join(", ")}]`);
    }
  }

  console.log("\n" + "=".repeat(60));
}

checkStoreData()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n💥 Error:", error);
    process.exit(1);
  });
