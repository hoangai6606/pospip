import postgres from 'postgres';

// Get database URL from environment
const databaseUrl = process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_lqm4cGDjJ5Av@ep-black-art-a15ewv3o-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';

async function checkAndFixDatabase() {
  const sql = postgres(databaseUrl);
  
  try {
    console.log("=== Checking inventory_movements table structure ===");
    
    // Check column type
    const columns = await sql`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'inventory_movements'
    `;
    console.log("Columns:", columns);
    
    // Check if there are any movements
    const count = await sql`SELECT COUNT(*) as count FROM inventory_movements`;
    console.log("Total movements:", count[0].count);
    
    // Check a few movements
    const movements = await sql`SELECT id, product_id, type, quantity FROM inventory_movements LIMIT 3`;
    console.log("Sample movements:", movements);
    
    // Check if product_id in movements matches any product
    console.log("\n=== Checking if product_id references match ===");
    const matched = await sql`
      SELECT COUNT(*) as matched_count 
      FROM inventory_movements m 
      INNER JOIN products p ON m.product_id::text = p.id::text
    `;
    console.log("Matched movements:", matched[0].matched_count);
    
  } catch (error: any) {
    console.error("Error:", error.message);
  }
  
  await sql.end();
  process.exit(0);
}

checkAndFixDatabase();
