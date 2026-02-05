/**
 * Store Management API Routes
 *
 * These routes allow tenant admins to manage their stores.
 * Only accessible to users with AdminPip role within their tenant.
 *
 * Routes:
 * - GET    /api/stores                  - List all stores for tenant
 * - POST   /api/stores                  - Create new store (multi-store only)
 * - GET    /api/stores/:id              - Get store details
 * - PUT    /api/stores/:id              - Update store
 * - DELETE /api/stores/:id              - Delete store (if not the only one)
 * - POST   /api/stores/:id/set-default  - Set as default store for current user
 */

import type { Express, Request, Response } from "express";
import { eq, desc, count, sql, and, or } from "drizzle-orm";
import { db } from "../db/db";
import { stores, tenants, users, orders, products } from "../db/schema";
import { invalidateTenantContextCache } from "../middleware/tenant";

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

export function registerStoreRoutes(app: Express) {
  // Helper to check admin access (tenant admin or super admin)
  const requireAdmin = (req: Request, res: Response, next: Function) => {
    const context = req.tenantContext;

    if (!context) {
      return res.status(401).json({ message: "Unauthorized - No context" });
    }

    // Super Admin can access everything
    if (context.isSuperAdmin) {
      return next();
    }

    // Tenant admin can manage stores
    if (context.userRole === "AdminPip") {
      return next();
    }

    return res.status(403).json({ message: "Forbidden - Admin access required" });
  };

  // Helper to check multi-store access
  const requireMultiStore = (req: Request, res: Response, next: Function) => {
    const context = req.tenantContext;

    if (context?.isSuperAdmin) {
      return next();
    }

    if (context?.tenantType !== "multi_store") {
      return res.status(403).json({
        message: "Forbidden - This feature is only available for multi-store tenants",
      });
    }

    next();
  };

  /**
   * GET /api/stores
   * List all stores for the current tenant
   */
  app.get("/api/stores", async (req: Request, res: Response) => {
    try {
      const context = req.tenantContext;

      if (!context) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      // Super Admin sees all stores, filtered by tenant_id if provided
      // Regular users only see their tenant's stores
      let storeList;

      if (context.isSuperAdmin) {
        const { tenantId } = req.query;
        if (tenantId) {
          storeList = await db
            .select()
            .from(stores)
            .where(eq(stores.tenantId, tenantId as string))
            .orderBy(desc(stores.createdAt));
        } else {
          storeList = await db.select().from(stores).orderBy(desc(stores.createdAt));
        }
      } else {
        // For multi-store tenants:
        // - AdminPip sees ALL stores of their tenant
        // - StaffPip only sees assigned stores
        const assignedStoreIds = context.assignedStores || [];
        if (context.tenantType === "multi_store") {
          if (context.userRole === "AdminPip") {
            // AdminPip sees all stores for their tenant
            storeList = await db
              .select()
              .from(stores)
              .where(eq(stores.tenantId, context.tenantId!))
              .orderBy(desc(stores.createdAt));
          } else if (assignedStoreIds.length > 0) {
            // StaffPip only sees assigned stores
            storeList = await db
              .select()
              .from(stores)
              .where(or(...assignedStoreIds.map((id) => eq(stores.id, id))))
              .orderBy(desc(stores.createdAt));
          } else {
            storeList = [];
          }
        } else if (context.storeId) {
          // Single-store tenant only sees their store
          storeList = await db
            .select()
            .from(stores)
            .where(eq(stores.id, context.storeId));
        } else {
          storeList = [];
        }
      }

      // Get order counts for each store
      const storeIds = storeList.map((s) => s.id);
      const orderCounts = storeIds.length > 0
        ? await db
            .select({
              storeId: orders.storeId,
              count: count(),
            })
            .from(orders)
            .where(or(...storeIds.map((id) => eq(orders.storeId, id))))
            .groupBy(orders.storeId)
        : [];

      const orderCountMap = Object.fromEntries(
        orderCounts.map((oc) => [oc.storeId, oc.count])
      );

      // Get product counts for each store
      const productCounts = storeIds.length > 0
        ? await db
            .select({
              storeId: products.storeId,
              count: count(),
            })
            .from(products)
            .where(or(...storeIds.map((id) => eq(products.storeId, id))))
            .groupBy(products.storeId)
        : [];

      const productCountMap = Object.fromEntries(
        productCounts.map((pc) => [pc.storeId ?? "null", pc.count])
      );

      const result = storeList.map((store) => ({
        ...store,
        orderCount: orderCountMap[store.id] || 0,
        productCount: productCountMap[store.id] || 0,
      }));

      res.json({ stores: result });
    } catch (error: any) {
      console.error("[Stores] Error listing stores:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * GET /api/stores/:id
   * Get detailed information about a specific store
   */
  app.get("/api/stores/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const context = req.tenantContext;

      if (!context) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      const storeResult = await db.select().from(stores).where(eq(stores.id, id)).limit(1);

      if (storeResult.length === 0) {
        return res.status(404).json({ message: "Store not found" });
      }

      const store = storeResult[0];

      // Check access
      if (!context.isSuperAdmin) {
        if (context.tenantId !== store.tenantId) {
          return res.status(403).json({ message: "Forbidden - Not your tenant" });
        }
        if (context.tenantType === "multi_store" && !context.assignedStores?.includes(id)) {
          return res.status(403).json({ message: "Forbidden - Not assigned to this store" });
        }
      }

      // Get store statistics
      const [
        orderCountResult,
        productCountResult,
        revenueResult,
      ] = await Promise.all([
        db.select({ count: count() }).from(orders).where(eq(orders.storeId, id)),
        db.select({ count: count() }).from(products).where(eq(products.storeId, id)),
        db
          .select({ total: sql<number>`COALESCE(SUM(${orders.total}), 0)` })
          .from(orders)
          .where(and(eq(orders.storeId, id), eq(orders.status, "completed"))),
      ]);

      // Get users assigned to this store
      const usersResult = await db
        .select({
          id: users.id,
          username: users.username,
          name: users.name,
          role: users.role,
        })
        .from(users)
        .where(sql`${users.storeId} = ${id} OR ${users.assignedStores} @> ARRAY[${id}]::text[]`);

      res.json({
        store,
        stats: {
          orders: orderCountResult[0]?.count || 0,
          products: productCountResult[0]?.count || 0,
          revenue: revenueResult[0]?.total || 0,
        },
        users: usersResult,
      });
    } catch (error: any) {
      console.error("[Stores] Error getting store:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * POST /api/stores
   * Create a new store (multi-store tenants only)
   */
  app.post("/api/stores", requireAdmin, requireMultiStore, async (req: Request, res: Response) => {
    try {
      const context = req.tenantContext!;

      if (!context.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant" });
      }

      const { name, address, phone } = req.body;

      if (!name) {
        return res.status(400).json({ message: "Store name is required" });
      }

      // Check max stores limit
      const tenant = await db.select().from(tenants).where(eq(tenants.id, context.tenantId)).limit(1);
      if (tenant.length === 0) {
        return res.status(404).json({ message: "Tenant not found" });
      }

      const currentStoreCount = await db
        .select({ count: count() })
        .from(stores)
        .where(eq(stores.tenantId, context.tenantId));

      const maxStores = tenant[0].maxStores;
      const storeCount = currentStoreCount[0]?.count || 0;

      if (maxStores > 0 && storeCount >= maxStores) {
        return res.status(403).json({
          message: `Maximum store limit reached (${maxStores}). Please upgrade your package.`,
        });
      }

      // Create store
      const storeId = `STORE-${Date.now()}`;
      const now = new Date();

      const newStore = await db
        .insert(stores)
        .values({
          id: storeId,
          tenantId: context.tenantId,
          name,
          address: address || "",
          phone: phone || "",
          isActive: true,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      // Add the new store to the user's assigned stores
      const currentAssignedStores = (context.assignedStores || []) as string[];
      const updatedAssignedStores = [...currentAssignedStores, storeId];

      await db
        .update(users)
        .set({ assignedStores: updatedAssignedStores as any })
        .where(eq(users.id, context.userId));

      // Invalidate tenant context cache so the new store appears immediately
      invalidateTenantContextCache(req);

      res.json({
        store: newStore[0],
        message: "Store created successfully",
      });
    } catch (error: any) {
      console.error("[Stores] Error creating store:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * PUT /api/stores/:id
   * Update store information
   */
  app.put("/api/stores/:id", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const context = req.tenantContext!;

      const { name, address, phone, isActive } = req.body;

      // Check if store exists and belongs to tenant
      const existingStore = await db.select().from(stores).where(eq(stores.id, id)).limit(1);

      if (existingStore.length === 0) {
        return res.status(404).json({ message: "Store not found" });
      }

      if (!context.isSuperAdmin && existingStore[0].tenantId !== context.tenantId) {
        return res.status(403).json({ message: "Forbidden - Not your store" });
      }

      // Update store
      const updated = await db
        .update(stores)
        .set({
          ...(name !== undefined && { name }),
          ...(address !== undefined && { address }),
          ...(phone !== undefined && { phone }),
          ...(isActive !== undefined && { isActive }),
          updatedAt: new Date(),
        })
        .where(eq(stores.id, id))
        .returning();

      res.json({
        store: updated[0],
        message: "Store updated successfully",
      });
    } catch (error: any) {
      console.error("[Stores] Error updating store:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * DELETE /api/stores/:id
   * Delete a store (only if not the only store)
   */
  app.delete("/api/stores/:id", requireAdmin, requireMultiStore, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const context = req.tenantContext!;

      if (!context.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant" });
      }

      // Check if store exists and belongs to tenant
      const existingStore = await db.select().from(stores).where(eq(stores.id, id)).limit(1);

      if (existingStore.length === 0) {
        return res.status(404).json({ message: "Store not found" });
      }

      if (existingStore[0].tenantId !== context.tenantId) {
        return res.status(403).json({ message: "Forbidden - Not your store" });
      }

      // Check if it's the only store
      const storeCount = await db
        .select({ count: count() })
        .from(stores)
        .where(eq(stores.tenantId, context.tenantId));

      if ((storeCount[0]?.count || 0) <= 1) {
        return res.status(400).json({
          message: "Cannot delete the only store. At least one store must remain.",
        });
      }

      // TODO: Check if store has orders/data, prevent deletion or require confirmation

      // Delete store
      await db.delete(stores).where(eq(stores.id, id));

      res.json({ message: "Store deleted successfully" });
    } catch (error: any) {
      console.error("[Stores] Error deleting store:", error);
      res.status(500).json({ message: error.message });
    }
  });

  /**
   * POST /api/stores/:id/set-default
   * Set a store as the default for the current user
   */
  app.post("/api/stores/:id/set-default", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const context = req.tenantContext!;

      if (!context.userId) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      // For multi-store, check if user has access to this store
      if (context.tenantType === "multi_store" && !context.assignedStores?.includes(id)) {
        return res.status(403).json({ message: "Forbidden - Not assigned to this store" });
      }

      // Update user's default store
      await db
        .update(users)
        .set({ storeId: id })
        .where(eq(users.id, context.userId));

      res.json({ message: "Default store updated successfully" });
    } catch (error: any) {
      console.error("[Stores] Error setting default store:", error);
      res.status(500).json({ message: error.message });
    }
  });
}
