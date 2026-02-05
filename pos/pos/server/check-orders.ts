import { db, sqlClient } from "./db/db";
import { orders, orderItems } from "./db/schema";
import { eq } from "drizzle-orm";

async function checkOrders() {
  try {
    console.log("=== Checking Orders ===");

    // Get all orders
    const allOrders = await db.select().from(orders);
    console.log(`Total orders in database: ${allOrders.length}`);

    for (const order of allOrders) {
      console.log(`\nOrder ID: ${order.id}`);
      console.log(`  Customer: ${order.customerName}`);
      console.log(`  Payment: ${order.paymentMethod}`);
      console.log(`  Total: ${order.total}`);
      console.log(`  Created: ${order.createdAt}`);

      // Get items for this order
      const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
      console.log(`  Items count: ${items.length}`);

      for (const item of items) {
        console.log(`    - ${item.productName} (${item.productSku}) x${item.quantity} = ${item.price * item.quantity}`);
      }
    }

    if (allOrders.length === 0) {
      console.log("\nNo orders found in database!");
    }

    await sqlClient.end();
  } catch (error) {
    console.error("Error checking orders:", error);
    process.exit(1);
  }
}

checkOrders();
