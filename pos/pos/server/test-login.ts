import { db } from "./db/db";
import { users } from "./db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcrypt";

async function testLogin() {
  const username = "superadmin";
  const password = "admin123";

  // Get user
  const userResult = await db
    .select()
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  if (!userResult.length) {
    console.log("User not found");
    return;
  }

  const user = userResult[0];
  console.log("User found:", {
    username: user.username,
    hasPasswordHash: !!user.passwordHash,
    isSuperAdmin: user.isSuperAdmin,
    role: user.role,
  });

  if (!user.passwordHash) {
    console.log("NO PASSWORD HASH SET!");
    return;
  }

  // Test password
  const match = await bcrypt.compare(password, user.passwordHash);
  console.log("Password match:", match);

  if (!match) {
    console.log("\nTrying to hash and compare again...");
    const newHash = await bcrypt.hash(password, 10);
    console.log("New hash:", newHash);

    const match2 = await bcrypt.compare(password, newHash);
    console.log("New hash matches:", match2);
  }
}

testLogin()
  .then(() => process.exit(0))
  .catch((e) => { console.error(e); process.exit(1); });
