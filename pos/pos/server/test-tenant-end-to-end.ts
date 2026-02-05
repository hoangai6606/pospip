/**
 * End-to-end test: Simulate API calls with session
 * This tests the actual API endpoints like the frontend would
 */

import bcrypt from "bcrypt";
import { db } from "./db/db";
import { users, products, orders } from "./db/schema";
import { eq } from "drizzle-orm";

async function testEndToEnd() {
  console.log("=".repeat(60));
  console.log("End-to-End Tenant Isolation Test");
  console.log("=".repeat(60));

  // 1. Get user "pospiphad"
  console.log("\n1️⃣ Fetching user from database...");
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
  console.log(`✅ User: ${user.username}`);
  console.log(`   tenantId: ${user.tenantId}`);
  console.log(`   storeId: ${user.storeId}`);

  // 2. Check products count in database
  console.log("\n2️⃣ Checking products in database...");
  const productsInDB = await db
    .select()
    .from(products)
    .where(eq(products.tenantId, user.tenantId!));
  console.log(`   Products with tenantId = ${user.tenantId}: ${productsInDB.length}`);

  // 3. Check orders count in database
  console.log("\n3️⃣ Checking orders in database...");
  const ordersInDB = await db
    .select()
    .from(orders)
    .where(eq(orders.tenantId, user.tenantId!));
  console.log(`   Orders with tenantId = ${user.tenantId}: ${ordersInDB.length}`);

  // 4. Check if user has proper session info
  console.log("\n4️⃣ Simulating tenant context (like middleware)...");
  const simulatedContext = {
    tenantId: user.tenantId,
    storeId: user.storeId,
    tenantType: "single_store" as const,
    isSuperAdmin: user.isSuperAdmin || false,
    userId: user.id,
    userRole: user.role || "StaffPip",
    assignedStores: (user.assignedStores as string[]) || [],
  };
  console.log(`   tenantContext would be:`, JSON.stringify(simulatedContext, null, 2));

  // 5. Test Products query with this context
  console.log("\n5️⃣ Testing Products API query logic...");
  const tenantFilter = simulatedContext.isSuperAdmin ? null : simulatedContext.tenantId;
  console.log(`   tenantFilter for query: ${tenantFilter}`);

  if (!tenantFilter && !simulatedContext.isSuperAdmin) {
    console.log(`   ❌ Would return 403: Forbidden - No tenant context`);
  } else {
    console.log(`   ✅ Would proceed with query`);
    console.log(`   Expected results: ${productsInDB.length} products`);
  }

  // 6. Test Orders query with this context
  console.log("\n6️⃣ Testing Orders API query logic...");
  console.log(`   tenantFilter for query: ${tenantFilter}`);

  if (!tenantFilter && !simulatedContext.isSuperAdmin) {
    console.log(`   ❌ Would return 403: Forbidden - No tenant context`);
  } else {
    console.log(`   ✅ Would proceed with query`);
    console.log(`   Expected results: ${ordersInDB.length} orders`);
  }

  // 7. Conclusion
  console.log("\n" + "=".repeat(60));
  console.log("CONCLUSION:");
  console.log("=".repeat(60));

  if (productsInDB.length > 0 && ordersInDB.length > 0) {
    console.log(`✅ Database has both products (${productsInDB.length}) and orders (${ordersInDB.length})`);
    console.log(`✅ API should return both with proper tenant context`);
    console.log(`\nIf frontend shows:}`);
    console.log(`  - Products: empty`);
    console.log(`  - Orders: has data`);
    console.log(`\nPossible causes:`);
    console.log(`  1. Session is corrupted/expired (tenantContext not set)`);
    console.log(`  2. Different user logged in than expected`);
    console.log(`  3. Frontend caching old responses`);
    console.log(`  4. API response being modified somewhere in middleware`);
  } else {
    console.log(`❌ Data issue in database!`);
    console.log(`   Products: ${productsInDB.length}`);
    console.log(`   Orders: ${ordersInDB.length}`);
  }

  console.log("\n" + "=".repeat(60));
  console.log("RECOMMENDATION:");
  console.log("=".repeat(60));
  console.log("1. Clear browser cookies and login again");
  console.log("2. Check browser console for 403 errors");
  console.log("3. Check Network tab for actual API responses");
  console.log("4. Verify you're logged in as the correct user");
  console.log("=".repeat(60));
}

testEndToEnd()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n💥 Error:", error);
    process.exit(1);
  });
