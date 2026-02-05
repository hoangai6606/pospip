import 'dotenv/config';
import postgres from 'postgres';

const sql = postgres(process.env.DATABASE_URL!);

async function checkSalesMovements() {
  // Check recent OUT movements (sales)
  const outMovements = await sql`
    SELECT * FROM inventory_movements 
    WHERE type = 'OUT' 
    ORDER BY timestamp DESC 
    LIMIT 10
  `;
  
  console.log("=== Recent OUT (Sales) Movements ===");
  console.log("Total:", outMovements.length);
  
  for (const m of outMovements) {
    console.log(`  ${m.product_id} | qty: ${m.quantity} | ${m.notes}`);
  }
  
  // Check specific SKU
  const sku = '49480849';
  const product = await sql`SELECT id FROM products WHERE sku = ${sku}`;
  
  if (product.length > 0) {
    console.log(`\n=== Movements for SKU ${sku} ===`);
    const movements = await sql`
      SELECT * FROM inventory_movements 
      WHERE product_id = ${product[0].id}
      ORDER BY timestamp DESC
    `;
    
    console.log("Product ID:", product[0].id);
    for (const m of movements) {
      console.log(`  ${m.type} | qty: ${m.quantity} | ${m.notes || 'N/A'}`);
    }
    
    // Calculate total stock
    const stockSum = await sql`
      SELECT COALESCE(SUM(quantity), 0) as total 
      FROM inventory_movements 
      WHERE product_id::text = ${product[0].id}::text
    `;
    console.log("Calculated stock:", stockSum[0].total);
  }
  
  await sql.end();
}

checkSalesMovements().catch(console.error);
