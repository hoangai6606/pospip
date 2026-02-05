import { db } from "./db/db";
import { tenants } from "./db/schema";
import { desc } from "drizzle-orm";

async function test() {
  try {
    console.log("Testing tenants query...");
    const result = await db.select().from(tenants).orderBy(desc(tenants.createdAt));
    console.log("Tenants count:", result.length);
    console.log("Tenants:", JSON.stringify(result, null, 2));
  } catch (e) {
    console.error("Error:", e);
  }
}

test().then(() => process.exit(0)).catch((e) => {
  console.error("Fatal error:", e);
  process.exit(1);
});
