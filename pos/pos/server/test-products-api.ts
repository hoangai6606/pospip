/**
 * Test Products API with authentication
 * Simulates frontend API calls to debug the issue
 */

import bcrypt from "bcrypt";
import { db, sqlClient } from "./db/db";
import { users, products, orders, tenants } from "./db/schema";
import { eq, sql, and } from "drizzle-orm";

async function testProductsAPI() {
  console.log("=".repeat(60));
  console.log("Testing Products API Simulation");
  console.log("=".repeat(60));

  // Get user "pospiphad"
  console.log("\n1️⃣ Fetching user 'pospiphad'...");
  const userResult = await db
    .select()
    .from(users)
    .where(eq(users.username, "pospiphad"))
    .limit(1);

  if (!userResult.length) {
    console.log("❌ User not found!");
    return;
  }

  const user = userResult[0];
  console.log(`✅ User found: ${user.username}`);
  console.log(`   tenantId: ${user.tenantId}`);
  console.log(`   storeId: ${user.storeId}`);
  console.log(`   isSuperAdmin: ${user.isSuperAdmin}`);
  console.log(`   role: ${user.role}`);

  // Simulate tenant middleware behavior
  const tenantId = user.tenantId;
  const isSuperAdmin = user.isSuperAdmin;

  console.log("\n2️⃣ Simulating tenant filter...");
  const tenantFilter = isSuperAdmin ? null : tenantId;
  console.log(`   tenantFilter: ${tenantFilter}`);
  console.log(`   isSuperAdmin: ${isSuperAdmin}`);

  // Test Products query (same as API)
  console.log("\n3️⃣ Testing Products query (like GET /api/products)...");
  try {
    let allProducts;
    if (tenantFilter) {
      allProducts = await sqlClient`
        SELECT
          p.id,
          p.sku,
          p.name,
          p.category,
          p.unit,
          p.barcode,
          p.cost_price as "costPrice",
          p.sell_price as "sellPrice",
          p.stock_warning as "stockWarning",
          p.status,
          p.expiry_date as "expiryDate",
          p.expiry_warning as "expiryWarning",
          p.supplier,
          p.lot_number as "lotNumber",
          p.image_url as "imageUrl",
          p.created_at as "createdAt",
          COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = p.id::text), 0) as "currentStock"
        FROM products p
        WHERE p.tenant_id = ${tenantFilter}
        ORDER BY
          CASE WHEN COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = p.id::text), 0) > 0 THEN 0 ELSE 1 END ASC,
          p.created_at DESC
        LIMIT 50
      `;
    } else {
      allProducts = await sqlClient`
        SELECT
          p.id,
          p.sku,
          p.name,
          p.category,
          p.unit,
          p.barcode,
          p.cost_price as "costPrice",
          p.sell_price as "sellPrice",
          p.stock_warning as "stockWarning",
          p.status,
          p.expiry_date as "expiryDate",
          p.expiry_warning as "expiryWarning",
          p.supplier,
          p.lot_number as "lotNumber",
          p.image_url as "imageUrl",
          p.created_at as "createdAt",
          COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = p.id::text), 0) as "currentStock"
        FROM products p
        ORDER BY
          CASE WHEN COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = p.id::text), 0) > 0 THEN 0 ELSE 1 END ASC,
          p.created_at DESC
        LIMIT 50
      `;
    }

    console.log(`   ✅ Found ${allProducts.length} products`);
    if (allProducts.length > 0) {
      console.log(`   First 3 products:`);
      allProducts.slice(0, 3).forEach((p: any) => {
        console.log(`     - ${p.name} (SKU: ${p.sku}, tenant_id: ${p.tenant_id || 'NULL'})`);
      });
    } else {
      console.log(`   ⚠️  No products found!`);
    }
  } catch (error: any) {
    console.log(`   ❌ Error: ${error.message}`);
  }

  // Test Orders query (same as API)
  console.log("\n4️⃣ Testing Orders query (like GET /api/orders)...");
  try {
    const whereClause = tenantFilter
      ? sql`status != 'cancelled' AND tenant_id = ${tenantFilter}`
      : sql`status != 'cancelled'`;

    const allOrders = await db
      .select()
      .from(orders)
      .where(whereClause);

    console.log(`   ✅ Found ${allOrders.length} orders`);
    if (allOrders.length > 0) {
      console.log(`   First 3 orders:`);
      allOrders.slice(0, 3).forEach((o) => {
        console.log(`     - Order ${o.id} (tenant_id: ${o.tenantId || 'NULL'}, status: ${o.status})`);
      });
    } else {
      console.log(`   ⚠️  No orders found!`);
    }
  } catch (error: any) {
    console.log(`   ❌ Error: ${error.message}`);
  }

  // Direct check: How many products without tenantId?
  console.log("\n5️⃣ Direct check: Products without tenant_id...");
  const productsWithoutTenant = await sql`
    SELECT COUNT(*) as count FROM products WHERE tenant_id IS NULL
  `;
  console.log(`   Products with tenant_id = NULL: ${productsWithoutTenant[0].count}`);

  // Direct check: Products with user's tenantId
  console.log("\n6️⃣ Direct check: Products with user's tenant_id...");
  const productsWithUserTenant = await sql`
    SELECT COUNT(*) as count FROM products WHERE tenant_id = ${tenantFilter}
  `;
  console.log(`   Products with tenant_id = ${tenantFilter}: ${productsWithUserTenant[0].count}`);

  console.log("\n" + "=".repeat(60));
  console.log("CONCLUSION:");
  console.log("=".repeat(60));

  if (allOrders && allOrders.length > 0) {
    console.log(`✅ Orders query works: ${allOrders.length} orders found`);
  } else {
    console.log(`❌ Orders query failed or returned no results`);
  }

  // Direct count query
  const productsCountResult = await sqlClient`
    SELECT COUNT(*) as count FROM products WHERE tenant_id = ${tenantFilter}
  `;
  console.log(`\n📊 Direct count query result:`, JSON.stringify(productsCountResult));

  if (productsCountResult && productsCountResult[0] && productsCountResult[0].count > 0) {
    console.log(`✅ Products SHOULD be visible: ${productsCountResult[0].count} products exist`);
    console.log(`   If frontend shows no products, the issue is in the SQL query format!`);
  } else {
    console.log(`❌ No products with this tenant_id - data issue!`);
  }

  console.log("=".repeat(60));
}

testProductsAPI()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n💥 Error:", error);
    process.exit(1);
  });
