import { db } from "./db/db";
import { inventoryMovements, products } from "./db/schema";
import { sql } from "drizzle-orm";

async function setStockForAllProducts(stockValue: number = 3) {
  try {
    console.log(`=== Setting stock to ${stockValue} for all products ===`);
    
    // First, delete all existing inventory movements
    console.log("Clearing old inventory movements...");
    await db.execute(sql`DELETE FROM inventory_movements`);
    
    // Get all products
    const allProducts = await db.select({
      id: products.id,
      sku: products.sku,
      name: products.name,
    }).from(products);
    
    console.log(`Found ${allProducts.length} products`);
    
    // Create inventory movement for each product
    let created = 0;
    for (const p of allProducts) {
      const movementId = `INV-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      await db.insert(inventoryMovements).values({
        id: movementId,
        productId: p.id,
        type: "IN",
        quantity: stockValue,
        notes: "Tồn kho ban đầu",
      });
      created++;
      if (created % 20 === 0) {
        console.log(`Created ${created}/${allProducts.length} movements...`);
      }
    }
    
    console.log(`\n=== Done! Created ${created} inventory movements with qty=${stockValue} ===`);
    
    // Verify by checking a few products
    console.log("\nVerifying stock calculation...");
    const testProducts = await db.select({
      sku: products.sku,
      calculatedStock: sql<number>`COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id = ${products.id}), 0)`,
    }).from(products).limit(3);
    
    for (const p of testProducts) {
      console.log(`  ${p.sku}: ${p.calculatedStock}`);
    }
    
  } catch (error: any) {
    console.error("Error:", error.message);
  }
  process.exit(0);
}

// Set stock to 3 for all products (based on Excel file value)
setStockForAllProducts(3);
