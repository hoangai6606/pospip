import { db, sqlClient } from "./db/db";
import { orders, orderItems, orderCounter } from "./db/schema";
import { eq, sql } from "drizzle-orm";
import { randomUUID } from "crypto";

async function testOrder() {
  try {
    console.log("=== Checking Order Counter ===");
    const counters = await db.select().from(orderCounter);
    console.log("Counter values:", counters);

    // Ensure counter exists
    if (counters.length === 0) {
      console.log("No counter found, creating...");
      await db.insert(orderCounter).values({ id: 1, counter: 0 });
    }

    // Get current counter
    const counterData = await db.select().from(orderCounter).where(eq(orderCounter.id, 1));
    console.log("Current counter:", counterData);

    // Increment counter
    const updatedCounter = await db
      .update(orderCounter)
      .set({ counter: sql`${orderCounter.counter} + 1` })
      .where(eq(orderCounter.id, 1))
      .returning();

    const orderNumber = updatedCounter[0].counter;
    const orderId = `Pospip${orderNumber}`;
    console.log("New order ID:", orderId);

    // Create a test order
    console.log("\n=== Creating Test Order ===");

    await sqlClient.begin(async (sql) => {
      // Insert order
      await sql`INSERT INTO orders (id, customer_name, payment_method, subtotal, tax, total, status, created_at)
        VALUES (${orderId}, ${"Test Customer"}, ${"cash"}, ${100000}, ${0}, ${100000}, 'completed', NOW())`;

      console.log("Order inserted:", orderId);

      // Insert order items with subtotal
      const testItemId = randomUUID();
      const itemPrice = 50000;
      const itemQty = 2;
      const itemSubtotal = itemPrice * itemQty;
      await sql`INSERT INTO order_items (id, order_id, product_id, product_name, quantity, price, subtotal, unit, product_sku)
        VALUES (${testItemId}, ${orderId}, ${randomUUID()}, ${"Test Product"}, ${itemQty}, ${itemPrice}, ${itemSubtotal}, ${"cái"}, ${"TEST001"})`;

      console.log("Order item inserted:", testItemId);
    });

    console.log("\n=== Verifying Order ===");

    const allOrders = await db.select().from(orders);
    console.log("Total orders:", allOrders.length);
    for (const order of allOrders) {
      console.log(`- ${order.id}: ${order.customerName} - ${order.total}`);
    }

    const allItems = await db.select().from(orderItems);
    console.log("Total order items:", allItems.length);
    for (const item of allItems) {
      console.log(`- ${item.productName} x${item.quantity}`);
    }

    await sqlClient.end();
  } catch (error) {
    console.error("Error:", error);
    await sqlClient.end();
    process.exit(1);
  }
}

testOrder();
