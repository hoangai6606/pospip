/**
 * Create Super Admin User
 *
 * Run: npx tsx server/create-super-admin.ts
 *
 * This creates a Super Admin account that can access /super-admin portal.
 * Super Admin is NOT associated with any tenant (tenantId = NULL).
 */

import { db } from "./db/db";
import { users } from "./db/schema";
import { sql } from "drizzle-orm";
import bcrypt from "bcrypt";

const DEFAULT_SUPER_ADMIN = {
  username: "superadmin",
  password: "admin123",  // Change this after first login!
  name: "Super Admin",
  email: "admin@pospip.com",
};

async function createSuperAdmin() {
  console.log("=".repeat(60));
  console.log("Tạo Super Admin User");
  console.log("=".repeat(60));

  try {
    // Check if Super Admin already exists
    const existingResult = await db.execute(sql`
      SELECT id, username, name FROM users
      WHERE is_super_admin = 1
      LIMIT 1
    `);

    // @ts-ignore
    const existing = existingResult?.[0] || existingResult?.rows?.[0];

    if (existing) {
      console.log("\n⚠️  Super Admin user đã tồn tại:");
      console.log("   Username:", existing.username);
      console.log("   Name:", existing.name);
      console.log("\nNếu muốn tạo mới, hãy xóa user cũ trước.");
      process.exit(0);
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(DEFAULT_SUPER_ADMIN.password, 10);

    // Create Super Admin using Drizzle ORM (UUID will be auto-generated)
    await db.insert(users).values({
      username: DEFAULT_SUPER_ADMIN.username,
      passwordHash: hashedPassword,
      name: DEFAULT_SUPER_ADMIN.name,
      email: DEFAULT_SUPER_ADMIN.email,
      role: "SuperAdmin",
      isSuperAdmin: 1,
      tenantId: null,
      storeId: null,
      assignedStores: null,
    });

    console.log("\n✅ Đã tạo Super Admin user thành công!");
    console.log("\n📋 Thông tin đăng nhập:");
    console.log("   Username:", DEFAULT_SUPER_ADMIN.username);
    console.log("   Password:", DEFAULT_SUPER_ADMIN.password);
    console.log("\n🔐 QUAN TRỌNG: Đổi password sau lần đăng nhập đầu tiên!");
    console.log("\n🌐 Truy cập Super Admin Portal: http://localhost:3000/super-admin");

  } catch (error: any) {
    console.error("\n❌ Lỗi khi tạo Super Admin:", error.message);
    if (error.message.includes("unique")) {
      console.log("\n💡 User có thể đã tồn tại. Thử username khác.");
    }
    process.exit(1);
  }
}

createSuperAdmin()
  .then(() => {
    console.log("\n✨ Done!");
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n💥 Fatal error:", error);
    process.exit(1);
  });
