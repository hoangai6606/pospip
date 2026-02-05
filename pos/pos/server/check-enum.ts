import { db } from "./db/db";
import { sql } from "drizzle-orm";

async function checkEnum() {
  const result = await db.execute(sql`
    SELECT enumlabel FROM pg_enum WHERE enumtypid = 'user_role'::regtype;
  `);
  console.log("user_role enum values:", result);

  const oldResult = await db.execute(sql`
    SELECT enumlabel FROM pg_enum WHERE enumtypid = 'user_role_old'::regtype;
  `);
  console.log("user_role_old enum values:", oldResult);

  process.exit(0);
}

checkEnum().catch(console.error);
