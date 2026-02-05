import { db, schema } from "./db/db";
import dotenv from "dotenv";

dotenv.config();

async function resetData() {
  console.log("\n=== POS Data Reset ===\n");
  console.log("This will DELETE all products and orders data.\n");

  // Count records before deletion
  const [productCount, orderCount, orderItemCount, inventoryCount] = await Promise.all([
    db.select().from(schema.products).then(r => r.length),
    db.select().from(schema.orders).then(r => r.length),
    db.select().from(schema.orderItems).then(r => r.length),
    db.select().from(schema.inventoryMovements).then(r => r.length),
  ]);

  console.log("Current data count:");
  console.log(`  - Products: ${productCount}`);
  console.log(`  - Orders: ${orderCount}`);
  console.log(`  - Order Items: ${orderItemCount}`);
  console.log(`  - Inventory Movements: ${inventoryCount}`);

  if (productCount === 0 && orderCount === 0 && orderItemCount === 0 && inventoryCount === 0) {
    console.log("\nNo data to delete. Database is already clean.\n");
    process.exit(0);
  }

  console.log("\nTables to be CLEARED:");
  console.log("  - inventory_movements");
  console.log("  - order_items");
  console.log("  - orders");
  console.log("  - products");

  console.log("\nTables to be PRESERVED:");
  console.log("  - users (user accounts)");
  console.log("  - user_counter (member code counter)");
  console.log("  - order_counter (order ID counter)");
  console.log("  - session (active sessions)");
  console.log("  - activity_logs (audit trail)");

  // Check for --force flag
  const forceFlag = process.argv.includes("--force") || process.argv.includes("-f");

  if (!forceFlag) {
    console.log("\nType 'yes' to confirm deletion: ");
    const readline = await import("readline");
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    const answer = await new Promise<string>((resolve) => {
      rl.question("", (ans) => {
        rl.close();
        resolve(ans.trim());
      });
    });

    if (answer.toLowerCase() !== "yes") {
      console.log("\nOperation cancelled.\n");
      process.exit(0);
    }
  }

  console.log("\nDeleting data...\n");

  try {
    // Delete in correct order to respect foreign key constraints
    // 1. Delete inventory movements first (references products)
    const deletedInventory = await db.delete(schema.inventoryMovements);
    console.log(`Deleted inventory_movements`);

    // 2. Delete order items (references orders and products)
    const deletedOrderItems = await db.delete(schema.orderItems);
    console.log(`Deleted order_items`);

    // 3. Delete orders
    const deletedOrders = await db.delete(schema.orders);
    console.log(`Deleted orders`);

    // 4. Delete products last
    const deletedProducts = await db.delete(schema.products);
    console.log(`Deleted products`);

    console.log("\n=== Data reset completed successfully! ===\n");
    process.exit(0);
  } catch (error) {
    console.error("\nError during data reset:", error);
    process.exit(1);
  }
}

resetData();
