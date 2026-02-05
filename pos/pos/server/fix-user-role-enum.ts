import { db } from "./db/db";
import { sql } from "drizzle-orm";

async function fixUserRoleEnum() {
  console.log("Fixing user_role enum...");

  try {
    // Step 1: Drop default
    console.log("Step 1: Dropping default...");
    await db.execute(sql`ALTER TABLE users ALTER COLUMN role DROP DEFAULT;`);

    // Step 2: Alter users.role to use the new user_role enum
    console.log("Step 2: Altering users.role column type...");
    await db.execute(sql`
      ALTER TABLE users
      ALTER COLUMN role TYPE user_role
      USING role::text::user_role
    `);
    console.log("✅ users.role now uses user_role enum");

    // Step 3: Set new default
    console.log("Step 3: Setting new default...");
    await db.execute(sql`ALTER TABLE users ALTER COLUMN role SET DEFAULT 'StaffPip';`);

    // Step 4: Drop the old enum
    console.log("Step 4: Dropping user_role_old...");
    await db.execute(sql`DROP TYPE user_role_old;`);
    console.log("✅ Dropped user_role_old");

    console.log("\n✅ Done!");

  } catch (error: any) {
    console.error("Error:", error.message);
  }

  process.exit(0);
}

fixUserRoleEnum().catch(console.error);
