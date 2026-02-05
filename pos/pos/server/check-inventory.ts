import { db } from "./db/db";
import { inventoryMovements, products } from "./db/schema";
import { desc, sql } from "drizzle-orm";

async function checkInventory() {
  try {
    // Check inventory movements count
    const movCount = await db.select({ count: sql<number>`count(*)` }).from(inventoryMovements);
    console.log("Total inventory_movements:", movCount[0].count);

    // Check recent movements
    const movements = await db.select().from(inventoryMovements).orderBy(desc(inventoryMovements.timestamp)).limit(3);
    console.log("\nRecent movements:");
    for (const m of movements) {
      console.log(`  Type:${m.type} Qty:${m.quantity} Notes:${m.notes?.substring(0, 30)}`);
    }

    // Check products currentStock field
    const prods = await db.select({
      sku: products.sku,
      currentStock: products.currentStock,
    }).from(products).limit(3);
    console.log("\nProducts (static currentStock from table):");
    for (const p of prods) {
      console.log(`  ${p.sku}: ${p.currentStock}`);
    }

  } catch (error: any) {
    console.error("Error:", error.message);
  }
  process.exit(0);
}

checkInventory();
