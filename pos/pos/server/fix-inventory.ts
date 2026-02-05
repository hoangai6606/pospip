import { db } from "./db/db";
import { inventoryMovements, products } from "./db/schema";
import { sql } from "drizzle-orm";

async function fixInventoryMovements() {
  try {
    console.log("=== Fixing inventory_movements table ===");
    
    // Delete all existing inventory movements (they have wrong product_id format)
    console.log("Deleting all inventory movements with wrong format...");
    await db.delete(inventoryMovements);
    console.log("Deleted all inventory movements.");
    
    // Get all products with currentStock > 0
    console.log("\nCreating new inventory movements for products with stock...");
    const prods = await db.select({
      id: products.id,
      sku: products.sku,
      currentStock: products.currentStock,
    }).from(products);
    
    let created = 0;
    for (const p of prods) {
      if (p.currentStock && p.currentStock > 0) {
        await db.insert(inventoryMovements).values({
          id: `INV-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          productId: p.id,  // Now correctly using text product ID
          type: "IN",
          quantity: p.currentStock,
          notes: "Tồn kho ban đầu (fix)",
        });
        created++;
        console.log(`Created movement for ${p.sku}: +${p.currentStock}`);
      }
    }
    
    console.log(`\n=== Done! Created ${created} inventory movements ===`);
  } catch (error: any) {
    console.error("Error:", error.message);
  }
  process.exit(0);
}

fixInventoryMovements();
