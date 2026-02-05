import { db } from "./db/db";
import { users } from "./db/schema";
import { hashPassword } from "./auth";

async function seed() {
  try {
    // Create demo admin account
    const adminPassword = await hashPassword("admin");
    
    await db.insert(users).values({
      username: "admin",
      email: "admin@pospip.com",
      name: "Admin PosPip",
      passwordHash: adminPassword,
    }).onConflictDoNothing();

    console.log("✓ Database seeded successfully");
    process.exit(0);
  } catch (error) {
    console.error("Seed error:", error);
    process.exit(1);
  }
}

seed();
