/**
 * Tenant Isolation Middleware
 *
 * This middleware ensures that all requests are scoped to the correct tenant and store.
 * It extracts tenant info from the session and adds it to the request context.
 *
 * For Super Admin users, tenantId can be null (they can access all tenants).
 *
 * PERFORMANCE OPTIMIZATION: Tenant context is cached in session after first fetch
 * to avoid database queries on every request.
 */

import { Request, Response, NextFunction } from "express";
import { tenants, users, stores } from "../db/schema";
import { db } from "../db/db";
import { eq } from "drizzle-orm";

export interface TenantContext {
  tenantId?: string; // undefined for SuperAdmin
  storeId?: string;
  tenantType?: "single_store" | "multi_store";
  isSuperAdmin: boolean;
  userId: string;
  userRole: string;
  assignedStores: string[]; // For multi-store staff
}

declare global {
  namespace Express {
    interface Request {
      tenantContext?: TenantContext;
    }
  }
}

// Cache key for tenant context in session
const TENANT_CONTEXT_CACHE_KEY = "_tenantContext";

/**
 * Tenant isolation middleware
 * Must be applied AFTER session middleware
 *
 * PERFORMANCE: Caches tenant context in session to avoid database queries
 * Cache is invalidated when user/tenant info changes
 */
export async function tenantMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    // Skip tenant check for:
    // 1. Public API routes
    // 2. Frontend routes (served by Vite - all non-API routes)
    // 3. Static assets
    const publicPaths = ["/api/auth/login", "/api/auth/register", "/api/health", "/vite-hmr"];

    // If it's not an API route, skip tenant check (let Vite handle frontend)
    if (!req.path.startsWith("/api/") || publicPaths.some((path) => req.path.startsWith(path))) {
      return next();
    }

    // Get user from session
    const sessionUser = (req.session as any)?.user;
    // Debug logging
    console.log("[TENANT DEBUG] Path:", req.path, "HasSession:", !!req.session, "HasUser:", !!sessionUser);
    if (!sessionUser) {
      return res.status(401).json({ message: "Unauthorized - No session found" });
    }

    const userId = sessionUser.id;
    if (!userId) {
      return res.status(401).json({ message: "Unauthorized - Invalid session" });
    }

    // PERFORMANCE: Check if tenant context is already cached in session
    const cachedContext = (req.session as any)?.[TENANT_CONTEXT_CACHE_KEY];
    if (cachedContext && cachedContext.userId === userId) {
      // Use cached context - skip database queries
      req.tenantContext = cachedContext;
      // Add tenant info to response headers (useful for debugging)
      if (cachedContext.tenantId) {
        res.setHeader("X-Tenant-ID", cachedContext.tenantId);
        res.setHeader("X-Tenant-Type", cachedContext.tenantType || "unknown");
      }
      if (cachedContext.storeId) {
        res.setHeader("X-Store-ID", cachedContext.storeId);
      }
      return next();
    }

    // Get user with tenant info (only executed on cache miss)
    const userResult = await db
      .select({
        id: users.id,
        username: users.username,
        role: users.role,
        tenantId: users.tenantId,
        storeId: users.storeId,
        assignedStores: users.assignedStores,
        isSuperAdmin: users.isSuperAdmin,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (userResult.length === 0) {
      return res.status(401).json({ message: "Unauthorized - User not found" });
    }

    const user = userResult[0];

    // Check if user is Super Admin
    if (user.isSuperAdmin) {
      const context: TenantContext = {
        isSuperAdmin: true,
        userId: user.id,
        userRole: user.role || "SuperAdmin",
        assignedStores: (user.assignedStores as string[]) || [],
      };
      req.tenantContext = context;
      // Cache in session
      (req.session as any)[TENANT_CONTEXT_CACHE_KEY] = context;
      return next();
    }

    // Regular user must have a tenant
    if (!user.tenantId) {
      return res.status(403).json({
        message: "Forbidden - User not assigned to a tenant. Please contact administrator.",
      });
    }

    // Get tenant info
    const tenantResult = await db
      .select()
      .from(tenants)
      .where(eq(tenants.id, user.tenantId!))
      .limit(1);

    if (tenantResult.length === 0) {
      return res.status(403).json({ message: "Forbidden - Tenant not found" });
    }

    const tenant = tenantResult[0];

    // Check tenant status
    if (tenant.status !== "active") {
      return res.status(403).json({
        message: `Forbidden - Tenant account is ${tenant.status}. Please contact administrator.`,
      });
    }

    // Determine current store
    let currentStoreId = user.storeId;

    // For multi-store tenants, check if user has a specific store assignment
    if (tenant.type === "multi_store") {
      const assignedStores = (user.assignedStores as string[]) || [];
      if (assignedStores.length > 0) {
        // Use first assigned store as default if no storeId set
        currentStoreId = currentStoreId || assignedStores[0];
      }
    }

    // Set tenant context
    const context: TenantContext = {
      tenantId: user.tenantId,
      storeId: currentStoreId,
      tenantType: tenant.type,
      isSuperAdmin: false,
      userId: user.id,
      userRole: user.role || "StaffPip",
      assignedStores: (user.assignedStores as string[]) || [],
    };

    req.tenantContext = context;

    // PERFORMANCE: Cache tenant context in session for future requests
    (req.session as any)[TENANT_CONTEXT_CACHE_KEY] = context;

    // Add tenant info to response headers (useful for debugging)
    res.setHeader("X-Tenant-ID", user.tenantId);
    res.setHeader("X-Tenant-Type", tenant.type);
    if (currentStoreId) {
      res.setHeader("X-Store-ID", currentStoreId);
    }

    next();
  } catch (error) {
    console.error("[Tenant Middleware] Error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

/**
 * Invalidate tenant context cache
 * Call this when user or tenant info changes
 */
export function invalidateTenantContextCache(req: Request) {
  if (req.session) {
    delete (req.session as any)[TENANT_CONTEXT_CACHE_KEY];
  }
}

/**
 * Require Super Admin middleware
 * Use this for routes that only Super Admin can access
 */
export function requireSuperAdmin(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (!req.tenantContext?.isSuperAdmin) {
    return res.status(403).json({ message: "Forbidden - Super Admin access required" });
  }
  next();
}

/**
 * Require specific store access middleware
 * Use this for routes that operate on a specific store
 */
export function requireStoreAccess(req: Request, res: Response, next: NextFunction) {
  const context = req.tenantContext;
  const requestedStoreId = req.params.storeId || req.query.storeId || req.body.storeId;

  // Super Admin can access any store
  if (context?.isSuperAdmin) {
    return next();
  }

  // Single-store tenant can only access their one store
  if (context?.tenantType === "single_store") {
    if (requestedStoreId && requestedStoreId !== context.storeId) {
      return res.status(403).json({ message: "Forbidden - Single-store tenant cannot access other stores" });
    }
    return next();
  }

  // Multi-store tenant - check if user has access to requested store
  if (context?.tenantType === "multi_store") {
    if (requestedStoreId && !context.assignedStores.includes(requestedStoreId as string)) {
      return res.status(403).json({ message: "Forbidden - You do not have access to this store" });
    }
    return next();
  }

  return res.status(403).json({ message: "Forbidden - No store access" });
}

/**
 * Helper function to get tenant-scoped where clause
 * Use this in queries to automatically filter by tenant
 */
export function getTenantWhereClause(context: TenantContext, tableName: string) {
  if (context.isSuperAdmin) {
    return {}; // Super Admin sees all (or should filter explicitly)
  }

  return {
    [`${tableName}.tenantId`]: context.tenantId,
  };
}

/**
 * Helper function to get store-scoped where clause
 * Use this in queries to automatically filter by store
 */
export function getStoreWhereClause(context: TenantContext, tableName: string) {
  // For multi-store, might need to filter by multiple stores
  if (context.tenantType === "multi_store" && context.assignedStores.length > 0) {
    return {
      [`${tableName}.storeId`]: context.assignedStores,
    };
  }

  // For single-store, filter by the one store
  if (context.storeId) {
    return {
      [`${tableName}.storeId`]: context.storeId,
    };
  }

  return {};
}
