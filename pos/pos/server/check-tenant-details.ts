/**
 * Detailed tenant-product diagnostic script
 *
 * Usage: npx tsx server/check-tenant-details.ts
 */

import { db } from "./db/db";
import {
  products,
  orders,
  users,
  tenants,
} from "./db/schema";
import { sql } from "drizzle-orm";

async function checkTenantDetails() {
  console.log("=".repeat(60));
  console.log("Detailed Tenant-Product Analysis");
  console.log("=".repeat(60));

  // Get all tenants with their products count
  console.log("\n📦 Products per tenant:");
  const productsByTenant = await db
    .select({
      tenantId: products.tenantId,
      count: sql<number>`count(*)::int`,
    })
    .from(products)
    .groupBy(products.tenantId);

  for (const pbt of productsByTenant) {
    const tenant = await db
      .select()
      .from(tenants)
      .where(sql`id = ${pbt.tenantId}`)
      .limit(1);

    const tenantName = tenant.length > 0 ? tenant[0].name : "UNKNOWN";
    console.log(`  - ${tenantName} (${pbt.tenantId}): ${pbt.count} products`);
  }

  // Get all tenants with their orders count
  console.log("\n🛒 Orders per tenant:");
  const ordersByTenant = await db
    .select({
      tenantId: orders.tenantId,
      count: sql<number>`count(*)::int`,
    })
    .from(orders)
    .groupBy(orders.tenantId);

  for (const obt of ordersByTenant) {
    const tenant = await db
      .select()
      .from(tenants)
      .where(sql`id = ${obt.tenantId}`)
      .limit(1);

    const tenantName = tenant.length > 0 ? tenant[0].name : "UNKNOWN";
    console.log(`  - ${tenantName} (${obt.tenantId}): ${obt.count} orders`);
  }

  // Get all users with their tenant
  console.log("\n👤 Users per tenant:");
  const allUsers = await db
    .select({
      id: users.id,
      username: users.username,
      role: users.role,
      tenantId: users.tenantId,
      isSuperAdmin: users.isSuperAdmin,
    })
    .from(users);

  for (const user of allUsers) {
    const tenantName = user.tenantId
      ? (await db.select().from(tenants).where(sql`id = ${user.tenantId}`).limit(1))[0]?.name || "UNKNOWN"
      : "None (Super Admin)";
    console.log(`  - ${user.username} (${user.role}): tenant = ${tenantName}, isSuperAdmin = ${user.isSuperAdmin}`);
  }

  // Check if there are products with NULL tenant
  console.log("\n🔍 Products with NULL tenant_id:");
  const nullTenantProducts = await db
    .select()
    .from(products)
    .where(sql`tenant_id IS NULL`)
    .limit(5);
  console.log(`  Found: ${nullTenantProducts.length} products`);

  console.log("\n" + "=".repeat(60));
}

checkTenantDetails()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n💥 Error:", error);
    process.exit(1);
  });
