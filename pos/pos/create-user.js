import { db } from "./server/db/db.js";
import { users } from "./server/db/schema.js";
import { hashPassword } from "./server/auth.js";

// Tạo user admin mặc định
async function createDefaultUser() {
  try {
    const hashedPassword = await hashPassword("admin123");

    const defaultUser = {
      id: "admin-" + Date.now(),
      username: "admin",
      email: "admin@pos.com",
      name: "Admin User",
      passwordHash: hashedPassword
    };

    await db.insert(users).values(defaultUser);
    console.log("✅ Created default user:");
    console.log("Username: admin");
    console.log("Password: admin123");
  } catch (error) {
    console.error("❌ Error creating user:", error);
  }
}

createDefaultUser().then(() => process.exit(0));