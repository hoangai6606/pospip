/**
 * Super Admin API Routes
 *
 * These routes are only accessible to Super Admin users (the software owner).
 * They manage tenants (customers who purchased PosPip packages).
 *
 * TENANT Routes:
 * - GET    /api/super-admin/tenants          - List all tenants
 * - POST   /api/super-admin/tenants          - Create new tenant
 * - GET    /api/super-admin/tenants/:id      - Get tenant details
 * - PUT    /api/super-admin/tenants/:id      - Update tenant
 * - PUT    /api/super-admin/tenants/:id/upgrade - Upgrade to multi-store
 * - GET    /api/super-admin/tenants/:id/stats - Get tenant statistics
 * - POST   /api/super-admin/tenants/:id/suspend - Suspend tenant
 * - POST   /api/super-admin/tenants/:id/activate - Activate tenant
 * - PATCH  /api/super-admin/tenants/:id/admin-password - Change tenant admin password
 *
 * SUPER ADMIN ACCOUNT Routes:
 * - GET    /api/super-admin/accounts         - List all Super Admin accounts
 * - POST   /api/super-admin/accounts         - Create new Super Admin account
 * - DELETE /api/super-admin/accounts/:id     - Delete Super Admin account
 * - PATCH  /api/super-admin/accounts/:id/password - Change Super Admin password
 */

import type { Express, Request, Response } from "express";
import { randomUUID } from "crypto";
import { eq, desc, count, sql, and, or } from "drizzle-orm";
import { db } from "../db/db";
import {
  tenants,
  stores,
  tenantSettings,
  users,
  products,
  orders,
  customers,
} from "../db/schema";

export interface TenantContext {
  tenantId?: string;
  storeId?: string;
  tenantType?: "single_store" | "multi_store";
  isSuperAdmin: boolean;
  userId: string;
  userRole: string;
  assignedStores: string[];
}

declare global {
  namespace Express {
    interface Request {
      tenantContext?: TenantContext;
    }
  }
}

export function registerSuperAdminRoutes(app: Express) {
  // Helper to verify Super Admin
  const requireSuperAdmin = (req: Request, res: Response, next: Function) => {
    if (!req.tenantContext?.isSuperAdmin) {
      return res.status(403).json({ message: "Forbidden - Super Admin access required" });
    }
    next();
  };

  // ==================== TENANT ROUTES ====================

  /**
   * GET /api/super-admin/tenants
   * List all tenants with pagination and filters
   */
  app.get("/api/super-admin/tenants", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const {
        page = "1",
        limit = "20",
        search = "",
        status = "",
        type = "",
      } = req.query;

      const pageNum = parseInt(page as string);
      const limitNum = parseInt(limit as string);
      const offset = (pageNum - 1) * limitNum;

      // Build where conditions
      const conditions = [];

      if (search) {
        conditions.push(sql`${tenants.name} ILIKE ${`%${search}%`}`);
      }
      if (status) {
        conditions.push(eq(tenants.status, status as string));
      }
      if (type) {
        conditions.push(eq(tenants.type, type as string));
      }

      // Get total count
      const totalCountResult = await db
        .select({ count: count() })
        .from(tenants)
        .where(conditions.length > 0 ? and(...conditions) : undefined);

      const totalCount = totalCountResult[0]?.count || 0;

      // Get tenants with store count and user count
      const tenantsList = await db
        .select({
          id: tenants.id,
          name: tenants.name,
          type: tenants.type,
          status: tenants.status,
          maxStores: tenants.maxStores,
          maxUsers: tenants.maxUsers,
          expiresAt: tenants.expiresAt,
          createdAt: tenants.createdAt,
          updatedAt: tenants.updatedAt,
        })
        .from(tenants)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(tenants.createdAt))
        .limit(limitNum)
        .offset(offset);

      // Get store counts for each tenant
      const tenantIds = tenantsList.map((t) => t.id);
      const storeCounts = await db
        .select({
          tenantId: stores.tenantId,
          count: count(),
        })
        .from(stores)
        .where(
          tenantIds.length > 0
            ? or(...tenantIds.map((id) => eq(stores.tenantId, id)))
            : undefined
        )
        .groupBy(stores.tenantId);

      const storeCountMap = Object.fromEntries(
        storeCounts.map((sc) => [sc.tenantId, sc.count])
      );

      // Get user counts for each tenant
      const userCounts = await db
        .select({
          tenantId: users.tenantId,
          count: count(),
        })
        .from(users)
        .where(
          tenantIds.length > 0
            ? or(...tenantIds.map((id) => eq(users.tenantId, id)))
            : undefined
        )
        .groupBy(users.tenantId);

      const userCountMap = Object.fromEntries(
        userCounts.map((uc) => [uc.tenantId, uc.count])
      );

      // Combine results
      const result = tenantsList.map((tenant) => ({
        ...tenant,
        storeCount: storeCountMap[tenant.id] || 0,
        userCount: userCountMap[tenant.id] || 0,
      }));

      res.json({
        tenants: result,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: totalCount,
          totalPages: Math.ceil(totalCount / limitNum),
        },
      });
    } catch (error: any) {
      console.error("[Super Admin] Error listing tenants:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * GET /api/super-admin/tenants/:id
   * Get detailed information about a specific tenant
   */
  app.get("/api/super-admin/tenants/:id", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      const tenantResult = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);

      if (tenantResult.length === 0) {
        return res.status(404).json({ message: "Tenant not found" });
      }

      const tenant = tenantResult[0];

      // Get tenant settings
      const settingsResult = await db
        .select()
        .from(tenantSettings)
        .where(eq(tenantSettings.tenantId, id))
        .limit(1);

      // Get stores
      const storesList = await db
        .select()
        .from(stores)
        .where(eq(stores.tenantId, id))
        .orderBy(desc(stores.createdAt));

      // Get users
      const usersList = await db
        .select({
          id: users.id,
          username: users.username,
          name: users.name,
          email: users.email,
          role: users.role,
          storeId: users.storeId,
          assignedStores: users.assignedStores,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.tenantId, id))
        .orderBy(desc(users.createdAt));

      res.json({
        tenant,
        settings: settingsResult[0] || null,
        stores: storesList,
        users: usersList,
      });
    } catch (error: any) {
      console.error("[Super Admin] Error getting tenant:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * POST /api/super-admin/tenants
   * Create a new tenant (customer)
   */
  app.post("/api/super-admin/tenants", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { name, type, maxStores, maxUsers, expiresAt, adminUser } = req.body;

      if (!name) {
        return res.status(400).json({ message: "Tenant name is required" });
      }

      // Create tenant
      const tenantId = randomUUID();
      const now = new Date();

      const newTenant = await db
        .insert(tenants)
        .values({
          id: tenantId,
          name,
          type: type || "single_store",
          status: "active",
          maxStores: maxStores || (type === "multi_store" ? -1 : 1),
          maxUsers: maxUsers || 5,
          expiresAt: expiresAt ? new Date(expiresAt) : null,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      // Create default settings
      await db.insert(tenantSettings).values({
        tenantId,
        currency: "VND",
        dateFormat: "DD/MM/YYYY",
      });

      // Create default store
      const storeId = `STORE-${Date.now()}`;
      await db.insert(stores).values({
        id: storeId,
        tenantId,
        name: "Cửa hàng chính",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });

      // Create admin user if provided
      let createdAdmin = null;
      if (adminUser && adminUser.username && adminUser.password) {
        const { hashPassword } = await import("../auth");
        const passwordHash = await hashPassword(adminUser.password);

        const adminUserId = randomUUID();
        await db.insert(users).values({
          id: adminUserId,
          username: adminUser.username,
          email: adminUser.email || adminUser.username + "@pospip.local",
          name: adminUser.name || "Admin",
          passwordHash,
          role: "AdminPip",
          tenantId,
          storeId,
          assignedStores: [storeId],
          createdAt: now,
        });

        createdAdmin = {
          id: adminUserId,
          username: adminUser.username,
          name: adminUser.name || "Admin",
        };
      }

      res.json({
        tenant: newTenant[0],
        store: { id: storeId, name: "Cửa hàng chính" },
        admin: createdAdmin,
        message: "Tenant created successfully",
      });
    } catch (error: any) {
      console.error("[Super Admin] Error creating tenant:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * PUT /api/super-admin/tenants/:id
   * Update tenant information
   */
  app.put("/api/super-admin/tenants/:id", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { name, maxStores, maxUsers, expiresAt } = req.body;

      const existingTenant = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);

      if (existingTenant.length === 0) {
        return res.status(404).json({ message: "Tenant not found" });
      }

      // Prevent downgrading multi-store to single-store (for now)
      if (existingTenant[0].type === "multi_store" && req.body.type === "single_store") {
        return res.status(400).json({
          message: "Cannot downgrade multi-store tenant to single-store",
        });
      }

      const updated = await db
        .update(tenants)
        .set({
          ...(name && { name }),
          ...(maxStores !== undefined && { maxStores }),
          ...(maxUsers !== undefined && { maxUsers }),
          ...(expiresAt !== undefined && { expiresAt: expiresAt ? new Date(expiresAt) : null }),
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, id))
        .returning();

      res.json({
        tenant: updated[0],
        message: "Tenant updated successfully",
      });
    } catch (error: any) {
      console.error("[Super Admin] Error updating tenant:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * PUT /api/super-admin/tenants/:id/upgrade
   * Upgrade a single-store tenant to multi-store
   */
  app.put("/api/super-admin/tenants/:id/upgrade", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      const existingTenant = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);

      if (existingTenant.length === 0) {
        return res.status(404).json({ message: "Tenant not found" });
      }

      if (existingTenant[0].type === "multi_store") {
        return res.status(400).json({ message: "Tenant is already multi-store" });
      }

      const updated = await db
        .update(tenants)
        .set({
          type: "multi_store",
          maxStores: -1, // Unlimited
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, id))
        .returning();

      res.json({
        tenant: updated[0],
        message: "Tenant upgraded to multi-store successfully",
      });
    } catch (error: any) {
      console.error("[Super Admin] Error upgrading tenant:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * GET /api/super-admin/tenants/:id/stats
   * Get statistics for a tenant
   */
  app.get("/api/super-admin/tenants/:id/stats", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { startDate, endDate } = req.query;

      // Check if tenant exists
      const tenant = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
      if (tenant.length === 0) {
        return res.status(404).json({ message: "Tenant not found" });
      }

      // Build date filter
      const dateConditions = [];
      if (startDate) {
        dateConditions.push(sql`${orders.createdAt} >= ${new Date(startDate as string)}`);
      }
      if (endDate) {
        dateConditions.push(sql`${orders.createdAt} <= ${new Date(endDate as string)}`);
      }

      // Get counts
      const [
        storeCountResult,
        userCountResult,
        productCountResult,
        customerCountResult,
        orderCountResult,
        revenueResult,
      ] = await Promise.all([
        db.select({ count: count() }).from(stores).where(eq(stores.tenantId, id)),
        db.select({ count: count() }).from(users).where(eq(users.tenantId, id)),
        db.select({ count: count() }).from(products).where(eq(products.tenantId, id)),
        db.select({ count: count() }).from(customers).where(eq(customers.tenantId, id)),
        db
          .select({ count: count() })
          .from(orders)
          .where(
            dateConditions.length > 0
              ? and(eq(orders.tenantId, id), ...dateConditions)
              : eq(orders.tenantId, id)
          ),
        db
          .select({ total: sql<number>`COALESCE(SUM(${orders.total}), 0)` })
          .from(orders)
          .where(
            and(
              eq(orders.tenantId, id),
              eq(orders.status, "completed"),
              ...(dateConditions.length > 0 ? dateConditions : [])
            )
          ),
      ]);

      res.json({
        tenant: {
          id: tenant[0].id,
          name: tenant[0].name,
          type: tenant[0].type,
          status: tenant[0].status,
        },
        stats: {
          stores: storeCountResult[0]?.count || 0,
          users: userCountResult[0]?.count || 0,
          products: productCountResult[0]?.count || 0,
          customers: customerCountResult[0]?.count || 0,
          orders: orderCountResult[0]?.count || 0,
          revenue: revenueResult[0]?.total || 0,
        },
      });
    } catch (error: any) {
      console.error("[Super Admin] Error getting tenant stats:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * POST /api/super-admin/tenants/:id/suspend
   * Suspend a tenant account
   */
  app.post("/api/super-admin/tenants/:id/suspend", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      const updated = await db
        .update(tenants)
        .set({
          status: "suspended",
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, id))
        .returning();

      if (updated.length === 0) {
        return res.status(404).json({ message: "Tenant not found" });
      }

      res.json({
        tenant: updated[0],
        message: "Tenant suspended successfully",
      });
    } catch (error: any) {
      console.error("[Super Admin] Error suspending tenant:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * POST /api/super-admin/tenants/:id/activate
   * Activate a suspended tenant account
   */
  app.post("/api/super-admin/tenants/:id/activate", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      const updated = await db
        .update(tenants)
        .set({
          status: "active",
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, id))
        .returning();

      if (updated.length === 0) {
        return res.status(404).json({ message: "Tenant not found" });
      }

      res.json({
        tenant: updated[0],
        message: "Tenant activated successfully",
      });
    } catch (error: any) {
      console.error("[Super Admin] Error activating tenant:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // ==================== SUPER ADMIN ACCOUNT ROUTES ====================

  /**
   * GET /api/super-admin/accounts
   * List all Super Admin accounts
   */
  app.get("/api/super-admin/accounts", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const accounts = await db
        .select({
          id: users.id,
          username: users.username,
          name: users.name,
          email: users.email,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.isSuperAdmin, true))
        .orderBy(desc(users.createdAt));

      res.json({ accounts });
    } catch (error: any) {
      console.error("[Super Admin] Error listing accounts:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * POST /api/super-admin/accounts
   * Create a new Super Admin account
   */
  app.post("/api/super-admin/accounts", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { username, password, name, email } = req.body;

      if (!username || !password) {
        return res.status(400).json({ message: "Username and password are required" });
      }

      if (password.length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters" });
      }

      // Check if username already exists
      const existing = await db
        .select()
        .from(users)
        .where(eq(users.username, username))
        .limit(1);

      if (existing.length > 0) {
        return res.status(400).json({ message: "Username already exists" });
      }

      const { hashPassword } = await import("../auth");
      const passwordHash = await hashPassword(password);

      const now = new Date();
      const newAccount = await db
        .insert(users)
        .values({
          id: randomUUID(),
          username,
          email: email || `${username}@pospip.admin`,
          name: name || username,
          passwordHash,
          role: "SuperAdmin",
          isSuperAdmin: true,
          tenantId: null, // Super Admin has no tenant
          storeId: null,
          createdAt: now,
        })
        .returning();

      res.json({
        account: newAccount[0],
        message: "Super Admin account created successfully",
      });
    } catch (error: any) {
      console.error("[Super Admin] Error creating account:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * DELETE /api/super-admin/accounts/:id
   * Delete a Super Admin account (cannot delete self)
   */
  app.delete("/api/super-admin/accounts/:id", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const currentUserId = req.tenantContext?.userId;

      // Prevent deleting self
      if (id === currentUserId) {
        return res.status(400).json({ message: "Cannot delete your own account" });
      }

      // Check if account exists and is Super Admin
      const account = await db
        .select()
        .from(users)
        .where(eq(users.id, id))
        .limit(1);

      if (account.length === 0) {
        return res.status(404).json({ message: "Account not found" });
      }

      if (!account[0].isSuperAdmin) {
        return res.status(400).json({ message: "Not a Super Admin account" });
      }

      await db.delete(users).where(eq(users.id, id));

      res.json({ message: "Super Admin account deleted successfully" });
    } catch (error: any) {
      console.error("[Super Admin] Error deleting account:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * PATCH /api/super-admin/accounts/:id/password
   * Change Super Admin account password
   */
  app.patch("/api/super-admin/accounts/:id/password", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { newPassword } = req.body;

      if (!newPassword) {
        return res.status(400).json({ message: "New password is required" });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters" });
      }

      // Check if account exists and is Super Admin
      const account = await db
        .select()
        .from(users)
        .where(eq(users.id, id))
        .limit(1);

      if (account.length === 0) {
        return res.status(404).json({ message: "Account not found" });
      }

      if (!account[0].isSuperAdmin) {
        return res.status(400).json({ message: "Not a Super Admin account" });
      }

      const { hashPassword } = await import("../auth");
      const passwordHash = await hashPassword(newPassword);

      await db
        .update(users)
        .set({ passwordHash })
        .where(eq(users.id, id));

      res.json({ message: "Password changed successfully" });
    } catch (error: any) {
      console.error("[Super Admin] Error changing password:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * PATCH /api/super-admin/tenants/:id/admin-password
   * Change tenant admin password
   */
  app.patch("/api/super-admin/tenants/:id/admin-password", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { newPassword } = req.body;

      if (!newPassword) {
        return res.status(400).json({ message: "New password is required" });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters" });
      }

      // Find the AdminPip user for this tenant
      const adminUser = await db
        .select()
        .from(users)
        .where(and(eq(users.tenantId, id), eq(users.role, "AdminPip")))
        .limit(1);

      if (adminUser.length === 0) {
        return res.status(404).json({ message: "Tenant admin account not found" });
      }

      const { hashPassword } = await import("../auth");
      const passwordHash = await hashPassword(newPassword);

      await db
        .update(users)
        .set({ passwordHash })
        .where(eq(users.id, adminUser[0].id));

      res.json({ message: "Tenant admin password changed successfully" });
    } catch (error: any) {
      console.error("[Super Admin] Error changing tenant admin password:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // ==================== SUMMARY ROUTES ====================

  /**
   * GET /api/super-admin/summary
   * Get overall summary for Super Admin dashboard
   */
  app.get("/api/super-admin/summary", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const [
        totalTenantsResult,
        activeTenantsResult,
        suspendedTenantsResult,
        singleStoreTenantsResult,
        multiStoreTenantsResult,
        totalStoresResult,
        totalUsersResult,
      ] = await Promise.all([
        db.select({ count: count() }).from(tenants),
        db.select({ count: count() }).from(tenants).where(eq(tenants.status, "active")),
        db.select({ count: count() }).from(tenants).where(eq(tenants.status, "suspended")),
        db.select({ count: count() }).from(tenants).where(eq(tenants.type, "single_store")),
        db.select({ count: count() }).from(tenants).where(eq(tenants.type, "multi_store")),
        db.select({ count: count() }).from(stores),
        db.select({ count: count() }).from(users).where(sql`${users.isSuperAdmin} = false`),
      ]);

      res.json({
        summary: {
          totalTenants: totalTenantsResult[0]?.count || 0,
          activeTenants: activeTenantsResult[0]?.count || 0,
          suspendedTenants: suspendedTenantsResult[0]?.count || 0,
          singleStoreTenants: singleStoreTenantsResult[0]?.count || 0,
          multiStoreTenants: multiStoreTenantsResult[0]?.count || 0,
          totalStores: totalStoresResult[0]?.count || 0,
          totalUsers: totalUsersResult[0]?.count || 0,
        },
      });
    } catch (error: any) {
      console.error("[Super Admin] Error getting summary:", error);
      res.status(500).json({ message: error.message });
    }
  });
}
