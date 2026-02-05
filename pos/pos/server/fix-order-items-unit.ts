import { db } from "./db/db";
import { orderItems } from "./db/schema";
import { sql } from "drizzle-orm";

async function fixOrderItemsUnit() {
  try {
    console.log("Fixing order_items without unit...");

    // Update all order_items with null unit to "cái"
    const result = await db
      .update(orderItems)
      .set({ unit: "cái" })
      .where(sql`${orderItems.unit} IS NULL OR ${orderItems.unit} = ''`);

    console.log("✓ Fixed order_items unit");
    console.log("Result:", result);
    process.exit(0);
  } catch (error) {
    console.error("Error fixing order_items:", error);
    process.exit(1);
  }
}

fixOrderItemsUnit();
