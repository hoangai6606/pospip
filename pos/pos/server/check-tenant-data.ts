/**
 * Diagnostic script to check tenant data consistency
 *
 * Usage: npx tsx server/check-tenant-data.ts
 */

import { db } from "./db/db";
import {
  products,
  orders,
  users,
  tenants,
  orderItems,
} from "./db/schema";
import { eq, sql, isNull, and } from "drizzle-orm";

async function checkTenantData() {
  console.log("=".repeat(60));
  console.log("Tenant Data Consistency Check");
  console.log("=".repeat(60));

  // Check tenants
  console.log("\n📦 Checking tenants...");
  const allTenants = await db.select().from(tenants);
  console.log(`Found ${allTenants.length} tenant(s):`);
  allTenants.forEach((t) => {
    console.log(`  - ${t.name} (${t.id}): ${t.type}, ${t.status}`);
  });

  if (allTenants.length === 0) {
    console.log("\n❌ NO TENANTS FOUND! Need to run migration first.");
    return;
  }

  const defaultTenantId = allTenants[0].id;

  // Check users
  console.log("\n👤 Checking users...");
  const usersWithoutTenant = await db
    .select()
    .from(users)
    .where(isNull(users.tenantId));
  console.log(`  - Users WITHOUT tenant_id: ${usersWithoutTenant.length}`);

  const usersWithTenant = await db
    .select()
    .from(users)
    .where(sql`${users.tenantId} IS NOT NULL`);
  console.log(`  - Users WITH tenant_id: ${usersWithTenant.length}`);

  // Check products
  console.log("\n📦 Checking products...");
  const productsWithoutTenant = await db
    .select()
    .from(products)
    .where(isNull(products.tenantId));
  console.log(`  - Products WITHOUT tenant_id: ${productsWithoutTenant.length}`);
  if (productsWithoutTenant.length > 0) {
    console.log("    First 5 products without tenant:");
    productsWithoutTenant.slice(0, 5).forEach((p) => {
      console.log(`      - ${p.name} (SKU: ${p.sku || 'N/A'}, ID: ${p.id})`);
    });
  }

  const productsWithTenant = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(products)
    .where(sql`${products.tenantId} IS NOT NULL`);
  console.log(`  - Products WITH tenant_id: ${productsWithTenant[0].count}`);

  // Check orders
  console.log("\n🛒 Checking orders...");
  const ordersWithoutTenant = await db
    .select()
    .from(orders)
    .where(isNull(orders.tenantId));
  console.log(`  - Orders WITHOUT tenant_id: ${ordersWithoutTenant.length}`);

  const ordersWithTenant = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(orders)
    .where(sql`${orders.tenantId} IS NOT NULL`);
  console.log(`  - Orders WITH tenant_id: ${ordersWithTenant[0].count}`);

  // Check order items
  console.log("\n📋 Checking order_items...");
  const orderItemsCount = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(orderItems);
  console.log(`  - Total order_items: ${orderItemsCount[0].count}`);

  // Check if there are products referenced in order_items that don't have tenant_id
  console.log("\n🔍 Checking product-tenant consistency...");
  const orphanedProducts = await db
    .select({
      productId: products.id,
      productName: products.name,
      productSku: products.sku,
      productTenantId: products.tenantId,
      orderTenantId: orders.tenantId,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .innerJoin(products, eq(orderItems.productId, products.id))
    .where(isNull(products.tenantId))
    .limit(10);

  if (orphanedProducts.length > 0) {
    console.log(`  ⚠️  Found ${orphanedProducts.length} products referenced in orders WITHOUT tenant_id:`);
    orphanedProducts.forEach((p) => {
      console.log(`      - ${p.productName} (Product tenant: ${p.productTenantId}, Order tenant: ${p.orderTenantId})`);
    });
  } else {
    console.log(`  ✅ All products in orders have tenant_id`);
  }

  // Summary
  console.log("\n" + "=".repeat(60));
  console.log("SUMMARY");
  console.log("=".repeat(60));

  const issues = [];
  if (productsWithoutTenant.length > 0) {
    issues.push(`${productsWithoutTenant.length} products without tenant_id`);
  }
  if (ordersWithoutTenant.length > 0) {
    issues.push(`${ordersWithoutTenant.length} orders without tenant_id`);
  }
  if (usersWithoutTenant.length > 0) {
    issues.push(`${usersWithoutTenant.length} users without tenant_id`);
  }

  if (issues.length === 0) {
    console.log("✅ No tenant data issues found!");
  } else {
    console.log("❌ ISSUES FOUND:");
    issues.forEach((issue) => console.log(`  - ${issue}`));
    console.log("\n💡 Need to run data migration to fix these issues.");
  }

  console.log("=".repeat(60));
}

checkTenantData()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n💥 Error:", error);
    process.exit(1);
  });
