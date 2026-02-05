import { db } from "./db/db";
import { sql } from "drizzle-orm";

async function checkUsers() {
  const result = await db.execute(sql`
    SELECT id, username, name, is_super_admin, tenant_id, role
    FROM users
    ORDER BY created_at DESC;
  `);

  console.log("All users:");
  console.log(JSON.stringify(result, null, 2));

  const superAdmins = await db.execute(sql`
    SELECT id, username, name, is_super_admin, tenant_id, role
    FROM users
    WHERE is_super_admin = true;
  `);

  console.log("\nSuper Admins:");
  console.log(JSON.stringify(superAdmins, null, 2));

  process.exit(0);
}

checkUsers().catch(console.error);
