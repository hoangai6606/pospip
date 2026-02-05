import { db } from "./db/db";
import bcrypt from "bcrypt";

async function insertAdmin() {
  try {
    const passwordHash = await bcrypt.hash("pospip123", 10);
    
    // Insert using raw SQL
    const result = await db.execute(`
      INSERT INTO users (username, email, password_hash, name)
      VALUES ('pospip', 'admin@pospip.com', $1, 'Admin PosPip')
      ON CONFLICT (username) DO NOTHING
      RETURNING id, username, email, name;
    `, [passwordHash]);

    console.log("✓ Admin account created successfully");
    console.log("Username: pospip");
    console.log("Password: pospip123");
    process.exit(0);
  } catch (error) {
    console.error("Error:", error);
    process.exit(1);
  }
}

insertAdmin();
