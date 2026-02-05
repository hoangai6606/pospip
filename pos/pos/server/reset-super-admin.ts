/**
 * Reset Super Admin Password
 *
 * Run: npx tsx server/reset-super-admin.ts
 */

import { db, sqlClient } from "./db/db";
import { users } from "./db/schema";
import { eq } from "drizzle-orm";
import { sql } from "drizzle-orm";
import bcrypt from "bcrypt";

const NEW_PASSWORD = "admin123";  // Change this!

async function resetPassword() {
  console.log("=".repeat(60));
  console.log("Reset Super Admin Password");
  console.log("=".repeat(60));

  try {
    // Get Super Admin using raw SQL
    const result = await db.execute(sql`
      SELECT id, username, name FROM users
      WHERE is_super_admin = true
      LIMIT 1
    `);

    // @ts-ignore
    const admin = result?.[0] || result?.rows?.[0];

    if (!admin) {
      console.log("\n❌ Không tìm thấy Super Admin user!");
      console.log("   Chạy: npx tsx server/create-super-admin.ts");
      process.exit(1);
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(NEW_PASSWORD, 10);

    // Update password using raw SQL
    await db.execute(sql`
      UPDATE users
      SET password = ${hashedPassword}, updated_at = NOW()
      WHERE id = ${admin.id}
    `);

    console.log("\n✅ Đã reset password thành công!");
    console.log("\n📋 Thông tin đăng nhập:");
    console.log("   Username:", admin.username || "pospiphad");
    console.log("   Password:", NEW_PASSWORD);
    console.log("\n🌐 Truy cập: http://localhost:5000/super-admin");

  } catch (error: any) {
    console.error("\n❌ Lỗi:", error.message);
    process.exit(1);
  }
}

resetPassword()
  .then(() => process.exit(0))
  .catch((e) => { console.error(e); process.exit(1); });
