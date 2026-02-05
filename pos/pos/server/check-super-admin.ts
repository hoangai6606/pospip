/**
 * Check users and their is_super_admin status
 */
import { db } from "./db/db";
import { sql } from "drizzle-orm";

async function checkUsers() {
  try {
    const result = await db.execute(sql`
      SELECT username, name, is_super_admin, tenant_id, role
      FROM users
      ORDER BY is_super_admin DESC, username
    `);

    console.log("\n=== DANH SÁCH USERS ===");
    // @ts-ignore
    const rows = result?.rows || result || [];
    for (const row of rows) {
      console.log(`- ${row.username} (${row.role}): is_super_admin = ${row.is_super_admin}, tenant_id = ${row.tenant_id || 'NULL'}`);
    }

    // Count super admins
    const superAdminCount = rows.filter((r: any) => r.is_super_admin === true).length;
    console.log(`\n=> Có ${superAdminCount} Super Admin user(s)`);

    // Check tenants table
    const tenantsResult = await db.execute(sql`
      SELECT COUNT(*) as count FROM tenants
    `);
    // @ts-ignore
    const tenantCount = tenantsResult?.rows?.[0]?.count || tenantsResult?.[0]?.count || 0;
    console.log(`=> Có ${tenantCount} tenant(s) trong database`);

  } catch (error: any) {
    console.error("Error:", error.message);
  }
}

checkUsers()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
