import bcrypt from "bcrypt";
import { db } from "./db/db";
import { users, tenants, stores } from "./db/schema";
import { eq } from "drizzle-orm";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function authenticateUser(username: string, password: string) {
  try {
    console.log("[AUTH] Authenticating user:", username);

    // Query user from database with tenant and store info
    const userResult = await db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        name: users.name,
        passwordHash: users.passwordHash,
        role: users.role,
        memberCode: users.memberCode,
        permissions: users.permissions,
        expiresAt: users.expiresAt,
        isSuperAdmin: users.isSuperAdmin,
        tenantId: users.tenantId,
        storeId: users.storeId,
        assignedStores: users.assignedStores,
      })
      .from(users)
      .where(eq(users.username, username))
      .limit(1);
    console.log("[AUTH] Database query result:", userResult.length > 0 ? "User found" : "User not found");

    if (!userResult.length) {
      console.log("[AUTH] User not found in database");
      return null;
    }

    const user = userResult[0];
    console.log("[AUTH] User record retrieved:", {
      username: user.username,
      hasPasswordHash: !!user.passwordHash,
      role: user.role,
      isSuperAdmin: user.isSuperAdmin,
      tenantId: user.tenantId,
    });

    // Verify password - check that passwordHash exists
    if (!user.passwordHash) {
      console.log("[AUTH] No password hash for user");
      return null;
    }

    console.log("[AUTH] Comparing password with hash");
    const passwordValid = await verifyPassword(password, user.passwordHash);
    console.log("[AUTH] Password valid:", passwordValid);

    if (!passwordValid) {
      console.log("[AUTH] Invalid password");
      return null;
    }

    // Check expiration for StaffPip and StaffPipCustom users
    if ((user.role === "StaffPip" || user.role === "StaffPipCustom") && user.expiresAt) {
      const now = new Date();
      if (new Date(user.expiresAt) < now) {
        console.log("[AUTH] Account expired:", user.expiresAt);
        return { expired: true, message: "Tài khoản đã hết hạn" };
      }
    }

    // Get tenant info if not Super Admin
    let tenantInfo = null;
    if (user.tenantId) {
      const tenantResult = await db
        .select()
        .from(tenants)
        .where(eq(tenants.id, user.tenantId))
        .limit(1);

      if (tenantResult.length > 0) {
        const tenant = tenantResult[0];
        tenantInfo = {
          id: tenant.id,
          name: tenant.name,
          type: tenant.type,
          status: tenant.status,
        };
      }
    }

    // Get store info if user has a default store
    let storeInfo = null;
    if (user.storeId) {
      const storeResult = await db
        .select()
        .from(stores)
        .where(eq(stores.id, user.storeId))
        .limit(1);

      if (storeResult.length > 0) {
        const store = storeResult[0];
        storeInfo = {
          id: store.id,
          name: store.name,
        };
      }
    }

    console.log("[AUTH] Authentication successful");
    // Return user data (without password hash)
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      name: user.name || username,
      role: user.role,
      memberCode: user.memberCode,
      permissions: user.permissions || [],
      isSuperAdmin: user.isSuperAdmin || false,
      tenantId: user.tenantId,
      tenant: tenantInfo,
      storeId: user.storeId,
      store: storeInfo,
      assignedStores: (user.assignedStores as string[]) || [],
    };
  } catch (error) {
    console.error("[AUTH] Authentication error:", error);
    return null;
  }
}
