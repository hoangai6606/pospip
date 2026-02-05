import 'dotenv/config';
import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL!);

async function debug() {
  // Count movements
  const movCount = await sql`SELECT COUNT(*) as c FROM inventory_movements`;
  console.log("Total inventory_movements:", movCount[0].c);
  
  // Test the EXACT query from routes.ts
  console.log("\nTesting API query...");
  const result = await sql`
    SELECT p.id, p.sku, 
      COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = p.id::text), 0) as calculated_stock
    FROM products p
    LIMIT 5
  `;
  
  console.log("Results:");
  for (const r of result) {
    console.log(`  ${r.sku}: stock=${r.calculated_stock}`);
  }
  
  await sql.end();
}

debug().catch(console.error);
