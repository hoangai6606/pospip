import { db } from "./db/db";
import { users } from "./db/schema";
import { hashPassword } from "./auth";
import { eq } from "drizzle-orm";

export async function seedDefaultUsers() {
  console.log("🔄 Starting to seed default users...");
  try {
    // Kiểm tra user admin đã có chưa
    console.log("🔍 Checking if admin user exists...");
    const existingAdmin = await db.select().from(users).where(eq(users.username, "admin")).limit(1);
    console.log("📊 Query result:", existingAdmin.length, "admin users found");

    if (existingAdmin.length === 0) {
      // Tạo user admin mặc định
      const hashedPassword = await hashPassword("admin123");

      const adminUser = {
        id: "admin-001",
        username: "admin",
        email: "admin@pos.local",
        name: "Admin POS",
        passwordHash: hashedPassword
      };

      console.log("💾 Inserting admin user into database...");
      await db.insert(users).values(adminUser);
      console.log("✅ Created admin user:");
      console.log("   Username: admin");
      console.log("   Password: admin123");
    } else {
      console.log("ℹ️ Admin user already exists");
      console.log("   Username: admin");
      console.log("   Password: (cần đặt lại nếu không nhớ)");
    }
  } catch (error) {
    console.error("❌ Error seeding users:", error);
  }
}

// Run the seeding function
seedDefaultUsers().then(() => {
  console.log("🎉 Seeding completed");
  process.exit(0);
}).catch((error) => {
  console.error("💥 Seeding failed:", error);
  process.exit(1);
});