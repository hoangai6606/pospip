import type { Express, Request, Response } from "express";
import { randomUUID } from "crypto";
import { createServer, type Server } from "http";
import { eq, desc, sql, and, like, or, gte, lte, ne, inArray } from "drizzle-orm";
import { db, sqlClient } from "./db/db";
import { products, productLots, inventoryMovements, orders, orderItems, users, orderCounter, userCounter, activityLogs, stockChecks, stockCheckItems, stockCheckCounter, customers, debtPayments, importReceipts, importReceiptItems, importReceiptCounter, productScores, productScoreHistory, campaigns, campaignTargets, actionRecommendations, strategyHistory, campaignCounter, actionCounter, tenants, stores } from "./db/schema";
import { storage } from "./storage";
import { authenticateUser, hashPassword } from "./auth";
import { importProductsFromCSV } from "./import-real-csv";
import { handleBulkOrderImport } from "./bulk-orders";
import { runScoringJob, storeProductScore } from "./score-storage";
import { calculateProductScore } from "./scoring-engine";
import { getDailySummary, generateAllActions, getTenantStores, getStoreComparison, getStoreMetricsForStore, generateActionsForStore } from "./action-engine";
import * as XLSX from "xlsx";

// Helper function to log activity
async function logActivity(
  userId: string,
  username: string,
  action: "product_create" | "product_update" | "product_delete" | "product_import" | "product_export" | "inventory_in" | "inventory_out" | "inventory_adjust" | "order_create" | "order_delete" | "order_return" | "order_settle_debt" | "import_receipt_create" | "import_receipt_confirm" | "import_receipt_cancel",
  entityType: string = "product",
  entityId?: string,
  entityName?: string,
  details?: any,
  ipAddress?: string
) {
  try {
    await db.insert(activityLogs).values({
      userId,
      username,
      action,
      entityType,
      entityId,
      entityName,
      details: details || {},
      ipAddress,
    });
  } catch (error) {
    console.error("[ERROR] Failed to log activity:", error);
  }
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // Middleware to check authentication
  const requireAuth = (req: Request, res: Response, next: Function) => {
    console.log("[DEBUG] Session user:", req.session?.user, "Session ID:", req.sessionID);
    if (!req.session?.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    next();
  };

  // Middleware to check admin role
  const requireAdmin = (req: Request, res: Response, next: Function) => {
    if (!req.session?.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    if (req.session.user.role !== "AdminPip") {
      return res.status(403).json({ message: "Chỉ Admin mới có quyền truy cập" });
    }
    next();
  };

  // Helper function to check permission
  function hasPermission(user: any, permission: string): boolean {
    if (user.role === "AdminPip") return true;
    if (user.role === "StaffPip") return !permission.startsWith("accounts.");
    if (user.role === "StaffPipCustom") return user.permissions?.includes(permission) || false;
    return false;
  }

  // Middleware to check specific permission
  const requirePermission = (permission: string) => {
    return (req: Request, res: Response, next: Function) => {
      if (!req.session?.user) {
        return res.status(401).json({ message: "Unauthorized" });
      }
      if (hasPermission(req.session.user, permission)) {
        return next();
      }
      return res.status(403).json({ message: "Bạn không có quyền thực hiện thao tác này" });
    };
  };

  // Danh sách tất cả permissions
  const ALL_PERMISSIONS = [
    // Products
    { code: "products.view", name: "Sản phẩm - Xem", category: "products" },
    { code: "products.create", name: "Sản phẩm - Thêm mới", category: "products" },
    { code: "products.edit", name: "Sản phẩm - Sửa", category: "products" },
    { code: "products.delete", name: "Sản phẩm - Xóa", category: "products" },
    { code: "products.import", name: "Sản phẩm - Import", category: "products" },
    { code: "products.export", name: "Sản phẩm - Export", category: "products" },
    // POS
    { code: "pos.access", name: "Bán hàng - Truy cập POS", category: "pos" },
    { code: "pos.sell", name: "Bán hàng - Tạo đơn hàng", category: "pos" },
    { code: "pos.edit_price", name: "Bán hàng - Sửa giá", category: "pos" },
    { code: "pos.handle_debt", name: "Bán hàng - Xử lý công nợ", category: "pos" },
    // Orders
    { code: "orders.view", name: "Đơn hàng - Xem", category: "orders" },
    { code: "orders.delete", name: "Đơn hàng - Xóa", category: "orders" },
    { code: "orders.return", name: "Đơn hàng - Trả hàng", category: "orders" },
    { code: "orders.settle_debt", name: "Đơn hàng - Thanh toán công nợ", category: "orders" },
    { code: "orders.import", name: "Đơn hàng - Import", category: "orders" },
    // Inventory
    { code: "inventory.view", name: "Kho hàng - Xem tồn kho", category: "inventory" },
    { code: "inventory.in", name: "Kho hàng - Nhập kho", category: "inventory" },
    { code: "inventory.out", name: "Kho hàng - Xuất kho", category: "inventory" },
    { code: "inventory.adjust", name: "Kho hàng - Điều chỉnh", category: "inventory" },
    // Stock Check
    { code: "stock_check.view", name: "Kiểm kê - Xem phiếu", category: "stock_check" },
    { code: "stock_check.create", name: "Kiểm kê - Tạo phiếu", category: "stock_check" },
    { code: "stock_check.complete", name: "Kiểm kê - Hoàn thành", category: "stock_check" },
    // Reports
    { code: "reports.sales", name: "Báo cáo - Doanh thu", category: "reports" },
    { code: "reports.business", name: "Báo cáo - Kinh doanh", category: "reports" },
    { code: "reports.daily", name: "Báo cáo - Báo cáo ngày", category: "reports" },
    { code: "reports.activity", name: "Báo cáo - Nhật ký hoạt động", category: "reports" },
    { code: "reports.export", name: "Báo cáo - Export", category: "reports" },
    // Customers
    { code: "customers.view", name: "Khách hàng - Xem/Tìm kiếm", category: "customers" },
    { code: "customers.create", name: "Khách hàng - Thêm mới", category: "customers" },
    // Accounts (Admin only)
    { code: "accounts.view", name: "Tài khoản - Xem", category: "accounts" },
    { code: "accounts.create", name: "Tài khoản - Tạo mới", category: "accounts" },
    { code: "accounts.edit", name: "Tài khoản - Sửa", category: "accounts" },
    { code: "accounts.delete", name: "Tài khoản - Xóa", category: "accounts" },
  ];

  // ============ AUTH ROUTES ============

  // POST /api/auth/login
  app.post("/api/auth/login", async (req: Request, res: Response) => {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        return res.status(400).json({ message: "Username and password required" });
      }

      const user = await authenticateUser(username, password);

      if (!user) {
        return res.status(401).json({ message: "Invalid credentials" });
      }

      // Check if account is expired
      if ('expired' in user && user.expired) {
        return res.status(401).json({ message: user.message || "Tài khoản đã hết hạn" });
      }

      // Store user in session and save
      req.session.user = user;
      req.session.userId = user.id;

      // CRITICAL FIX: Wait for session to be saved before responding
      // This prevents race conditions where client makes authenticated requests
      // before the session is persisted to the database
      await new Promise<void>((resolve, reject) => {
        req.session.save((err) => {
          if (err) {
            console.error("[ERROR] Session save failed:", err);
            reject(err);
          } else {
            console.log("[DEBUG] Login success - Session saved. ID:", req.sessionID);
            resolve();
          }
        });
      });

      res.json({
        user,
        message: "Login successful",
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/auth/logout
  app.post("/api/auth/logout", (req: Request, res: Response) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ message: "Logout failed" });
      }
      res.json({ message: "Logout successful" });
    });
  });

  // GET /api/auth/me (protected)
  app.get("/api/auth/me", requireAuth, (req: Request, res: Response) => {
    res.json({
      user: req.session.user,
    });
  });

  // POST /api/auth/register - Create new account (Admin only)
  app.post("/api/auth/register", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { username, email, name, password, role, expiresAt } = req.body;
      const tc = (req as any).tenantContext;

      if (!username || !email || !name || !password) {
        return res.status(400).json({ message: "All fields are required" });
      }

      // Get tenant info from current user
      const currentUserId = req.session?.userId;
      if (!currentUserId) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      const currentUser = await db.select().from(users).where(eq(users.id, currentUserId)).limit(1);
      if (!currentUser.length) {
        return res.status(401).json({ message: "Current user not found" });
      }

      const tenantId = currentUser[0].tenantId;
      const storeId = currentUser[0].storeId;

      // Validate role
      const userRole = role === "AdminPip" ? "AdminPip" : "MemberPip";

      // Check if user already exists
      const existingUser = await db.select().from(users).where(eq(users.username, username)).limit(1);
      if (existingUser.length > 0) {
        return res.status(400).json({ message: "Username already exists" });
      }

      const existingEmail = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (existingEmail.length > 0) {
        return res.status(400).json({ message: "Email already exists" });
      }

      // Hash password
      const passwordHash = await hashPassword(password);

      // Get and increment user counter for member code
      const existingCounter = await db.select().from(userCounter).where(eq(userCounter.id, 1)).limit(1);
      if (existingCounter.length === 0) {
        await db.insert(userCounter).values({ id: 1, counter: 0 });
      }

      const updatedCounter = await db
        .update(userCounter)
        .set({ counter: sql`${userCounter.counter} + 1` })
        .where(eq(userCounter.id, 1))
        .returning();

      const memberNumber = updatedCounter[0].counter;
      const memberCode = `Pip${String(memberNumber).padStart(3, '0')}`;

      // Create user in database WITH TENANT INFO
      const newUser = await db.insert(users).values({
        id: randomUUID(),
        username,
        email,
        name,
        passwordHash,
        role: userRole,
        memberCode,
        tenantId,  // ← NEW: Assign to same tenant as creator
        storeId,   // ← NEW: Assign to same store as creator
        expiresAt: userRole === "MemberPip" && expiresAt ? new Date(expiresAt) : null,
      }).returning();

      res.status(201).json({
        message: "Account created successfully",
        user: {
          id: newUser[0].id,
          username: newUser[0].username,
          email: newUser[0].email,
          name: newUser[0].name,
          role: newUser[0].role,
          memberCode: newUser[0].memberCode,
          expiresAt: newUser[0].expiresAt,
        },
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/auth/accounts (Admin only) - Get all accounts FOR CURRENT TENANT
  app.get("/api/auth/accounts", requireAdmin, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;

      // Super Admin can see all users (excluding other Super Admins)
      // Tenant Admin can only see users from their tenant
      let whereClause = undefined;

      if (tc?.isSuperAdmin) {
        // Super Admin sees all non-super-admin users
        whereClause = eq(users.isSuperAdmin, false);
      } else if (tc?.tenantId) {
        // Tenant Admin sees only their tenant's users (excluding Super Admins)
        whereClause = and(eq(users.tenantId, tc.tenantId), eq(users.isSuperAdmin, false));
      } else {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const allUsers = await db.select({
        id: users.id,
        username: users.username,
        email: users.email,
        name: users.name,
        role: users.role,
        memberCode: users.memberCode,
        expiresAt: users.expiresAt,
        createdAt: users.createdAt,
        isSuperAdmin: users.isSuperAdmin,
        tenantId: users.tenantId,
      }).from(users)
        .where(whereClause)
        .orderBy(users.memberCode);

      res.json({ accounts: allUsers });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // PATCH /api/auth/accounts/:id - Update account expiration (Admin only)
  app.patch("/api/auth/accounts/:id", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { expiresAt } = req.body;

      const updated = await db.update(users)
        .set({
          expiresAt: expiresAt ? new Date(expiresAt) : null,
        })
        .where(eq(users.id, id))
        .returning();

      if (!updated.length) {
        return res.status(404).json({ message: "Account not found" });
      }

      res.json({
        message: "Account updated successfully",
        user: {
          id: updated[0].id,
          username: updated[0].username,
          email: updated[0].email,
          name: updated[0].name,
          role: updated[0].role,
          memberCode: updated[0].memberCode,
          expiresAt: updated[0].expiresAt,
        },
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // DELETE /api/auth/accounts/:id - Delete account (Admin only)
  app.delete("/api/auth/accounts/:id", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const tc = (req as any).tenantContext;

      // Prevent deleting yourself
      if (req.session.userId === id) {
        return res.status(400).json({ message: "Không thể xóa tài khoản đang đăng nhập" });
      }

      // Check if account exists AND belongs to current tenant
      const userQuery = await db.select().from(users).where(eq(users.id, id)).limit(1);
      if (!userQuery.length) {
        return res.status(404).json({ message: "Không tìm thấy tài khoản" });
      }

      const targetUser = userQuery[0];

      // Check tenant ownership
      if (tc?.isSuperAdmin) {
        // Super Admin can delete any non-super-admin user
        if (targetUser.isSuperAdmin) {
          return res.status(403).json({ message: "Không thể xóa Super Admin khác" });
        }
      } else if (tc?.tenantId) {
        // Tenant Admin can only delete users from their tenant
        if (targetUser.tenantId !== tc.tenantId) {
          return res.status(403).json({ message: "Không thể xóa user của tenant khác" });
        }
      } else {
        return res.status(403).json({ message: "Forbidden" });
      }

      // Delete the account
      await db.delete(users).where(eq(users.id, id));

      res.json({ message: "Xóa tài khoản thành công" });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // ============ PERMISSIONS ROUTES ============

  // GET /api/permissions - Get all permissions (Admin only)
  app.get("/api/permissions", requireAdmin, (req: Request, res: Response) => {
    res.json(ALL_PERMISSIONS);
  });

  // PATCH /api/users/:id/permissions - Update user role and permissions (Admin only)
  app.patch("/api/users/:id/permissions", requireAdmin, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { role, permissions } = req.body;
      const tc = (req as any).tenantContext;

      // Prevent modifying yourself
      if (req.session.userId === id) {
        return res.status(400).json({ message: "Không thể sửa tài khoản đang đăng nhập" });
      }

      // Check if user exists
      const existing = await db.select().from(users).where(eq(users.id, id)).limit(1);
      if (!existing.length) {
        return res.status(404).json({ message: "Không tìm thấy tài khoản" });
      }

      const targetUser = existing[0];

      // Check tenant ownership
      if (tc?.isSuperAdmin) {
        // Super Admin can modify any non-super-admin user
        if (targetUser.isSuperAdmin) {
          return res.status(403).json({ message: "Không thể sửa Super Admin khác" });
        }
      } else if (tc?.tenantId) {
        // Tenant Admin can only modify users from their tenant
        if (targetUser.tenantId !== tc.tenantId) {
          return res.status(403).json({ message: "Không thể sửa user của tenant khác" });
        }
      } else {
        return res.status(403).json({ message: "Forbidden" });
      }

      // Validate role
      const validRoles = ["AdminPip", "StaffPip", "StaffPipCustom"];
      if (!validRoles.includes(role)) {
        return res.status(400).json({ message: "Role không hợp lệ" });
      }

      // Validate permissions for StaffPipCustom
      let finalPermissions = permissions || [];
      if (role === "StaffPipCustom") {
        // Ensure permissions is an array
        if (!Array.isArray(finalPermissions)) {
          finalPermissions = [];
        }
        // Filter valid permissions
        const validPermissionCodes = ALL_PERMISSIONS.map(p => p.code);
        finalPermissions = finalPermissions.filter((p: string) => validPermissionCodes.includes(p));
      } else {
        // StaffPip and AdminPip don't need custom permissions
        finalPermissions = [];
      }

      // Update user
      await db.update(users)
        .set({ role: role as any, permissions: finalPermissions })
        .where(eq(users.id, id));

      res.json({ message: "Cập nhật thành công", role, permissions: finalPermissions });
    } catch (error: any) {
      console.error("[ERROR] Failed to update user permissions:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // ============ PRODUCT ROUTES ============

  // GET /api/products/filters - Get filter options (categories, suppliers, lot numbers)
  app.get("/api/products/filters", async (req: Request, res: Response) => {
    try {
      // Lấy unique categories
      const categories = await sqlClient`
        SELECT DISTINCT category FROM products ORDER BY category
      `;

      // Lấy unique suppliers (chỉ khác NULL)
      const suppliers = await sqlClient`
        SELECT DISTINCT supplier FROM products WHERE supplier IS NOT NULL ORDER BY supplier
      `;

      // Lấy unique lot numbers (chỉ khác NULL)
      const lotNumbers = await sqlClient`
        SELECT DISTINCT lot_number FROM products WHERE lot_number IS NOT NULL ORDER BY lot_number
      `;

      res.json({
        categories: categories.map(c => c.category),
        suppliers: suppliers.map(s => s.supplier),
        lotNumbers: lotNumbers.map(l => l.lot_number),
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/products - Get products with pagination and filters
  app.get("/api/products", async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;

      // Debug logging
      console.log('[GET /api/products] tenantContext:', JSON.stringify({
        tenantId: tc?.tenantId,
        storeId: tc?.storeId,
        isSuperAdmin: tc?.isSuperAdmin,
        userId: tc?.userId,
      }));

      // Super Admin can see all products (or filter by query param)
      // Tenant users can only see their tenant's products
      const tenantFilter = tc?.isSuperAdmin
        ? (req.query.tenantId as string) || null  // Super Admin can optionally filter by tenant
        : tc?.tenantId;

      console.log('[GET /api/products] tenantFilter:', tenantFilter);

      if (!tenantFilter && !tc?.isSuperAdmin) {
        console.log('[GET /api/products] 403 Forbidden - No tenant context');
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const search = (req.query.search as string) || "";
      const category = (req.query.category as string) || "all";
      const supplier = (req.query.supplier as string) || "all";
      const lotNumber = (req.query.lotNumber as string) || "all";
      const offset = (page - 1) * limit;

      // Build base conditions
      const hasSearch = !!search;
      const hasCategoryFilter = category !== "all";
      const hasSupplierFilter = supplier !== "all";
      const hasLotFilter = lotNumber !== "all";

      // Count query WITH TENANT FILTER
      let countResult;
      if (hasSearch || hasCategoryFilter || hasSupplierFilter || hasLotFilter) {
        const conditions = [];
        if (tenantFilter) conditions.push(sqlClient`p.tenant_id = ${tenantFilter}`);
        if (hasSearch) conditions.push(sqlClient`(p.name ILIKE ${'%' + search + '%'} OR p.sku ILIKE ${'%' + search + '%'})`);
        if (hasCategoryFilter) conditions.push(sqlClient`p.category = ${category}`);
        if (hasSupplierFilter) conditions.push(sqlClient`p.supplier = ${supplier}`);
        if (hasLotFilter) conditions.push(sqlClient`p.lot_number = ${lotNumber}`);

        const combinedConditions = conditions.reduce((acc, cond, idx) => {
          if (idx === 0) return cond;
          return sqlClient`${acc} AND ${cond}`;
        }, sqlClient``);

        countResult = await sqlClient`
          SELECT COUNT(*) as count FROM products p
          WHERE ${combinedConditions}
        `;
      } else {
        if (tenantFilter) {
          countResult = await sqlClient`SELECT COUNT(*) as count FROM products WHERE tenant_id = ${tenantFilter}`;
        } else {
          countResult = await sqlClient`SELECT COUNT(*) as count FROM products`;
        }
      }
      const totalCount = parseInt(countResult[0].count);

      // Products query WITH TENANT FILTER
      let allProducts;
      if (hasSearch || hasCategoryFilter || hasSupplierFilter || hasLotFilter) {
        const conditions = [];
        if (tenantFilter) conditions.push(sqlClient`p.tenant_id = ${tenantFilter}`);
        if (hasSearch) conditions.push(sqlClient`(p.name ILIKE ${'%' + search + '%'} OR p.sku ILIKE ${'%' + search + '%'})`);
        if (hasCategoryFilter) conditions.push(sqlClient`p.category = ${category}`);
        if (hasSupplierFilter) conditions.push(sqlClient`p.supplier = ${supplier}`);
        if (hasLotFilter) conditions.push(sqlClient`p.lot_number = ${lotNumber}`);

        const combinedConditions = conditions.reduce((acc, cond, idx) => {
          if (idx === 0) return cond;
          return sqlClient`${acc} AND ${cond}`;
        }, sqlClient``);

        allProducts = await sqlClient`
          SELECT
            p.id,
            p.sku,
            p.name,
            p.category,
            p.unit,
            p.barcode,
            p.cost_price as "costPrice",
            p.sell_price as "sellPrice",
            p.stock_warning as "stockWarning",
            p.status,
            p.expiry_date as "expiryDate",
            p.expiry_warning as "expiryWarning",
            p.supplier,
            p.lot_number as "lotNumber",
            p.image_url as "imageUrl",
            p.created_at as "createdAt",
            COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = p.id::text), 0) as "currentStock"
          FROM products p
          WHERE ${combinedConditions}
          ORDER BY
            CASE WHEN COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = p.id::text), 0) > 0 THEN 0 ELSE 1 END ASC,
            p.created_at DESC
          LIMIT ${limit} OFFSET ${offset}
        `;
      } else {
        if (tenantFilter) {
          allProducts = await sqlClient`
            SELECT
              p.id,
              p.sku,
              p.name,
              p.category,
              p.unit,
              p.barcode,
              p.cost_price as "costPrice",
              p.sell_price as "sellPrice",
              p.stock_warning as "stockWarning",
              p.status,
              p.expiry_date as "expiryDate",
              p.expiry_warning as "expiryWarning",
              p.supplier,
              p.lot_number as "lotNumber",
              p.image_url as "imageUrl",
              p.created_at as "createdAt",
              COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = p.id::text), 0) as "currentStock"
            FROM products p
            WHERE p.tenant_id = ${tenantFilter}
            ORDER BY
              CASE WHEN COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = p.id::text), 0) > 0 THEN 0 ELSE 1 END ASC,
              p.created_at DESC
            LIMIT ${limit} OFFSET ${offset}
          `;
        } else {
          // Super Admin without filter - see all products
          allProducts = await sqlClient`
            SELECT
              p.id,
              p.sku,
              p.name,
              p.category,
              p.unit,
              p.barcode,
              p.cost_price as "costPrice",
              p.sell_price as "sellPrice",
              p.stock_warning as "stockWarning",
              p.status,
              p.expiry_date as "expiryDate",
              p.expiry_warning as "expiryWarning",
              p.supplier,
              p.lot_number as "lotNumber",
              p.image_url as "imageUrl",
              p.created_at as "createdAt",
              COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = p.id::text), 0) as "currentStock"
            FROM products p
            ORDER BY
              CASE WHEN COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = p.id::text), 0) > 0 THEN 0 ELSE 1 END ASC,
              p.created_at DESC
            LIMIT ${limit} OFFSET ${offset}
          `;
        }
      }

      console.log('[GET /api/products] Returning:', allProducts?.length || 0, 'products, total:', totalCount);

      res.json({
        products: allProducts,
        totalCount,
        page,
        limit,
        totalPages: Math.ceil(totalCount / limit)
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/products/with-lots - Get products grouped by SKU with lots
  app.get("/api/products/with-lots", async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;

      // Get tenant filter (required for non-super-admin)
      const tenantFilter = tc?.isSuperAdmin
        ? (req.query.tenantId as string) || null
        : tc?.tenantId;

      if (!tenantFilter && !tc?.isSuperAdmin) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const search = (req.query.search as string) || "";
      const category = (req.query.category as string) || "all";
      const supplier = (req.query.supplier as string) || "all";
      const offset = (page - 1) * limit;

      // Build store filter for multi-store tenants
      // Products with storeId = null are shared across all stores
      let storeCondition = undefined;
      if (tc?.tenantType === "multi_store" && tc?.assignedStores?.length > 0) {
        // For multi-store: show products where storeId IS NULL OR storeId IN assigned stores
        const assignedStoreConditions = tc.assignedStores.map((id: string) => eq(products.storeId, id));
        storeCondition = or(
          sql`${products.storeId} IS NULL`,
          ...assignedStoreConditions
        );
      } else if (tc?.storeId) {
        // For single-store: show products where storeId IS NULL OR storeId = user's store
        storeCondition = or(
          sql`${products.storeId} IS NULL`,
          eq(products.storeId, tc.storeId)
        );
      }

      // Get all products with tenant and store filtering
      const productsData = await db.select({
        id: products.id,
        sku: products.sku,
        name: products.name,
        category: products.category,
        unit: products.unit,
        barcode: products.barcode,
        costPrice: products.costPrice,
        sellPrice: products.sellPrice,
        stockWarning: products.stockWarning,
        status: products.status,
        expiryWarning: products.expiryWarning,
        supplier: products.supplier,
        imageUrl: products.imageUrl,
        createdAt: products.createdAt,
        currentStock: products.currentStock,
      })
        .from(products)
        .where(
          search
            ? or(
                like(products.name, `%${search}%`),
                like(products.sku, `%${search}%`)
              )
            : undefined,
          category !== "all"
            ? eq(products.category, category as string)
            : undefined,
          supplier !== "all"
            ? eq(products.supplier, supplier as string)
            : undefined,
          tenantFilter ? eq(products.tenantId, tenantFilter) : undefined,
          storeCondition,
        )
        .orderBy(desc(products.createdAt)); // Fetch ALL products for proper sorting

      // For each product, get lots
      const productIds = productsData.map(p => p.id);
      const allLots = productIds.length > 0
        ? await db.select({
            id: productLots.id,
            productId: productLots.productId,
            lotNumber: productLots.lotNumber,
            expiryDate: productLots.expiryDate,
            quantity: productLots.quantity,
            costPrice: productLots.costPrice,
            supplier: productLots.supplier,
            receivedDate: productLots.receivedDate,
          })
            .from(productLots)
            .where(sql`${productLots.productId} IN ${productIds}`)
            .orderBy(productLots.expiryDate)
        : [];

      // Group lots by product
      const lotsByProduct = new Map<string, typeof allLots>();
      allLots.forEach(lot => {
        if (!lotsByProduct.has(lot.productId)) {
          lotsByProduct.set(lot.productId, []);
        }
        lotsByProduct.get(lot.productId)!.push(lot);
      });

      // Attach lots to products
      const productsWithLots = productsData.map(product => {
        const lots = lotsByProduct.get(product.id) || [];
        const totalStock = lots.reduce((sum, lot) => sum + lot.quantity, 0);
        const finalStock = lots.length > 0 ? totalStock : product.currentStock || 0;
        return {
          ...product,
          lots,
          totalStock: finalStock,
          hasStock: finalStock > 0,
        };
      });

      // Sort: products with stock first, then by createdAt (newest first)
      productsWithLots.sort((a, b) => {
        if (a.hasStock !== b.hasStock) {
          return a.hasStock ? -1 : 1; // Products with stock first
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

      // DON'T filter out products without lots - show all products
      const paginatedProducts = productsWithLots.slice(offset, offset + limit);

      res.json({
        products: paginatedProducts,
        totalCount: productsData.length,
        page,
        limit,
        totalPages: Math.ceil(productsData.length / limit)
      });
    } catch (error: any) {
      console.error("[PRODUCTS] Error fetching products with lots:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/products/:id - Get single product
  app.get("/api/products/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const product = await db.select().from(products).where(eq(products.id, id)).limit(1);

      if (!product.length) {
        return res.status(404).json({ message: "Product not found" });
      }
      res.json({ product: product[0] });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/products - Create new product (protected)
  app.post("/api/products", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;

      // Get tenant and store info
      const tenantId = tc?.tenantId;
      const storeId = tc?.storeId;

      if (!tenantId && !tc?.isSuperAdmin) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const { sku, name, category, unit, costPrice, sellPrice, stockWarning, currentStock, status, expiryDate, expiryWarning, supplier, barcode, imageUrl } = req.body;

      if (!sku || !name || !category || !unit || !costPrice || !sellPrice) {
        return res.status(400).json({ message: "Missing required fields" });
      }

      const productId = `PROD-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      const stockValue = currentStock !== undefined ? parseInt(String(currentStock)) : 0;

      const newProduct = await db.insert(products).values({
        id: productId,
        sku,
        name,
        category,
        unit,
        costPrice,
        sellPrice,
        stockWarning: stockWarning || 10,
        currentStock: stockValue,
        status: (status as "active" | "inactive") || "active",
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        expiryWarning: expiryWarning || null,
        supplier: supplier || null,
        barcode: barcode || null,
        imageUrl: imageUrl || null,
        tenantId,  // ← NEW: Set tenant
        storeId,   // ← NEW: Set store
      }).returning();

      // Create inventory movement for initial stock WITH TENANT INFO
      if (stockValue > 0) {
        try {
          await db.insert(inventoryMovements).values({
            id: randomUUID(),
            productId,
            type: "IN",
            quantity: stockValue,
            notes: "Tồn kho ban đầu (thêm thủ công)",
            tenantId,
            storeId,
          });
        } catch (invError: any) {
          console.warn("[POST /api/products] Inventory movement warning:", invError.message);
        }
      }

      // Log activity
      await logActivity(
        req.session.user!.id,
        req.session.user!.username,
        "product_create",
        "product",
        newProduct[0].id,
        name,
        { sku, category, unit },
        req.ip
      );

      res.status(201).json({ product: newProduct[0], message: "Product created successfully" });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // PATCH /api/products/:id - Update product (protected)
  app.patch("/api/products/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { sku, name, category, unit, costPrice, sellPrice, stockWarning, status, expiryDate, expiryWarning, supplier, barcode, imageUrl } = req.body;

      // Get old product for logging
      const oldProduct = await db.select().from(products).where(eq(products.id, id)).limit(1);

      const updated = await db.update(products)
        .set({
          ...(sku && { sku }),
          ...(name && { name }),
          ...(category && { category }),
          ...(unit && { unit }),
          ...(costPrice !== undefined && { costPrice }),
          ...(sellPrice !== undefined && { sellPrice }),
          ...(stockWarning !== undefined && { stockWarning }),
          ...(status && { status: status as "active" | "inactive" }),
          ...(expiryDate !== undefined && { expiryDate: expiryDate ? new Date(expiryDate) : null }),
          ...(expiryWarning !== undefined && { expiryWarning }),
          ...(supplier !== undefined && { supplier }),
          ...(barcode !== undefined && { barcode }),
          ...(imageUrl !== undefined && { imageUrl }),
        })
        .where(eq(products.id, id))
        .returning();

      if (!updated.length) {
        return res.status(404).json({ message: "Product not found" });
      }

      // Log activity
      await logActivity(
        req.session.user!.id,
        req.session.user!.username,
        "product_update",
        "product",
        updated[0].id,
        updated[0].name,
        { sku: updated[0].sku, changes: req.body },
        req.ip
      );

      res.json({ product: updated[0], message: "Product updated successfully" });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // DELETE /api/products/:id - Delete product (protected)
  app.delete("/api/products/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      // Get product info before deleting for logging
      const product = await db.select().from(products).where(eq(products.id, id)).limit(1);

      await db.delete(products).where(eq(products.id, id));

      // Log activity
      if (product.length > 0) {
        await logActivity(
          req.session.user!.id,
          req.session.user!.username,
          "product_delete",
          "product",
          product[0].id,
          product[0].name,
          { sku: product[0].sku, category: product[0].category },
          req.ip
        );
      }

      res.json({ message: "Product deleted successfully" });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/products/bulk - Bulk import products from CSV
  app.post("/api/products/bulk", async (req: Request, res: Response) => {
    try {
      const { csvData } = req.body;
      console.log("[BULK IMPORT] Request received with", csvData?.length || 0, "rows");

      if (!Array.isArray(csvData) || csvData.length === 0) {
        console.log("[BULK IMPORT] Invalid data - not an array or empty");
        return res.status(400).json({ message: "CSV data is empty or invalid" });
      }

      const result = await importProductsFromCSV(csvData);
      console.log("[BULK IMPORT] Import completed:", result);

      // Log activity if user is authenticated
      if (req.session?.user) {
        await logActivity(
          req.session.user.id,
          req.session.user.username,
          "product_import",
          "product",
          undefined,
          `Import ${result.successful} sản phẩm`,
          {
            total: csvData.length,
            successful: result.successful,
            failed: result.failed,
            skippedDuplicates: result.skippedDuplicates,
          },
          req.ip
        );
      }

      res.json({
        message: "Bulk import completed",
        result: {
          successful: result.successful,
          failed: result.failed,
          skippedDuplicates: result.skippedDuplicates,
          errors: result.errors,
        },
      });
    } catch (error: any) {
      console.error("[BULK IMPORT] Error:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/products/export - Log product export activity
  app.post("/api/products/export", requireAuth, async (req: Request, res: Response) => {
    try {
      const { count } = req.body;

      // Log export activity
      await logActivity(
        req.session.user!.id,
        req.session.user!.username,
        "product_export",
        "product",
        undefined,
        `Export ${count || 0} sản phẩm`,
        { count: count || 0 },
        req.ip
      );

      res.json({ message: "Export activity logged" });
    } catch (error: any) {
      console.error("[EXPORT] Error:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // ============ PRODUCT LOTS ROUTES ============
  // Quản lý lô hàng cho sản phẩm

  // GET /api/products/:productId/lots - Get all lots for a product
  app.get("/api/products/:productId/lots", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { productId } = req.params;

      // Verify product ownership first
      const product = await db.select().from(products).where(eq(products.id, productId as string)).limit(1);
      if (!product.length) {
        return res.status(404).json({ message: "Không tìm thấy sản phẩm" });
      }
      if (!tc?.isSuperAdmin && product[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this product" });
      }

      const lots = await db.select({
        id: productLots.id,
        productId: productLots.productId,
        lotNumber: productLots.lotNumber,
        expiryDate: productLots.expiryDate,
        quantity: productLots.quantity,
        costPrice: productLots.costPrice,
        supplier: productLots.supplier,
        receivedDate: productLots.receivedDate,
        notes: productLots.notes,
        createdAt: productLots.createdAt,
      })
        .from(productLots)
        .where(eq(productLots.productId, productId as string))
        .orderBy(productLots.expiryDate); // FEFO: sắp hết hạn trước

      res.json({ lots });
    } catch (error: any) {
      console.error("[LOTS] Error fetching lots:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/products/:sku/lots/by-sku - Get lots by SKU (cho POS)
  app.get("/api/products/:sku/lots/by-sku", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { sku } = req.params;

      // First find product by SKU
      const product = await db.select({
        id: products.id,
        sku: products.sku,
        name: products.name,
        sellPrice: products.sellPrice,
        unit: products.unit,
        imageUrl: products.imageUrl,
        stockWarning: products.stockWarning,
        tenantId: products.tenantId,
      })
        .from(products)
        .where(eq(products.sku, sku as string))
        .limit(1);

      if (product.length === 0) {
        return res.status(404).json({ message: "Không tìm thấy sản phẩm" });
      }

      // Verify tenant ownership
      if (!tc?.isSuperAdmin && product[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this product" });
      }

      // Get lots for this product
      const lots = await db.select({
        id: productLots.id,
        productId: productLots.productId,
        lotNumber: productLots.lotNumber,
        expiryDate: productLots.expiryDate,
        quantity: productLots.quantity,
        costPrice: productLots.costPrice,
        supplier: productLots.supplier,
        receivedDate: productLots.receivedDate,
        notes: productLots.notes,
      })
        .from(productLots)
        .where(eq(productLots.productId, product[0].id))
        .orderBy(productLots.expiryDate);

      // Calculate total stock across all lots
      const totalStock = lots.reduce((sum, lot) => sum + lot.quantity, 0);

      res.json({
        product: product[0],
        lots,
        totalStock,
      });
    } catch (error: any) {
      console.error("[LOTS] Error fetching lots by SKU:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/lots/expiring - Get lots expiring soon (cho Dashboard)
  app.get("/api/lots/expiring", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { days = 30 } = req.query;
      const daysAhead = parseInt(days as string) || 30;

      // Build conditions
      const conditions = [
        sql`${productLots.expiryDate} IS NOT NULL`,
        sql`${productLots.expiryDate} <= NOW() + INTERVAL '${daysAhead} days'`,
        sql`${productLots.expiryDate} >= NOW()`, // Chưa hết hạn
        sql`${productLots.quantity} > 0` // Còn hàng
      ];

      // Add tenant filter for non-Super Admin users
      if (!tc?.isSuperAdmin && tc?.tenantId) {
        conditions.push(sql`${products.tenantId} = ${tc.tenantId}`);
      } else if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const expiringLots = await db.select({
        id: productLots.id,
        productId: productLots.productId,
        lotNumber: productLots.lotNumber,
        expiryDate: productLots.expiryDate,
        quantity: productLots.quantity,
        productName: products.name,
        productSku: products.sku,
        expiryWarning: products.expiryWarning,
      })
        .from(productLots)
        .innerJoin(products, eq(productLots.productId, products.id))
        .where(and(...conditions))
        .orderBy(productLots.expiryDate);

      res.json({ lots: expiringLots });
    } catch (error: any) {
      console.error("[LOTS] Error fetching expiring lots:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/lots - Add new lot (thường gọi khi nhập hàng)
  app.post("/api/lots", requireAuth, requirePermission("inventory.in"), async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const tenantId = tc?.tenantId;
      const storeId = tc?.storeId;
      const { productId, lotNumber, expiryDate, quantity, costPrice, supplier, notes } = req.body;

      if (!productId || !lotNumber || quantity === undefined || !costPrice) {
        return res.status(400).json({ message: "Thiếu thông tin bắt buộc" });
      }

      // Verify product ownership
      const product = await db.select().from(products).where(eq(products.id, productId)).limit(1);
      if (!product.length) {
        return res.status(404).json({ message: "Không tìm thấy sản phẩm" });
      }
      if (!tc?.isSuperAdmin && product[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this product" });
      }

      // Check if lot with same (productId, lotNumber, expiryDate) exists
      const existingLots = await db.select()
        .from(productLots)
        .where(
          and(
            eq(productLots.productId, productId),
            eq(productLots.lotNumber, lotNumber),
            expiryDate
              ? eq(productLots.expiryDate, expiryDate as string)
              : sql`${productLots.expiryDate} IS NULL`
          )
        );

      let lot;

      if (existingLots.length > 0) {
        // Merge into existing lot
        const existingLot = existingLots[0];
        const newQuantity = existingLot.quantity + quantity;
        lot = await db.update(productLots)
          .set({
            quantity: newQuantity,
            costPrice: costPrice, // Update cost price
            supplier: supplier || existingLot.supplier,
            notes: notes || existingLot.notes,
          })
          .where(eq(productLots.id, existingLot.id))
          .returning();

        // Create inventory movement for merged lot
        await db.insert(inventoryMovements).values({
          id: randomUUID(),
          productId,
          lotId: existingLot.id,
          type: "IN",
          quantity,
          notes: `Gộp lô: ${lotNumber} (+${quantity})`,
        });

        // Update products.current_stock
        await sqlClient`UPDATE products
          SET current_stock = COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = ${productId}::text), 0)
          WHERE id::text = ${productId}::text`;

        // Log activity
        await logActivity(
          req.session.user!.id,
          req.session.user!.username,
          "inventory_in",
          "lot",
          existingLot.id,
          `Gộp lô: ${lotNumber} (+${quantity})`,
          { productId, lotNumber, quantity, merged: true },
          req.ip
        );

        return res.json({
          lot: lot[0],
          message: "Đã gộp vào lô hiện có",
          merged: true,
        });
      }

      // Create new lot
      const lotId = `LOT-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      lot = await db.insert(productLots).values({
        id: lotId,
        productId,
        lotNumber,
        expiryDate: expiryDate || null,
        quantity,
        costPrice,
        supplier: supplier || null,
        notes: notes || null,
        tenantId,
        storeId,
      }).returning();

      // Create inventory movement
      await db.insert(inventoryMovements).values({
        id: randomUUID(),
        productId,
        lotId: lotId,
        type: "IN",
        quantity,
        notes: `Nhập lô: ${lotNumber}`,
        tenantId,
        storeId,
      });

      // Update products.current_stock
      await sqlClient`UPDATE products
        SET current_stock = COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = ${productId}::text), 0)
        WHERE id::text = ${productId}::text`;

      // Log activity
      await logActivity(
        req.session.user!.id,
        req.session.user!.username,
        "inventory_in",
        "lot",
        lotId,
        `Nhập lô mới: ${lotNumber}`,
        { productId, lotNumber, quantity, expiryDate },
        req.ip
      );

      res.status(201).json({
        lot: lot[0],
        message: "Đã tạo lô mới",
      });
    } catch (error: any) {
      console.error("[LOTS] Error creating lot:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // PATCH /api/lots/:id - Update lot quantity or details
  app.patch("/api/lots/:id", requireAuth, requirePermission("inventory.adjust"), async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;
      const { quantity, notes, lotNumber, expiryDate, costPrice } = req.body;

      // Get existing lot
      const existing = await db.select().from(productLots).where(eq(productLots.id, id)).limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ message: "Không tìm thấy lô hàng" });
      }

      // Verify tenant ownership via product
      const product = await db.select().from(products).where(eq(products.id, existing[0].productId)).limit(1);
      if (!product.length) {
        return res.status(404).json({ message: "Không tìm thấy sản phẩm" });
      }
      if (!tc?.isSuperAdmin && product[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this lot" });
      }

      // Calculate quantity difference for inventory movement
      const oldQuantity = existing[0].quantity;
      const quantityDiff = quantity !== undefined ? quantity - oldQuantity : 0;

      // Update lot
      const updateData: any = {};
      if (quantity !== undefined) updateData.quantity = quantity;
      if (notes !== undefined) updateData.notes = notes;
      if (lotNumber !== undefined) updateData.lotNumber = lotNumber;
      if (expiryDate !== undefined) updateData.expiryDate = expiryDate;
      if (costPrice !== undefined) updateData.costPrice = costPrice;

      const updated = await db.update(productLots)
        .set(updateData)
        .where(eq(productLots.id, id))
        .returning();

      // If quantity changed, create inventory movement
      if (quantityDiff !== 0) {
        await db.insert(inventoryMovements).values({
          id: randomUUID(),
          productId: existing[0].productId,
          lotId: id,
          type: quantityDiff > 0 ? "IN" : "OUT",
          quantity: Math.abs(quantityDiff),
          notes: `Điều chỉnh lô: ${existing[0].lotNumber}`,
        });

        // Update products.current_stock
        await sqlClient`UPDATE products
          SET current_stock = COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = ${existing[0].productId}::text), 0)
          WHERE id::text = ${existing[0].productId}::text`;
      }

      // Log activity
      await logActivity(
        req.session.user!.id,
        req.session.user!.username,
        "inventory_adjust",
        "lot",
        id,
        `Điều chỉnh lô: ${existing[0].lotNumber}`,
        { oldQuantity, newQuantity: quantity },
        req.ip
      );

      res.json({ lot: updated[0] });
    } catch (error: any) {
      console.error("[LOTS] Error updating lot:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // DELETE /api/lots/:id - Delete lot (only if quantity = 0)
  app.delete("/api/lots/:id", requireAuth, requirePermission("inventory.adjust"), async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;

      // Get existing lot
      const existing = await db.select().from(productLots).where(eq(productLots.id, id)).limit(1);
      if (existing.length === 0) {
        return res.status(404).json({ message: "Không tìm thấy lô hàng" });
      }

      // Verify tenant ownership via product
      const product = await db.select().from(products).where(eq(products.id, existing[0].productId)).limit(1);
      if (!product.length) {
        return res.status(404).json({ message: "Không tìm thấy sản phẩm" });
      }
      if (!tc?.isSuperAdmin && product[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this lot" });
      }

      if (existing[0].quantity > 0) {
        return res.status(400).json({ message: "Chỉ xóa lô đã hết hàng (quantity = 0)" });
      }

      await db.delete(productLots).where(eq(productLots.id, id));

      // Log activity
      await logActivity(
        req.session.user!.id,
        req.session.user!.username,
        "inventory_adjust",
        "lot",
        id,
        `Xóa lô: ${existing[0].lotNumber}`,
        { lotNumber: existing[0].lotNumber },
        req.ip
      );

      res.json({ message: "Đã xóa lô hàng" });
    } catch (error: any) {
      console.error("[LOTS] Error deleting lot:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // ============ INVENTORY ROUTES ============

  // GET /api/inventory/movements - Get all inventory movements
  app.get("/api/inventory/movements", async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { productId } = req.query;

      // Build query
      const baseQuery = db.select({
        id: inventoryMovements.id,
        productId: inventoryMovements.productId,
        productName: products.name,
        productSku: products.sku,
        type: inventoryMovements.type,
        quantity: inventoryMovements.quantity,
        notes: inventoryMovements.notes,
        timestamp: inventoryMovements.timestamp,
        tenantId: inventoryMovements.tenantId,
      })
        .from(inventoryMovements)
        .innerJoin(products, eq(inventoryMovements.productId, products.id));

      let movements;
      if (productId) {
        // If filtering by product, also verify tenant ownership
        const product = await db.select().from(products).where(eq(products.id, productId as string)).limit(1);
        if (!product.length) {
          return res.status(404).json({ message: "Product not found" });
        }
        if (!tc?.isSuperAdmin && product[0].tenantId !== tc?.tenantId) {
          return res.status(403).json({ message: "Forbidden - You don't have access to this product" });
        }
        movements = await baseQuery
          .where(eq(inventoryMovements.productId, productId as string))
          .orderBy(desc(inventoryMovements.timestamp));
      } else {
        // Filter by tenant if not Super Admin
        if (!tc?.isSuperAdmin && tc?.tenantId) {
          movements = await baseQuery
            .where(eq(inventoryMovements.tenantId, tc.tenantId))
            .orderBy(desc(inventoryMovements.timestamp));
        } else if (!tc?.isSuperAdmin && !tc?.tenantId) {
          return res.status(403).json({ message: "Forbidden - No tenant context" });
        } else {
          // Super Admin sees all
          movements = await baseQuery.orderBy(desc(inventoryMovements.timestamp));
        }
      }

      res.json({ movements });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/inventory/stock/:productId - Get current stock for a product
  app.get("/api/inventory/stock/:productId", async (req: Request, res: Response) => {
    try {
      const { productId } = req.params;

      const result = await db.select({
        totalStock: sql<number>`COALESCE(SUM(${inventoryMovements.quantity}), 0)`,
      })
        .from(inventoryMovements)
        .where(eq(inventoryMovements.productId, productId));

      res.json({
        productId,
        currentStock: result[0]?.totalStock || 0,
      });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/inventory/movements - Record a new inventory movement (protected)
  app.post("/api/inventory/movements", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const tenantId = tc?.tenantId;
      const storeId = tc?.storeId;
      const { productId, type, quantity, notes } = req.body;

      if (!productId || !type || quantity === undefined) {
        return res.status(400).json({ message: "Missing required fields" });
      }

      if (!["IN", "OUT", "ADJUST"].includes(type)) {
        return res.status(400).json({ message: "Invalid movement type" });
      }

      // Get product info and verify ownership
      const product = await db.select().from(products).where(eq(products.id, productId)).limit(1);
      if (!product.length) {
        return res.status(404).json({ message: "Product not found" });
      }
      if (!tc?.isSuperAdmin && product[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this product" });
      }

      // Adjust quantity sign for OUT and ADJUST types
      const finalQuantity = (type === "OUT" || type === "ADJUST") ? -Math.abs(quantity) : Math.abs(quantity);

      const movement = await db.insert(inventoryMovements).values({
        productId,
        type: type as "IN" | "OUT" | "ADJUST",
        quantity: finalQuantity,
        notes: notes || "",
        tenantId,
        storeId,
      }).returning();

      // Update current_stock in products table
      await sqlClient`UPDATE products
        SET current_stock = COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = ${productId}::text), 0)
        WHERE id::text = ${productId}::text`;

      // Log activity
      const actionMap: Record<string, "inventory_in" | "inventory_out" | "inventory_adjust"> = {
        "IN": "inventory_in",
        "OUT": "inventory_out",
        "ADJUST": "inventory_adjust",
      };

      if (product.length > 0) {
        await logActivity(
          req.session.user!.id,
          req.session.user!.username,
          actionMap[type],
          "inventory",
          productId,
          product[0].name,
          { sku: product[0].sku, type, quantity: finalQuantity, notes },
          req.ip
        );
      }

      res.status(201).json({ movement: movement[0], message: "Inventory movement recorded successfully" });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // ============ ORDER ROUTES ============

  // GET /api/orders - Get all orders with items (excluding cancelled)
  app.get("/api/orders", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;

      // Debug logging
      console.log('[GET /api/orders] tenantContext:', JSON.stringify({
        tenantId: tc?.tenantId,
        storeId: tc?.storeId,
        isSuperAdmin: tc?.isSuperAdmin,
        userId: tc?.userId,
      }));

      // Super Admin can see all orders (or filter by query param)
      // Tenant users can only see their tenant's orders
      const tenantFilter = tc?.isSuperAdmin
        ? (req.query.tenantId as string) || null
        : tc?.tenantId;

      console.log('[GET /api/orders] tenantFilter:', tenantFilter);

      if (!tenantFilter && !tc?.isSuperAdmin) {
        console.log('[GET /api/orders] 403 Forbidden - No tenant context');
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      // Build where clause
      const whereClause = tenantFilter
        ? and(ne(orders.status, "cancelled"), eq(orders.tenantId, tenantFilter))
        : ne(orders.status, "cancelled");

      // OPTIMIZATION: Fetch orders and items in 2 queries instead of N+1 queries
      // This reduces 100 orders from 101 queries to just 2 queries
      const allOrders = await db.select().from(orders)
        .where(whereClause)
        .orderBy(desc(orders.createdAt));
      console.log('[GET /api/orders] Found orders in database:', allOrders.length, 'with tenantFilter:', tenantFilter);

      // Fetch all items for these orders in a single query
      const orderIds = allOrders.map(o => o.id);

      // Build OR condition for all order IDs (Drizzle doesn't have a simple IN operator)
      const orderConditions = orderIds.map(id => eq(orderItems.orderId, id));
      const allItems = orderIds.length > 0
        ? await db.select({
            id: orderItems.id,
            orderId: orderItems.orderId,
            productId: orderItems.productId,
            productName: orderItems.productName,
            price: orderItems.price,
            originalPrice: orderItems.originalPrice,
            quantity: orderItems.quantity,
            subtotal: orderItems.subtotal,
            unit: orderItems.unit,
            productSku: orderItems.productSku,
          })
            .from(orderItems)
            .where(orderConditions.length > 1 ? or(...orderConditions) : orderConditions[0])
        : [];

      // Create a map for fast lookup: orderId -> items
      type OrderItem = {
        id: string;
        orderId: string;
        productId: string;
        productName: string;
        price: number;
        originalPrice: number | null;
        quantity: number;
        subtotal: number;
        unit: string;
        productSku: string | null;
      };
      const itemsMap = new Map<string, OrderItem[]>();
      for (const item of allItems) {
        const existingItems = itemsMap.get(item.orderId) || [];
        itemsMap.set(item.orderId, [...existingItems, item]);
      }

      // Combine orders with their items
      const ordersWithItems = allOrders.map(order => {
        const items = itemsMap.get(order.id) || [];
        return {
          orderId: order.id,
          customerName: order.customerName,
          paymentMethod: order.paymentMethod,
          items,
          subtotal: order.subtotal,
          tax: order.tax,
          discountAmount: order.discount,
          orderDiscountPercent: null, // Could be calculated if needed
          total: order.total,
          paidAmount: order.paidAmount ?? order.total,
          status: order.status,
          source: order.source || "POS",
          createdById: order.createdById,
          createdByName: order.createdByName,
          timestamp: order.createdAt,
        };
      });

      console.log('[GET /api/orders] Returning orders with items:', ordersWithItems.length);
      res.json({ orders: ordersWithItems });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch orders:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/orders/:id - Get single order with items
  app.get("/api/orders/:id", async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      console.log('[GET /api/orders/:id] Fetching order:', id);
      const order = await db.select().from(orders).where(eq(orders.id, id)).limit(1);

      if (!order.length) {
        console.log('[GET /api/orders/:id] Order NOT found:', id);
        return res.status(404).json({ message: "Order not found" });
      }

      console.log('[GET /api/orders/:id] Order found:', id);

      const items = await db.select({
        id: orderItems.id,
        productId: orderItems.productId,
        productName: orderItems.productName,
        price: orderItems.price,
        originalPrice: orderItems.originalPrice,
        quantity: orderItems.quantity,
        subtotal: orderItems.subtotal,
        unit: orderItems.unit,
        productSku: orderItems.productSku,
      })
        .from(orderItems)
        .where(eq(orderItems.orderId, id));

      res.json({
        order: {
          orderId: order[0].id,
          customerName: order[0].customerName,
          paymentMethod: order[0].paymentMethod,
          items,
          subtotal: order[0].subtotal,
          tax: order[0].tax,
          discountAmount: order[0].discount,
          orderDiscountPercent: null, // Could be calculated from discountAmount/subtotal if needed
          total: order[0].total,
          paidAmount: order[0].paidAmount ?? order[0].total,
          status: order[0].status,
          source: order[0].source || "POS",
          createdById: order[0].createdById,
          createdByName: order[0].createdByName,
          timestamp: order[0].createdAt,
        },
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch single order:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/orders - Create new order (protected)
  app.post("/api/orders", requireAuth, async (req: Request, res: Response) => {
    try {
      const { customerName, paymentMethod, items: cartItems, subtotal, tax, total, discountAmount, orderDiscountPercent, paidAmount } = req.body;

      console.log('[POST /api/orders] Request body:', JSON.stringify({ customerName, paymentMethod, itemsCount: cartItems?.length, subtotal, tax, total, discountAmount, orderDiscountPercent, paidAmount }, null, 2));
      console.log('[POST /api/orders] Cart items:', JSON.stringify(cartItems, null, 2));

      if (!paymentMethod || !cartItems || cartItems.length === 0) {
        console.log('[POST /api/orders] Missing required fields:', { paymentMethod, cartItems });
        return res.status(400).json({ message: "Missing required fields" });
      }

      if (!["cash", "card", "transfer", "debt"].includes(paymentMethod)) {
        console.log('[POST /api/orders] Invalid payment method:', paymentMethod);
        return res.status(400).json({ message: "Invalid payment method" });
      }

      // Validate paidAmount
      const finalPaidAmount = paidAmount !== undefined ? Number(paidAmount) : total;
      if (finalPaidAmount > total) {
        return res.status(400).json({ message: "Số tiền khách trả không được vượt hơn tổng tiền đơn hàng" });
      }

      // For debt orders, find or create customer
      let customerId = null;
      const tc = (req as any).tenantContext;
      const tenantId = tc?.tenantId;
      const storeId = tc?.storeId;

      if (paymentMethod === "debt" && customerName?.trim()) {
        // Try to find existing customer by name AND TENANT
        let customerQuery = db.select().from(customers).where(eq(customers.name, customerName.trim()));
        if (tenantId) {
          customerQuery = customerQuery.where(eq(customers.tenantId, tenantId));
        }
        const existingCustomer = await customerQuery.limit(1);

        if (existingCustomer.length > 0) {
          customerId = existingCustomer[0].id;
        } else {
          // Create new customer WITH TENANT INFO
          const [newCustomer] = await db.insert(customers)
            .values({
              name: customerName.trim(),
              phone: null,
              totalDebt: 0,
              totalPaid: 0,
              updatedAt: new Date(),
              tenantId,  // ← NEW: Set tenant
              storeId,   // ← NEW: Set store
            })
            .returning();
          customerId = newCustomer.id;
        }
        console.log('[POST /api/orders] Debt order - customerId:', customerId);
      }

      // Get and increment order counter atomically
      // First, ensure counter exists
      const existingCounter = await db.select().from(orderCounter).where(eq(orderCounter.id, 1)).limit(1);
      if (existingCounter.length === 0) {
        await db.insert(orderCounter).values({ id: 1, counter: 0 });
      }

      // Increment and get new counter value
      const updatedCounter = await db
        .update(orderCounter)
        .set({ counter: sql`${orderCounter.counter} + 1` })
        .where(eq(orderCounter.id, 1))
        .returning();

      const orderNumber = updatedCounter[0].counter;
      const orderId = `Pospip${orderNumber}`;

      console.log('[POST /api/orders] Creating order:', orderId);

      // Validate cart items before insert
      const validatedItems = cartItems.map((item: any) => {
        if (!item.productId || !item.productName || item.price === undefined || !item.quantity) {
          console.error('[POST /api/orders] Invalid item:', item);
          throw new Error(`Invalid cart item: missing required fields. Item: ${JSON.stringify(item)}`);
        }
        const itemSubtotal = item.price * item.quantity;
        return {
          orderId,
          productId: item.productId,
          lotId: item.lotId || null,
          lotNumber: item.lotNumber || null,
          lotExpiryDate: item.lotExpiryDate || null,
          productName: item.productName,
          productSku: item.productSku || "",
          price: item.price,
          originalPrice: item.originalPrice || null,
          quantity: item.quantity,
          subtotal: itemSubtotal,
          unit: item.unit || "cái",
        };
      });

      console.log('[POST /api/orders] Inserting order items:', validatedItems.length);
      console.log('[POST /api/orders] Validated items:', JSON.stringify(validatedItems, null, 2));

      // Check stock availability before creating order
      const outOfStockItems: { productName: string; productSku: string; available: number; requested: number }[] = [];

      for (const item of validatedItems) {
        // If item has lotId, check stock in that specific lot
        if (item.lotId) {
          const lotStock = await db.select()
            .from(productLots)
            .where(eq(productLots.id, item.lotId))
            .limit(1);

          if (lotStock.length === 0 || lotStock[0].quantity < item.quantity) {
            outOfStockItems.push({
              productName: item.productName,
              productSku: item.productSku,
              available: lotStock.length > 0 ? lotStock[0].quantity : 0,
              requested: item.quantity
            });
          }
        } else {
          // No lot specified - check total product stock
          const stockResult = await sqlClient`
            SELECT COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = ${item.productId}::text), 0) as current_stock
          `;
          const currentStock = Number(stockResult[0]?.current_stock || 0);

          if (currentStock < item.quantity) {
            outOfStockItems.push({
              productName: item.productName,
              productSku: item.productSku,
              available: currentStock,
              requested: item.quantity
            });
          }
        }
      }
      
      // If any items are out of stock, reject the order
      if (outOfStockItems.length > 0) {
        console.log('[POST /api/orders] Insufficient stock:', outOfStockItems);
        return res.status(400).json({
          message: "Không đủ hàng trong kho",
          outOfStockItems
        });
      }

      // Use postgres-js transaction helper - use sql.begin()
      await sqlClient.begin(async (sql) => {
        // Get user info from session AND tenant context
        const userId = req.session?.user?.id;
        const userName = req.session?.user?.name || req.session?.user?.username;
        const tc = (req as any).tenantContext;
        const tenantId = tc?.tenantId;
        const storeId = tc?.storeId;

        // Debug logging
        console.log('[POST /api/orders] Creating order with tenantContext:', JSON.stringify({
          tenantId,
          storeId,
          isSuperAdmin: tc?.isSuperAdmin,
          userId,
        }));

        if (!tenantId && !tc?.isSuperAdmin) {
          throw new Error("No tenant context");
        }

        // Insert order WITH TENANT INFO
        await sql`INSERT INTO orders (id, customer_id, customer_name, payment_method, subtotal, tax, discount, total, paid_amount, status, source, created_by_id, created_by_name, tenant_id, store_id, created_at)
          VALUES (${orderId}, ${customerId}, ${customerName || "Guest"}, ${paymentMethod}, ${subtotal}, ${tax || 0}, ${discountAmount || 0}, ${total}, ${finalPaidAmount}, 'completed', 'POS', ${userId || null}, ${userName || null}, ${tenantId || null}, ${storeId || null}, NOW())`;

        console.log('[POST /api/orders] Order INSERTED with tenant_id:', tenantId, 'store_id:', storeId);

        // Insert order items using raw SQL (with lot info)
        for (const item of validatedItems) {
          await sql`INSERT INTO order_items (id, order_id, product_id, lot_id, lot_number, lot_expiry_date, product_name, quantity, price, original_price, subtotal, unit, product_sku)
            VALUES (${randomUUID()}, ${item.orderId}, ${item.productId}, ${item.lotId}, ${item.lotNumber}, ${item.lotExpiryDate}, ${item.productName}, ${item.quantity}, ${item.price}, ${item.originalPrice}, ${item.subtotal}, ${item.unit}, ${item.productSku})`;
        }

        console.log('[POST /api/orders] All order items INSERTED successfully:', validatedItems.length, 'items');

        // Deduct inventory for each sold item (create OUT movements) WITH TENANT INFO
        for (const item of validatedItems) {
          // If item has lotId, deduct from that specific lot
          if (item.lotId) {
            // Deduct from product_lots table
            await sql`UPDATE product_lots
              SET quantity = quantity - ${item.quantity}
              WHERE id = ${item.lotId}`;

            // Create inventory movement with lot tracking AND TENANT INFO
            await sql`INSERT INTO inventory_movements (id, product_id, lot_id, type, quantity, notes, timestamp, tenant_id, store_id)
              VALUES (${randomUUID()}, ${item.productId}, ${item.lotId}, 'OUT', ${-item.quantity}, ${'Bán hàng - Đơn ' + orderId + ' - Lô: ' + (item.lotNumber || 'N/A')}, NOW(), ${tenantId || null}, ${storeId || null})`;
          } else {
            // No lot specified - create generic inventory movement WITH TENANT INFO
            await sql`INSERT INTO inventory_movements (id, product_id, type, quantity, notes, timestamp, tenant_id, store_id)
              VALUES (${randomUUID()}, ${item.productId}, 'OUT', ${-item.quantity}, ${'Bán hàng - Đơn ' + orderId}, NOW(), ${tenantId || null}, ${storeId || null})`;
          }

          // Update current_stock in products table (sum of all movements)
          await sql`UPDATE products
            SET current_stock = COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = ${item.productId}::text), 0)
            WHERE id::text = ${item.productId}::text`;
        }

        console.log('[POST /api/orders] Inventory deducted for', validatedItems.length, 'items');
      });

      console.log('[POST /api/orders] Transaction COMMITTED successfully');

      // CRITICAL: Verify order was actually saved to database
      const verifyOrder = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
      console.log('[POST /api/orders] VERIFICATION: Order exists in DB?', verifyOrder.length > 0);

      if (verifyOrder.length === 0) {
        console.error('[POST /api/orders] CRITICAL ERROR: Transaction completed but order not found in database!');
        throw new Error("Order was not saved to database after transaction commit");
      }

      // Also verify order items
      const verifyItems = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
      console.log('[POST /api/orders] VERIFICATION: Order items count:', verifyItems.length, '(expected:', validatedItems.length, ')');

      // Update customer totalDebt if this is a debt order
      if (paymentMethod === "debt" && customerId) {
        await db.update(customers)
          .set({
            totalDebt: sql`${customers.totalDebt} + ${total}`,
            updatedAt: new Date(),
          })
          .where(eq(customers.id, customerId));
        console.log('[POST /api/orders] Updated customer totalDebt for customerId:', customerId);
      }

      // Log order creation activity
      const userId = req.session?.user?.id;
      const userName = req.session?.user?.name || req.session?.user?.username;
      const ipAddress = req.ip || req.socket.remoteAddress;
      await logActivity(
        userId || "unknown",
        userName || "unknown",
        "order_create",
        "order",
        orderId,
        customerName || "Guest",
        {
          orderId,
          customerName: customerName || "Guest",
          paymentMethod,
          subtotal,
          tax: tax || 0,
          total,
          paidAmount: finalPaidAmount,
          debt: total - finalPaidAmount,
          itemsCount: validatedItems.length,
          items: validatedItems.map(item => ({
            productId: item.productId,
            productName: item.productName,
            quantity: item.quantity,
            price: item.price,
            subtotal: item.subtotal,
          })),
        },
        ipAddress
      );

      res.status(201).json({
        orderId,
        message: "Order created successfully",
      });
    } catch (error: any) {
      console.error('[POST /api/orders] ERROR:', error);
      console.error('[POST /api/orders] ERROR stack:', error.stack);
      res.status(500).json({ message: error.message });
    }
  });

  // DELETE /api/orders/:id - Delete order WITHOUT restoring inventory (protected)
  app.delete("/api/orders/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      // Get order details before deletion for logging
      const orderData = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (orderData.length === 0) {
        return res.status(404).json({ message: "Order not found" });
      }
      const order = orderData[0];

      // Get order items before deletion for logging
      const itemsData = await db.select().from(orderItems).where(eq(orderItems.orderId, id));

      // Get user info from session
      const userId = req.session?.user?.id;
      const userName = req.session?.user?.name || req.session?.user?.username;
      const ipAddress = req.ip || req.socket.remoteAddress;

      // Delete order (order items will be deleted via cascade)
      await db.delete(orders).where(eq(orders.id, id));

      // Log order deletion activity
      await logActivity(
        userId || "unknown",
        userName || "unknown",
        "order_delete",
        "order",
        id,
        order.customerName || "Guest",
        {
          orderId: id,
          customerName: order.customerName || "Guest",
          paymentMethod: order.paymentMethod,
          subtotal: order.subtotal,
          tax: order.tax,
          total: order.total,
          status: order.status,
          itemsCount: itemsData.length,
        },
        ipAddress
      );

      res.json({ message: "Order deleted successfully" });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/orders/:id/return - Return items to inventory (protected)
  app.post("/api/orders/:id/return", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      console.log('[POST /api/orders/:id/return] Returning order:', id);

      // Get order details
      const orderData = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (orderData.length === 0) {
        console.log('[POST /api/orders/:id/return] Order not found:', id);
        return res.status(404).json({ message: "Order not found" });
      }
      const order = orderData[0];
      console.log('[POST /api/orders/:id/return] Current order status:', order.status);

      // Check if order is already cancelled/returned
      if (order.status === "cancelled") {
        console.log('[POST /api/orders/:id/return] Order already cancelled');
        return res.status(400).json({ message: "Order has already been returned" });
      }

      // Get order items
      const itemsData = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
      console.log('[POST /api/orders/:id/return] Items to return:', itemsData.length);

      // Get user info from session
      const userId = req.session?.user?.id;
      const userName = req.session?.user?.name || req.session?.user?.username;
      const ipAddress = req.ip || req.socket.remoteAddress;

      // Use transaction to return inventory and update order status
      await sqlClient.begin(async (sql) => {
        // Restore inventory for each item (create IN movements and update product current_stock)
        for (const item of itemsData) {
          // If item has lotId, restore to that specific lot
          if (item.lotId) {
            // Restore quantity to product_lots table
            await sql`UPDATE product_lots
              SET quantity = quantity + ${item.quantity}
              WHERE id = ${item.lotId}`;

            // Create inventory movement with lot tracking
            await sql`INSERT INTO inventory_movements (id, product_id, lot_id, type, quantity, notes, timestamp)
              VALUES (${randomUUID()}, ${item.productId}, ${item.lotId}, 'IN', ${item.quantity}, ${'Trả hàng - Đơn ' + id + ' - Lô: ' + (item.lotNumber || 'N/A')}, NOW())`;
          } else {
            // No lot specified - create generic inventory movement
            await sql`INSERT INTO inventory_movements (id, product_id, type, quantity, notes, timestamp)
              VALUES (${randomUUID()}, ${item.productId}, 'IN', ${item.quantity}, ${'Trả hàng - Đơn ' + id}, NOW())`;
          }

          // Update current_stock in products table
          await sql`UPDATE products
            SET current_stock = COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = ${item.productId}::text), 0)
            WHERE id::text = ${item.productId}::text`;
        }

        // Update order status to cancelled
        await sql`UPDATE orders SET status = 'cancelled' WHERE id = ${id}`;
        console.log('[POST /api/orders/:id/return] Updated status to cancelled for order:', id);
      });

      console.log('[POST /api/orders/:id/return] Transaction committed');

      // Log order return activity
      await logActivity(
        userId || "unknown",
        userName || "unknown",
        "order_return",
        "order",
        id,
        order.customerName || "Guest",
        {
          orderId: id,
          customerName: order.customerName || "Guest",
          paymentMethod: order.paymentMethod,
          subtotal: order.subtotal,
          tax: order.tax,
          total: order.total,
          itemsCount: itemsData.length,
          itemsReturned: itemsData.length,
        },
        ipAddress
      );

      console.log('[POST /api/orders/:id/return] Return completed successfully');
      res.json({ message: "Order returned successfully", itemsReturned: itemsData.length });
    } catch (error: any) {
      console.error('[POST /api/orders/:id/return] ERROR:', error);
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/orders/:id/settle-debt - Settle debt for an order (protected)
  app.post("/api/orders/:id/settle-debt", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { paidAmount, complete = false } = req.body;
      console.log('[POST /api/orders/:id/settle-debt] Settling debt for order:', id, 'paidAmount:', paidAmount, 'complete:', complete);

      // Get order details
      const orderData = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (orderData.length === 0) {
        console.log('[POST /api/orders/:id/settle-debt] Order not found:', id);
        return res.status(404).json({ message: "Order not found" });
      }
      const order = orderData[0];
      console.log('[POST /api/orders/:id/settle-debt] Current paid_amount:', order.paidAmount, 'total:', order.total);

      // Get user info from session
      const userId = req.session?.user?.id;
      const userName = req.session?.user?.name || req.session?.user?.username;
      const ipAddress = req.ip || req.socket.remoteAddress;

      const currentPaid = order.paidAmount || 0;
      let newPaidAmount = currentPaid;

      if (complete) {
        // Complete debt: set paid_amount to total
        newPaidAmount = order.total;
      } else if (paidAmount !== undefined) {
        // Add the payment amount to current paid amount
        const additionalAmount = Number(paidAmount);
        if (additionalAmount <= 0) {
          return res.status(400).json({ message: "Số tiền trả phải lớn hơn 0" });
        }
        newPaidAmount = currentPaid + additionalAmount;
        if (newPaidAmount > order.total) {
          return res.status(400).json({ message: "Tổng số tiền trả không được vượt quá tổng tiền đơn hàng" });
        }
      } else {
        return res.status(400).json({ message: "Vui lòng cung cấp số tiền trả hoặc chọn hoàn tất công nợ" });
      }

      // Check if amount actually changed
      if (newPaidAmount === currentPaid) {
        return res.status(400).json({ message: "Số tiền trả không thay đổi" });
      }

      // Update paid_amount
      const updated = await db.update(orders)
        .set({ paidAmount: newPaidAmount })
        .where(eq(orders.id, id))
        .returning();

      console.log('[POST /api/orders/:id/settle-debt] Updated paid_amount from', currentPaid, 'to', newPaidAmount);

      // Log settle debt activity
      await logActivity(
        userId || "unknown",
        userName || "unknown",
        "order_settle_debt",
        "order",
        id,
        order.customerName || "Guest",
        {
          orderId: id,
          customerName: order.customerName || "Guest",
          paymentMethod: order.paymentMethod,
          previousPaidAmount: currentPaid,
          newPaidAmount: newPaidAmount,
          addedAmount: newPaidAmount - currentPaid,
          total: order.total,
          completed: newPaidAmount >= order.total,
        },
        ipAddress
      );

      res.json({
        message: complete ? "Đã hoàn tất công nợ thành công" : "Đã cập nhật số tiền trả thành công",
        orderId: id,
        previousPaidAmount: currentPaid,
        newPaidAmount: newPaidAmount,
        addedAmount: newPaidAmount - currentPaid,
        remainingDebt: order.total - newPaidAmount,
        isComplete: newPaidAmount >= order.total,
      });
    } catch (error: any) {
      console.error('[POST /api/orders/:id/settle-debt] ERROR:', error);
      res.status(500).json({ message: error.message });
    }
  });

  // ============ BULK ORDERS ROUTES ============

  // POST /api/orders/bulk - Import multiple orders from Excel/CSV (protected)
  app.post("/api/orders/bulk", requireAuth, async (req: Request, res: Response) => {
    try {
      const { items } = req.body;

      console.log('[POST /api/orders/bulk] Importing bulk orders:', items?.length, 'items');

      if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ message: "Dữ liệu không hợp lệ. Phải có ít nhất 1 dòng." });
      }

      // Validate each item has required fields
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item.sku) {
          return res.status(400).json({ message: `Dòng ${i + 1}: Thiếu SKU` });
        }
        if (!item.quantity || item.quantity <= 0) {
          return res.status(400).json({ message: `Dòng ${i + 1}: Số lượng phải lớn hơn 0` });
        }
        if (!item.price || item.price <= 0) {
          return res.status(400).json({ message: `Dòng ${i + 1}: Đơn giá phải lớn hơn 0` });
        }
      }

      // Process bulk import
      const result = await handleBulkOrderImport(items, req);

      // Log bulk import activity
      const userId = (req.session as any)?.user?.id;
      const userName = (req.session as any)?.user?.name || (req.session as any)?.user?.username;
      const ipAddress = req.ip || req.socket.remoteAddress;
      await logActivity(
        userId || "unknown",
        userName || "unknown",
        "order_create",
        "bulk_orders",
        undefined,
        `Import ${result.importedCount} items thành công`,
        {
          importedCount: result.importedCount,
          failedCount: result.failedCount,
          orderCount: result.importedOrders.length,
        },
        ipAddress
      );

      res.json(result);
    } catch (error: any) {
      console.error('[POST /api/orders/bulk] ERROR:', error);
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/orders/bulk/validate - Validate bulk order data before import (protected)
  app.post("/api/orders/bulk/validate", requireAuth, async (req: Request, res: Response) => {
    try {
      const { items } = req.body;

      if (!items || !Array.isArray(items)) {
        return res.status(400).json({ message: "Dữ liệu không hợp lệ" });
      }

      // Import validateAndGetProducts function
      const { validateAndGetProducts } = await import("./bulk-orders");

      // Validate items
      const { validItems, errors } = await validateAndGetProducts(items);

      res.json({
        valid: validItems.length,
        invalid: errors.length,
        errors,
      });
    } catch (error: any) {
      console.error('[POST /api/orders/bulk/validate] ERROR:', error);
      res.status(500).json({ message: error.message });
    }
  });

  // ============ ACTIVITY LOGS ROUTES ============

  // GET /api/activity-logs - Get activity logs with filters (protected)
  app.get("/api/activity-logs", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const {
        action,
        entityType,
        userId,
        startDate,
        endDate,
        limit = "100",
        offset = "0",
      } = req.query;

      // Check tenant context
      if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const conditions = [];

      // Add tenant filter for non-Super Admin users
      if (!tc?.isSuperAdmin && tc?.tenantId) {
        conditions.push(eq(activityLogs.tenantId, tc.tenantId));
      }

      if (action && typeof action === "string") {
        conditions.push(eq(activityLogs.action, action as any));
      }
      if (entityType && typeof entityType === "string") {
        conditions.push(eq(activityLogs.entityType, entityType));
      }
      if (userId && typeof userId === "string") {
        conditions.push(eq(activityLogs.userId, userId));
      }
      if (startDate && typeof startDate === "string") {
        conditions.push(gte(activityLogs.createdAt, new Date(startDate)));
      }
      if (endDate && typeof endDate === "string") {
        conditions.push(lte(activityLogs.createdAt, new Date(endDate)));
      }

      const baseQuery = db.select().from(activityLogs);

      let logs;
      if (conditions.length > 0) {
        logs = await baseQuery
          .where(and(...conditions))
          .orderBy(desc(activityLogs.createdAt))
          .limit(Number(limit))
          .offset(Number(offset));
      } else {
        logs = await baseQuery
          .orderBy(desc(activityLogs.createdAt))
          .limit(Number(limit))
          .offset(Number(offset));
      }

      // Get total count
      const countConditions = [];
      if (!tc?.isSuperAdmin && tc?.tenantId) {
        countConditions.push(eq(activityLogs.tenantId, tc.tenantId));
      }
      const countResult = await db
        .select({ count: sql<number>`count(*)` })
        .from(activityLogs)
        .where(countConditions.length > 0 ? and(...countConditions) : undefined);

      res.json({
        logs,
        total: countResult[0]?.count || 0,
        limit: Number(limit),
        offset: Number(offset),
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch activity logs:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/activity-logs/stats - Get activity statistics (protected)
  app.get("/api/activity-logs/stats", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;

      // Check tenant context
      if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      // Get today's date at midnight
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Build base query with tenant filter
      let query = db.select({
        action: activityLogs.action,
        count: sql<number>`count(*)`,
      })
        .from(activityLogs)
        .where(gte(activityLogs.createdAt, today));

      // Add tenant filter for non-Super Admin users
      if (!tc?.isSuperAdmin && tc?.tenantId) {
        query = query.where(eq(activityLogs.tenantId, tc.tenantId));
      }

      // Get stats by action type
      const actionStats = await query
        .groupBy(activityLogs.action);

      // Get total count today
      let todayCountQuery = db
        .select({ count: sql<number>`count(*)` })
        .from(activityLogs)
        .where(gte(activityLogs.createdAt, today));

      // Add tenant filter for non-Super Admin users
      if (!tc?.isSuperAdmin && tc?.tenantId) {
        todayCountQuery = todayCountQuery.where(eq(activityLogs.tenantId, tc.tenantId));
      }
      const todayCount = await todayCountQuery;

      // Get top users today
      let userStatsQuery = db
        .select({
          username: activityLogs.username,
          count: sql<number>`count(*)`,
        })
        .from(activityLogs)
        .where(gte(activityLogs.createdAt, today))
        .groupBy(activityLogs.username)
        .orderBy(desc(sql`count(*)`))
        .limit(5);

      // Add tenant filter for non-Super Admin users
      if (!tc?.isSuperAdmin && tc?.tenantId) {
        userStatsQuery = db
          .select({
            username: activityLogs.username,
            count: sql<number>`count(*)`,
          })
          .from(activityLogs)
          .where(and(gte(activityLogs.createdAt, today), eq(activityLogs.tenantId, tc.tenantId)))
          .groupBy(activityLogs.username)
          .orderBy(desc(sql`count(*)`))
          .limit(5);
      }
      const userStats = await userStatsQuery;

      res.json({
        today: {
          total: todayCount[0]?.count || 0,
          byAction: actionStats,
          topUsers: userStats,
        },
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch activity stats:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // ============ SALES REPORT ROUTES ============

  // GET /api/reports/sales - Get sales report data with profit (protected)
  app.get("/api/reports/sales", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { startDate, endDate, status, source } = req.query;

      // Build date conditions
      let dateCondition = "";
      const params: any[] = [];

      // Add tenant filter for non-Super Admin users
      if (!tc?.isSuperAdmin && tc?.tenantId) {
        dateCondition += ` AND o.tenant_id = $${params.length + 1}`;
        params.push(tc.tenantId);
      } else if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      if (startDate && typeof startDate === "string") {
        dateCondition += ` AND o.created_at >= $${params.length + 1}`;
        params.push(new Date(startDate));
      }
      if (endDate && typeof endDate === "string") {
        const endDateTime = new Date(endDate);
        endDateTime.setHours(23, 59, 59, 999);
        dateCondition += ` AND o.created_at <= $${params.length + 1}`;
        params.push(endDateTime);
      }
      if (status && typeof status === "string" && status !== "all") {
        dateCondition += ` AND o.status = $${params.length + 1}`;
        params.push(status);
      }
      if (source && typeof source === "string" && source !== "all") {
        dateCondition += ` AND o.source = $${params.length + 1}`;
        params.push(source);
      }

      // 1. Summary stats with profit calculation
      // Use LEFT JOIN for products to avoid missing order_items if product is deleted
      // Revenue is calculated from paid_amount (actual cash received), not total (billed amount)
      const summaryQuery = `
        SELECT
          COUNT(DISTINCT o.id) as "totalOrders",
          COALESCE(SUM(o.paid_amount), 0) as "totalRevenue",
          COALESCE(SUM(o.discount), 0) as "totalDiscount",
          COALESCE(SUM(COALESCE(p.cost_price, oi.price * 0.7) * oi.quantity), 0) as "totalCost",
          COALESCE(SUM(o.total), 0) as "totalBilled"
        FROM orders o
        INNER JOIN order_items oi ON o.id = oi.order_id
        LEFT JOIN products p ON oi.product_id = p.id
        WHERE o.status != 'cancelled'
        ${dateCondition}
      `;

      const summaryResult = await sqlClient.unsafe(summaryQuery, params);
      const summary = summaryResult[0] || { totalOrders: 0, totalRevenue: 0, totalDiscount: 0, totalCost: 0 };

      const totalRevenue = Number(summary.totalRevenue) || 0;
      const totalCost = Number(summary.totalCost) || 0;
      const totalProfit = totalRevenue - totalCost;
      const profitMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

      // 2. By category report
      const categoryQuery = `
        SELECT
          COALESCE(p.category, 'Chưa phân loại') as "category",
          COALESCE(SUM(o.paid_amount), 0) as "revenue",
          COALESCE(SUM(COALESCE(p.cost_price, oi.price * 0.7) * oi.quantity), 0) as "cost",
          COALESCE(SUM(oi.quantity), 0) as "quantity"
        FROM orders o
        INNER JOIN order_items oi ON o.id = oi.order_id
        LEFT JOIN products p ON oi.product_id = p.id
        WHERE o.status != 'cancelled'
        ${dateCondition}
        GROUP BY p.category
        ORDER BY revenue DESC
      `;

      const categoryResult = await sqlClient.unsafe(categoryQuery, params);
      const byCategory = categoryResult.map((row: any) => {
        const revenue = Number(row.revenue) || 0;
        const cost = Number(row.cost) || 0;
        const profit = revenue - cost;
        return {
          category: row.category,
          revenue,
          cost,
          profit,
          margin: revenue > 0 ? (profit / revenue) * 100 : 0,
          quantity: Number(row.quantity) || 0,
        };
      });

      // 3. Top products
      const topProductsQuery = `
        SELECT
          oi.product_name as "productName",
          oi.product_sku as "sku",
          COALESCE(p.category, 'Chưa phân loại') as "category",
          COALESCE(SUM(oi.quantity), 0) as "quantity",
          COALESCE(SUM(oi.subtotal), 0) as "revenue",
          COALESCE(SUM(COALESCE(p.cost_price, oi.price * 0.7) * oi.quantity), 0) as "cost"
        FROM orders o
        INNER JOIN order_items oi ON o.id = oi.order_id
        LEFT JOIN products p ON oi.product_id = p.id
        WHERE o.status != 'cancelled'
        ${dateCondition}
        GROUP BY oi.product_name, oi.product_sku, p.category
        ORDER BY revenue DESC
        LIMIT 20
      `;

      const topProductsResult = await sqlClient.unsafe(topProductsQuery, params);
      const topProducts = topProductsResult.map((row: any) => {
        const revenue = Number(row.revenue) || 0;
        const cost = Number(row.cost) || 0;
        const profit = revenue - cost;
        return {
          productName: row.productName,
          sku: row.sku,
          category: row.category,
          quantity: Number(row.quantity) || 0,
          revenue,
          cost,
          profit,
          margin: revenue > 0 ? (profit / revenue) * 100 : 0,
        };
      });

      // 4. Daily data for chart
      const dailyQuery = `
        SELECT
          DATE(o.created_at) as "date",
          COUNT(DISTINCT o.id) as "orders",
          COALESCE(SUM(o.paid_amount), 0) as "revenue",
          COALESCE(SUM(COALESCE(p.cost_price, oi.price * 0.7) * oi.quantity), 0) as "cost"
        FROM orders o
        INNER JOIN order_items oi ON o.id = oi.order_id
        LEFT JOIN products p ON oi.product_id = p.id
        WHERE o.status != 'cancelled'
        ${dateCondition}
        GROUP BY DATE(o.created_at)
        ORDER BY date ASC
      `;

      const dailyResult = await sqlClient.unsafe(dailyQuery, params);
      const dailyData = dailyResult.map((row: any) => {
        const revenue = Number(row.revenue) || 0;
        const cost = Number(row.cost) || 0;
        return {
          date: row.date,
          orders: Number(row.orders) || 0,
          revenue,
          cost,
          profit: revenue - cost,
        };
      });

      // 5. Get total quantity
      const quantityQuery = `
        SELECT COALESCE(SUM(oi.quantity), 0) as "totalQuantity"
        FROM orders o
        INNER JOIN order_items oi ON o.id = oi.order_id
        WHERE o.status != 'cancelled'
        ${dateCondition}
      `;

      const quantityResult = await sqlClient.unsafe(quantityQuery, params);
      const totalQuantity = Number(quantityResult[0]?.totalQuantity) || 0;

      res.json({
        summary: {
          totalRevenue,
          totalCost,
          totalProfit,
          profitMargin,
          totalOrders: Number(summary.totalOrders) || 0,
          totalQuantity,
          totalDiscount: Number(summary.totalDiscount) || 0,
          averageOrderValue: Number(summary.totalOrders) > 0
            ? Math.round(totalRevenue / Number(summary.totalOrders))
            : 0,
        },
        byCategory,
        topProducts,
        dailyData,
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch sales report:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/reports/sales/export - Export sales report as Excel (protected)
  app.get("/api/reports/sales/export", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { startDate, endDate, status, source } = req.query;

      // Fetch data using the same logic as above
      let query = `
        SELECT
          o.id,
          o.customer_name,
          o.payment_method,
          o.subtotal,
          o.tax,
          o.discount,
          o.total,
          o.status,
          o.source,
          o.created_by_name,
          o.created_at,
          oi.product_name,
          oi.product_sku,
          oi.price,
          oi.quantity,
          oi.subtotal as item_subtotal
        FROM orders o
        INNER JOIN order_items oi ON o.id = oi.order_id
        WHERE o.status != 'cancelled'
      `;

      const params: any[] = [];

      // Add tenant filter for non-Super Admin users
      if (!tc?.isSuperAdmin && tc?.tenantId) {
        query += ` AND o.tenant_id = $${params.length + 1}`;
        params.push(tc.tenantId);
      } else if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      if (startDate && typeof startDate === "string") {
        query += ` AND o.created_at >= $${params.length + 1}`;
        params.push(new Date(startDate));
      }
      if (endDate && typeof endDate === "string") {
        const endDateTime = new Date(endDate);
        endDateTime.setHours(23, 59, 59, 999);
        query += ` AND o.created_at <= $${params.length + 1}`;
        params.push(endDateTime);
      }
      if (status && typeof status === "string" && status !== "all") {
        query += ` AND o.status = $${params.length + 1}`;
        params.push(status);
      }
      if (source && typeof source === "string" && source !== "all") {
        query += ` AND o.source = $${params.length + 1}`;
        params.push(source);
      }

      query += ` ORDER BY o.created_at DESC, oi.id`;

      const reportData = await sqlClient.unsafe(query, params);

      // Format data for Excel (16 columns matching the template)
      const excelData = reportData.map((row: any) => {
        const date = new Date(row.created_at);
        const formattedDate = `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;

        const statusMap: Record<string, string> = {
          completed: "Hoàn thành",
          pending: "Chờ xử lý",
          cancelled: "Đã hủy",
        };

        const channelMap: Record<string, string> = {
          POS: "POS",
          Shopee: "Sàn TMĐT - Shopee",
          Website: "Website",
          Other: "Khác",
        };

        return {
          Ngày: formattedDate,
          "Tên khách hàng": row.customer_name || "Khách lẻ",
          "Tên sản phẩm": row.product_name,
          "Mã SKU": row.product_sku || "",
          "Đơn giá bán": row.price || 0,
          "Trạng thái thanh toán": "Đã thanh toán",
          "Mã đơn hàng": row.id,
          "Trạng thái đơn hàng": statusMap[row.status] || row.status,
          "Tên nhân viên": row.created_by_name || "",
          "Tên nguồn đơn hàng": row.source || "POS",
          "Tên kênh bán hàng": channelMap[row.source] || "POS",
          "SL hàng thực bán": row.quantity,
          "Tiền hàng": row.item_subtotal || 0,
          "Tiền hàng trả lại": 0,
          "Tổng chiết khấu": row.discount || 0,
          "Doanh thu": row.total || 0,
        };
      });

      // Create Excel workbook
      const worksheet = XLSX.utils.json_to_sheet(excelData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Hoạt động kinh doanh");

      // Generate buffer
      const excelBuffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

      // Generate filename with date range
      const today = new Date();
      const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const filename = `bao-cao-kinh-doanh-${dateStr}.xlsx`;

      // Set headers for download
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);

      res.send(excelBuffer);
    } catch (error: any) {
      console.error("[ERROR] Failed to export sales report:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/reports/daily - Daily sales report
  // Note: requireAuth removed since tenantMiddleware already checks for session
  app.get("/api/reports/daily", async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { date } = req.query;

      // Check tenant context
      if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      // Default to today if no date provided
      const reportDate = date ? new Date(date as string) : new Date();

      // Format date as YYYY-MM-DD for SQL DATE comparison (timezone-safe)
      const year = reportDate.getFullYear();
      const month = String(reportDate.getMonth() + 1).padStart(2, '0');
      const day = String(reportDate.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;

      console.log("[DAILY REPORT] Looking for orders on date:", dateStr);

      // Get all orders for the day using DATE cast (timezone-safe), filtered by tenant
      let dayOrders;
      if (tc?.isSuperAdmin) {
        dayOrders = await sqlClient`
          SELECT * FROM orders WHERE DATE(created_at) = ${dateStr}
        `;
      } else {
        dayOrders = await sqlClient`
          SELECT * FROM orders WHERE DATE(created_at) = ${dateStr} AND tenant_id = ${tc.tenantId}
        `;
      }

      console.log("[DAILY REPORT] Total orders found:", dayOrders.length);

      // Separate orders by status
      const completedOrders = dayOrders.filter((o: any) => o.status === "completed");
      const pendingOrders = dayOrders.filter((o: any) => o.status === "pending");
      const cancelledOrders = dayOrders.filter((o: any) => o.status === "cancelled");

      console.log("[DAILY REPORT] Status breakdown - Completed:", completedOrders.length, "Pending:", pendingOrders.length, "Cancelled:", cancelledOrders.length);

      // Get all order items for the day using Drizzle ORM
      let allOrderItems: any[] = [];
      if (dayOrders.length > 0) {
        const orderIds = dayOrders.map((o: any) => o.id);
        allOrderItems = await db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds));
      }

      // Separate items by order status
      const completedOrderIds = new Set(completedOrders.map((o: any) => o.id));
      const pendingOrderIds = new Set(pendingOrders.map((o: any) => o.id));
      const returnedOrderIds = new Set(cancelledOrders.filter((o: any) => o.notes?.includes("trả") || o.notes?.includes("return")).map((o: any) => o.id));

      const completedOrderItems = allOrderItems.filter(item => completedOrderIds.has(item.order_id));
      const pendingItems = allOrderItems.filter(item => pendingOrderIds.has(item.order_id));
      const returnedItems = allOrderItems.filter(item => returnedOrderIds.has(item.order_id));

      // Calculate totals
      const totalRevenue = completedOrders.reduce((sum, o: any) => sum + (o.paid_amount || 0), 0);
      const totalOrdersCount = completedOrders.length;
      const totalProductsSold = completedOrderItems.reduce((sum, item) => sum + item.quantity, 0);

      // Payment method breakdown
      const debtOrders = completedOrders.filter((o: any) => o.payment_method === "debt");
      const debtPaid = debtOrders.reduce((sum: number, o: any) => sum + (o.paid_amount || 0), 0); // Đã trả công nợ (từ paid_amount của đơn debt)

      const paymentMethods = {
        cash: completedOrders.filter((o: any) => o.payment_method === "cash").reduce((sum, o: any) => sum + (o.paid_amount || 0), 0),
        transfer: completedOrders.filter((o: any) => o.payment_method === "transfer").reduce((sum, o: any) => sum + (o.paid_amount || 0), 0),
        card: completedOrders.filter((o: any) => o.payment_method === "card").reduce((sum, o: any) => sum + (o.paid_amount || 0), 0),
        debt: debtOrders.reduce((sum, o: any) => sum + o.total, 0), // Tổng công nợ
        debtPaid: debtPaid, // Đã trả công nợ (từ paid_amount của đơn debt)
        // Not supported in current system - always 0
        wallet: 0,
        points: 0,
        voucher: 0,
      };

      // Pending orders summary (Đặt hàng)
      const pendingCount = pendingOrders.length;
      const pendingValue = pendingOrders.reduce((sum, o: any) => sum + o.total, 0);
      const pendingQuantity = pendingItems.reduce((sum, item) => sum + item.quantity, 0);

      // Returns (Phiếu trả)
      const returnedOrders = cancelledOrders.filter((o: any) => o.notes?.includes("trả") || o.notes?.includes("return"));
      const returnsCount = returnedOrders.length;
      const returnValue = returnedOrders.reduce((sum, o: any) => sum + o.total, 0);
      const returnedQuantity = returnedItems.reduce((sum, item) => sum + item.quantity, 0);

      // Source breakdown (kênh bán hàng)
      const sourceBreakdown = {
        POS: completedOrders.filter((o: any) => o.source === "POS").length,
        Shopee: completedOrders.filter((o: any) => o.source === "Shopee").length,
        Website: completedOrders.filter((o: any) => o.source === "Website").length,
        Other: completedOrders.filter((o: any) => o.source === "Other").length,
      };

      res.json({
        reportDate: reportDate.toISOString().split('T')[0],
        summary: {
          totalRevenue,
          totalCost: 0, // Not tracked in current system
          profit: totalRevenue, // Revenue - Cost (cost is 0)
        },
        paymentMethods: {
          cash: paymentMethods.cash,
          transfer: paymentMethods.transfer,
          card: paymentMethods.card,
          wallet: paymentMethods.wallet,
          points: paymentMethods.points,
          voucher: paymentMethods.voucher,
          debt: paymentMethods.debt,
          debtPaid: paymentMethods.debtPaid,
        },
        salesSummary: {
          pendingOrders: pendingCount,
          pendingValue,
          pendingQuantity,
        },
        invoices: {
          count: totalOrdersCount,
          value: totalRevenue,
          quantity: totalProductsSold,
        },
        returns: {
          count: returnsCount,
          value: returnValue,
          quantity: returnedQuantity,
        },
        sourceBreakdown,
        orderCount: {
          completed: completedOrders.length,
          pending: pendingOrders.length,
          cancelled: cancelledOrders.length,
        },
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch daily report:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // ============ STOCK CHECK ROUTES ============

  // GET /api/stock-checks - Get all stock checks
  app.get("/api/stock-checks", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;

      // Super Admin can see all stock checks (or filter by query param)
      // Tenant users can only see their tenant's stock checks
      const tenantFilter = tc?.isSuperAdmin
        ? (req.query.tenantId as string) || null
        : tc?.tenantId;

      if (!tenantFilter && !tc?.isSuperAdmin) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const whereClause = tenantFilter ? eq(stockChecks.tenantId, tenantFilter) : undefined;
      const allStockChecks = await db.select().from(stockChecks)
        .where(whereClause)
        .orderBy(desc(stockChecks.createdAt));

      // Get item count for each stock check
      const stockChecksWithCount = await Promise.all(
        allStockChecks.map(async (sc) => {
          const items = await db.select().from(stockCheckItems).where(eq(stockCheckItems.stockCheckId, sc.id));
          return {
            ...sc,
            itemCount: items.length,
            totalExpected: items.reduce((sum, item) => sum + item.expectedQuantity, 0),
            totalActual: items.reduce((sum, item) => sum + item.actualQuantity, 0),
          };
        })
      );

      res.json({ stockChecks: stockChecksWithCount });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch stock checks:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/stock-checks - Create new stock check
  app.post("/api/stock-checks", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const tenantId = tc?.tenantId;
      const storeId = tc?.storeId;

      if (!tenantId && !tc?.isSuperAdmin) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const { name, notes } = req.body;

      if (!name) {
        return res.status(400).json({ message: "Tên phiếu kiểm hàng là bắt buộc" });
      }

      // Get and increment counter
      const existingCounter = await db.select().from(stockCheckCounter).where(eq(stockCheckCounter.id, 1)).limit(1);
      if (existingCounter.length === 0) {
        await db.insert(stockCheckCounter).values({ id: 1, counter: 0 });
      }

      const updatedCounter = await db
        .update(stockCheckCounter)
        .set({ counter: sql`${stockCheckCounter.counter} + 1` })
        .where(eq(stockCheckCounter.id, 1))
        .returning();

      const checkNumber = updatedCounter[0].counter;
      const stockCheckId = `SC${String(checkNumber).padStart(6, '0')}`;

      const userId = req.session?.user?.id;
      const userName = req.session?.user?.name || req.session?.user?.username;

      const newStockCheck = await db.insert(stockChecks).values({
        id: stockCheckId,
        name,
        notes: notes || null,
        createdById: userId || null,
        createdByName: userName || null,
        tenantId,
        storeId,
      }).returning();

      res.status(201).json({ 
        stockCheck: newStockCheck[0], 
        message: "Tạo phiếu kiểm hàng thành công" 
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to create stock check:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/stock-checks/:id - Get single stock check with items
  app.get("/api/stock-checks/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;

      const stockCheck = await db.select().from(stockChecks).where(eq(stockChecks.id, id)).limit(1);

      if (!stockCheck.length) {
        return res.status(404).json({ message: "Phiếu kiểm hàng không tồn tại" });
      }

      // Verify tenant ownership
      if (!tc?.isSuperAdmin && stockCheck[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this stock check" });
      }

      const items = await db.select().from(stockCheckItems).where(eq(stockCheckItems.stockCheckId, id));

      res.json({
        stockCheck: {
          ...stockCheck[0],
          items,
        },
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch stock check:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // PUT /api/stock-checks/:id - Update stock check
  app.put("/api/stock-checks/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;
      const { name, notes, status } = req.body;

      // Check ownership first
      const stockCheck = await db.select().from(stockChecks).where(eq(stockChecks.id, id)).limit(1);
      if (!stockCheck.length) {
        return res.status(404).json({ message: "Phiếu kiểm hàng không tồn tại" });
      }
      if (!tc?.isSuperAdmin && stockCheck[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this stock check" });
      }

      const updateData: any = {};
      if (name) updateData.name = name;
      if (notes !== undefined) updateData.notes = notes;
      if (status) {
        updateData.status = status;
        if (status === "completed") {
          updateData.completedAt = new Date();
        }
      }

      // If completing the stock check, adjust inventory
      if (status === "completed") {
        // Get all items in this stock check
        const items = await db.select().from(stockCheckItems).where(eq(stockCheckItems.stockCheckId, id));

        // For each item, create an adjustment movement if there's a difference
        for (const item of items) {
          const difference = item.actualQuantity - item.expectedQuantity;

          if (difference !== 0) {
            // Create inventory adjustment movement
            const movementId = `ADJ-${randomUUID().substring(0, 8)}`;

            await db.insert(inventoryMovements).values({
              id: movementId,
              productId: item.productId,
              type: "ADJUST",
              quantity: difference, // positive = add stock, negative = reduce stock
              notes: `Điều chỉnh từ phiếu kiểm hàng ${id}`,
              tenantId: stockCheck[0].tenantId,
              storeId: stockCheck[0].storeId,
            });

            // Update current_stock in products table
            await sqlClient`UPDATE products
              SET current_stock = COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = ${item.productId}::text), 0)
              WHERE id::text = ${item.productId}::text`;
          }
        }

        console.log(`[STOCK CHECK] Completed ${id}, adjusted ${items.length} items`);
      }

      const updated = await db.update(stockChecks)
        .set(updateData)
        .where(eq(stockChecks.id, id))
        .returning();

      if (!updated.length) {
        return res.status(404).json({ message: "Phiếu kiểm hàng không tồn tại" });
      }

      res.json({ 
        stockCheck: updated[0], 
        message: status === "completed" ? "Hoàn thành kiểm hàng và đã cập nhật tồn kho" : "Cập nhật thành công" 
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to update stock check:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // DELETE /api/stock-checks/:id - Delete stock check
  app.delete("/api/stock-checks/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;

      // Check ownership first
      const stockCheck = await db.select().from(stockChecks).where(eq(stockChecks.id, id)).limit(1);
      if (!stockCheck.length) {
        return res.status(404).json({ message: "Phiếu kiểm hàng không tồn tại" });
      }
      if (!tc?.isSuperAdmin && stockCheck[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this stock check" });
      }

      await db.delete(stockChecks).where(eq(stockChecks.id, id));

      res.json({ message: "Xóa phiếu kiểm hàng thành công" });
    } catch (error: any) {
      console.error("[ERROR] Failed to delete stock check:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/stock-checks/:id/items - Add or update item in stock check
  app.post("/api/stock-checks/:id/items", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;
      const { productId, sku, productName, expectedQuantity, actualQuantity, incrementActual } = req.body;

      // Check if stock check exists and verify ownership
      const stockCheck = await db.select().from(stockChecks).where(eq(stockChecks.id, id)).limit(1);
      if (!stockCheck.length) {
        return res.status(404).json({ message: "Phiếu kiểm hàng không tồn tại" });
      }
      if (!tc?.isSuperAdmin && stockCheck[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this stock check" });
      }

      // Check if item already exists
      const existingItem = await db.select().from(stockCheckItems)
        .where(and(
          eq(stockCheckItems.stockCheckId, id),
          eq(stockCheckItems.productId, productId)
        ))
        .limit(1);

      if (existingItem.length > 0) {
        // Update existing item
        let newActualQuantity = existingItem[0].actualQuantity;
        
        if (incrementActual) {
          // Increment by 1 (for barcode scanning)
          newActualQuantity = existingItem[0].actualQuantity + 1;
        } else if (actualQuantity !== undefined) {
          // Set exact value
          newActualQuantity = actualQuantity;
        }

        const updated = await db.update(stockCheckItems)
          .set({ actualQuantity: newActualQuantity })
          .where(eq(stockCheckItems.id, existingItem[0].id))
          .returning();

        res.json({ item: updated[0], message: "Cập nhật số lượng thành công", isNew: false });
      } else {
        // Create new item
        const itemId = `SCI-${randomUUID().substring(0, 8)}`;

        const newItem = await db.insert(stockCheckItems).values({
          id: itemId,
          stockCheckId: id,
          productId,
          sku,
          productName,
          expectedQuantity,
          actualQuantity: incrementActual ? 1 : (actualQuantity || 0),
        }).returning();

        res.status(201).json({ item: newItem[0], message: "Thêm sản phẩm thành công", isNew: true });
      }
    } catch (error: any) {
      console.error("[ERROR] Failed to add/update stock check item:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // DELETE /api/stock-checks/:id/items/:itemId - Remove item from stock check
  app.delete("/api/stock-checks/:id/items/:itemId", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id, itemId } = req.params;

      // Verify ownership of the stock check
      const stockCheck = await db.select().from(stockChecks).where(eq(stockChecks.id, id)).limit(1);
      if (!stockCheck.length) {
        return res.status(404).json({ message: "Phiếu kiểm hàng không tồn tại" });
      }
      if (!tc?.isSuperAdmin && stockCheck[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this stock check" });
      }

      await db.delete(stockCheckItems).where(eq(stockCheckItems.id, itemId));

      res.json({ message: "Xóa sản phẩm thành công" });
    } catch (error: any) {
      console.error("[ERROR] Failed to delete stock check item:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/stock-checks/:id/export - Export stock check to Excel
  app.get("/api/stock-checks/:id/export", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;

      const stockCheck = await db.select().from(stockChecks).where(eq(stockChecks.id, id)).limit(1);

      if (!stockCheck.length) {
        return res.status(404).json({ message: "Phiếu kiểm hàng không tồn tại" });
      }

      // Verify tenant ownership
      if (!tc?.isSuperAdmin && stockCheck[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this stock check" });
      }

      const items = await db.select().from(stockCheckItems).where(eq(stockCheckItems.stockCheckId, id));

      // Build Excel data
      const excelData = items.map((item, index) => ({
        "STT": index + 1,
        "Mã SKU": item.sku,
        "Tên sản phẩm": item.productName,
        "Số lượng tồn": item.expectedQuantity,
        "Tồn thực tế": item.actualQuantity,
        "Chênh lệch": item.actualQuantity - item.expectedQuantity,
      }));

      // Create Excel workbook
      const worksheet = XLSX.utils.json_to_sheet(excelData);
      const workbook = XLSX.utils.book_new();
      
      // Add header row with stock check info
      XLSX.utils.sheet_add_aoa(worksheet, [
        [`Phiếu kiểm hàng: ${stockCheck[0].name}`],
        [`Mã phiếu: ${stockCheck[0].id}`],
        [`Ngày tạo: ${new Date(stockCheck[0].createdAt).toLocaleString("vi-VN")}`],
        [`Trạng thái: ${stockCheck[0].status === "completed" ? "Hoàn thành" : "Đang kiểm"}`],
        [],
      ], { origin: "A1" });

      // Shift data down
      const dataWithHeaders = [
        [`Phiếu kiểm hàng: ${stockCheck[0].name}`],
        [`Mã phiếu: ${stockCheck[0].id}`],
        [`Ngày tạo: ${new Date(stockCheck[0].createdAt).toLocaleString("vi-VN")}`],
        [`Trạng thái: ${stockCheck[0].status === "completed" ? "Hoàn thành" : "Đang kiểm"}`],
        [],
        ["STT", "Mã SKU", "Tên sản phẩm", "Số lượng tồn", "Tồn thực tế", "Chênh lệch"],
        ...items.map((item, index) => [
          index + 1,
          item.sku,
          item.productName,
          item.expectedQuantity,
          item.actualQuantity,
          item.actualQuantity - item.expectedQuantity,
        ]),
      ];

      const finalWorksheet = XLSX.utils.aoa_to_sheet(dataWithHeaders);
      XLSX.utils.book_append_sheet(workbook, finalWorksheet, "Kiểm hàng");

      // Generate buffer
      const excelBuffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

      // Generate filename
      const dateStr = new Date().toISOString().split("T")[0];
      const filename = `kiem-hang-${stockCheck[0].id}-${dateStr}.xlsx`;

      // Set headers for download
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);

      res.send(excelBuffer);
    } catch (error: any) {
      console.error("[ERROR] Failed to export stock check:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // ============ IMPORT RECEIPT ROUTES ============

  // GET /api/import-receipts - Get all import receipts
  app.get("/api/import-receipts", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;

      // Super Admin can see all import receipts (or filter by query param)
      // Tenant users can only see their tenant's import receipts
      const tenantFilter = tc?.isSuperAdmin
        ? (req.query.tenantId as string) || null
        : tc?.tenantId;

      if (!tenantFilter && !tc?.isSuperAdmin) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const whereClause = tenantFilter ? eq(importReceipts.tenantId, tenantFilter) : undefined;
      const allReceipts = await db.select().from(importReceipts)
        .where(whereClause)
        .orderBy(desc(importReceipts.createdAt));

      // Get item count for each receipt
      const receiptsWithCount = await Promise.all(
        allReceipts.map(async (receipt) => {
          const items = await db.select().from(importReceiptItems).where(eq(importReceiptItems.receiptId, receipt.id));
          return {
            ...receipt,
            itemCount: items.length,
            totalItems: items.reduce((sum, item) => sum + item.quantity, 0),
          };
        })
      );

      res.json({ importReceipts: receiptsWithCount });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch import receipts:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/import-receipts - Create new import receipt
  app.post("/api/import-receipts", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const tenantId = tc?.tenantId;
      const storeId = tc?.storeId;

      if (!tenantId && !tc?.isSuperAdmin) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const { supplier, receiptDate, notes } = req.body;

      // Get and increment counter
      const existingCounter = await db.select().from(importReceiptCounter).where(eq(importReceiptCounter.id, 1)).limit(1);
      if (existingCounter.length === 0) {
        await db.insert(importReceiptCounter).values({ id: 1, counter: 0 });
      }

      const updatedCounter = await db
        .update(importReceiptCounter)
        .set({ counter: sql`${importReceiptCounter.counter} + 1` })
        .where(eq(importReceiptCounter.id, 1))
        .returning();

      const receiptNumber = updatedCounter[0].counter;
      const receiptId = `PN${String(receiptNumber).padStart(6, '0')}`;  // PN = Phiếu Nhập

      const userId = req.session?.user?.id;
      const userName = req.session?.user?.name || req.session?.user?.username;

      const newReceipt = await db.insert(importReceipts).values({
        id: receiptId,
        supplier: supplier || null,
        receiptDate: receiptDate ? new Date(receiptDate) : new Date(),
        notes: notes || null,
        createdById: userId || null,
        createdByName: userName || null,
        totalCost: 0,
        tenantId,
        storeId,
      }).returning();

      // Log activity
      await logActivity(
        userId || "unknown",
        userName || "unknown",
        "import_receipt_create",
        "import_receipt",
        receiptId,
        `Phiếu nhập hàng ${receiptId}`,
        { supplier, receiptDate },
        req.ip
      );

      res.status(201).json({
        importReceipt: newReceipt[0],
        message: "Tạo phiếu nhập hàng thành công"
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to create import receipt:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/import-receipts/:id - Get single import receipt with items
  app.get("/api/import-receipts/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;

      const receipt = await db.select().from(importReceipts).where(eq(importReceipts.id, id)).limit(1);

      if (!receipt.length) {
        return res.status(404).json({ message: "Phiếu nhập hàng không tồn tại" });
      }

      // Verify tenant ownership
      if (!tc?.isSuperAdmin && receipt[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this import receipt" });
      }

      const items = await db.select().from(importReceiptItems).where(eq(importReceiptItems.receiptId, id));

      // For existing products, fetch product details
      const itemsWithProductDetails = await Promise.all(
        items.map(async (item) => {
          if (item.productId && !item.isNewProduct) {
            const product = await db.select().from(products).where(eq(products.id, item.productId)).limit(1);
            return {
              ...item,
              product: product[0] || null,
            };
          }
          return item;
        })
      );

      res.json({
        importReceipt: {
          ...receipt[0],
          items: itemsWithProductDetails,
        },
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch import receipt:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/import-receipts/:id/items - Add item to import receipt
  app.post("/api/import-receipts/:id/items", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;
      const { sku, productData, quantity, costPrice, lotNumber, expiryDate } = req.body;

      // Check if receipt exists, verify ownership, and check if is draft
      const receipt = await db.select().from(importReceipts).where(eq(importReceipts.id, id)).limit(1);
      if (!receipt.length) {
        return res.status(404).json({ message: "Phiếu nhập hàng không tồn tại" });
      }
      if (!tc?.isSuperAdmin && receipt[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this import receipt" });
      }
      if (receipt[0].status !== "draft") {
        return res.status(400).json({ message: "Chỉ có thể thêm item vào phiếu nháp" });
      }

      let productId: string | null = null;
      let isNewProduct = false;
      let finalProductData: any = null;
      let productName = "";

      if (sku && !productData) {
        // Mode 1: Existing product - validate SKU
        const product = await db.select().from(products).where(eq(products.sku, sku)).limit(1);
        if (!product.length) {
          return res.status(404).json({ message: `SKU "${sku}" không tồn tại` });
        }
        productId = product[0].id;
        productName = product[0].name;
        isNewProduct = false;
      } else if (productData && !sku) {
        // Mode 2: New product
        isNewProduct = true;
        finalProductData = productData;
        productName = productData.name;

        // Check if SKU already exists
        const existing = await db.select().from(products).where(eq(products.sku, productData.sku)).limit(1);
        if (existing.length > 0) {
          return res.status(400).json({ message: `SKU "${productData.sku}" đã tồn tại` });
        }
      } else {
        return res.status(400).json({ message: "Phải cung cấp sku (sản phẩm có sẵn) hoặc productData (sản phẩm mới)" });
      }

      const itemId = `PNI-${randomUUID().substring(0, 8)}`;
      const subtotal = quantity * costPrice;

      const newItem = await db.insert(importReceiptItems).values({
        id: itemId,
        receiptId: id,
        productId,
        productData: finalProductData,
        quantity,
        costPrice,
        lotNumber: lotNumber || null,
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        subtotal,
        isNewProduct,
      }).returning();

      // Update total cost of receipt
      const allItems = await db.select().from(importReceiptItems).where(eq(importReceiptItems.receiptId, id));
      const newTotalCost = allItems.reduce((sum, item) => sum + item.subtotal, 0);

      await db.update(importReceipts)
        .set({ totalCost: newTotalCost })
        .where(eq(importReceipts.id, id));

      res.status(201).json({
        item: { ...newItem[0], productName },
        message: "Thêm sản phẩm thành công"
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to add import receipt item:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // DELETE /api/import-receipts/:id/items/:itemId - Remove item from import receipt
  app.delete("/api/import-receipts/:id/items/:itemId", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id, itemId } = req.params;

      // Verify ownership of the import receipt
      const receipt = await db.select().from(importReceipts).where(eq(importReceipts.id, id)).limit(1);
      if (!receipt.length) {
        return res.status(404).json({ message: "Phiếu nhập hàng không tồn tại" });
      }
      if (!tc?.isSuperAdmin && receipt[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this import receipt" });
      }

      await db.delete(importReceiptItems).where(eq(importReceiptItems.id, itemId));

      // Update total cost
      const receiptId = req.params.id;
      const allItems = await db.select().from(importReceiptItems).where(eq(importReceiptItems.receiptId, receiptId));
      const newTotalCost = allItems.reduce((sum, item) => sum + item.subtotal, 0);

      await db.update(importReceipts)
        .set({ totalCost: newTotalCost })
        .where(eq(importReceipts.id, receiptId));

      res.json({ message: "Xóa sản phẩm thành công" });
    } catch (error: any) {
      console.error("[ERROR] Failed to delete import receipt item:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // PUT /api/import-receipts/:id - Update import receipt
  app.put("/api/import-receipts/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;
      const { supplier, receiptDate, notes, status } = req.body;

      // Check ownership first
      const receipt = await db.select().from(importReceipts).where(eq(importReceipts.id, id)).limit(1);
      if (!receipt.length) {
        return res.status(404).json({ message: "Phiếu nhập hàng không tồn tại" });
      }
      if (!tc?.isSuperAdmin && receipt[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this import receipt" });
      }

      const updateData: any = {};
      if (supplier !== undefined) updateData.supplier = supplier;
      if (receiptDate !== undefined) updateData.receiptDate = new Date(receiptDate);
      if (notes !== undefined) updateData.notes = notes;
      if (status) {
        updateData.status = status;
        if (status === "confirmed") {
          updateData.confirmedAt = new Date();
        }
      }

      const updated = await db.update(importReceipts)
        .set(updateData)
        .where(eq(importReceipts.id, id))
        .returning();

      if (!updated.length) {
        return res.status(404).json({ message: "Phiếu nhập hàng không tồn tại" });
      }

      res.json({
        importReceipt: updated[0],
        message: "Cập nhật thành công"
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to update import receipt:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // POST /api/import-receipts/:id/confirm - Confirm import receipt (create products, inventory movements)
  app.post("/api/import-receipts/:id/confirm", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;

      const receipt = await db.select().from(importReceipts).where(eq(importReceipts.id, id)).limit(1);
      if (!receipt.length) {
        return res.status(404).json({ message: "Phiếu nhập hàng không tồn tại" });
      }
      if (!tc?.isSuperAdmin && receipt[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this import receipt" });
      }
      if (receipt[0].status !== "draft") {
        return res.status(400).json({ message: "Chỉ có thể xác nhận phiếu nháp" });
      }

      const items = await db.select().from(importReceiptItems).where(eq(importReceiptItems.receiptId, id));
      if (items.length === 0) {
        return res.status(400).json({ message: "Phiếu không có sản phẩm nào" });
      }

      const userId = req.session?.user?.id;
      const userName = req.session?.user?.name || req.session?.user?.username;
      const ipAddress = req.ip || req.socket.remoteAddress;
      const receiptTenantId = receipt[0].tenantId;
      const receiptStoreId = receipt[0].storeId;

      // Use transaction to confirm import
      await sqlClient.begin(async (sql) => {
        for (const item of items) {
          if (item.isNewProduct && item.productData) {
            // Create new product
            const productId = `PROD-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
            const pData = item.productData as any;

            await sql`
              INSERT INTO products (id, sku, name, category, unit, cost_price, sell_price,
                stock_warning, current_stock, status, expiry_date, expiry_warning, supplier,
                barcode, image_url, created_at, tenant_id, store_id)
              VALUES (
                ${productId}, ${pData.sku}, ${pData.name}, ${pData.category}, ${pData.unit},
                ${pData.costPrice}, ${pData.sellPrice}, ${pData.stockWarning || 10}, 0,
                ${pData.status || 'active'}, ${pData.expiryDate ? new Date(pData.expiryDate) : null},
                ${pData.expiryWarning || null}, ${pData.supplier || null}, ${pData.barcode || null},
                ${pData.imageUrl || null}, NOW(), ${receiptTenantId}, ${receiptStoreId}
              )
            `;

            // Create inventory movement (IN)
            await sql`
              INSERT INTO inventory_movements (id, product_id, type, quantity, notes, timestamp, tenant_id, store_id)
              VALUES (${randomUUID()}, ${productId}, 'IN', ${item.quantity},
                ${'Nhập hàng - Phiếu ' + id + (item.lotNumber ? ' - Lô: ' + item.lotNumber : '')}, NOW(),
                ${receiptTenantId}, ${receiptStoreId})
            `;

            // Update product current_stock
            await sql`
              UPDATE products
              SET current_stock = COALESCE(
                (SELECT SUM(quantity) FROM inventory_movements WHERE product_id = ${productId}),
                0
              )
              WHERE id = ${productId}
            `;
          } else if (item.productId) {
            // Existing product - just create inventory movement
            await sql`
              INSERT INTO inventory_movements (id, product_id, type, quantity, notes, timestamp, tenant_id, store_id)
              VALUES (${randomUUID()}, ${item.productId}, 'IN', ${item.quantity},
                ${'Nhập hàng - Phiếu ' + id + (item.lotNumber ? ' - Lô: ' + item.lotNumber : '')}, NOW(),
                ${receiptTenantId}, ${receiptStoreId})
            `;

            // Update product current_stock
            await sql`
              UPDATE products
              SET current_stock = COALESCE(
                (SELECT SUM(quantity) FROM inventory_movements WHERE product_id = ${item.productId}),
                0
              )
              WHERE id = ${item.productId}
            `;
          }
        }

        // Update receipt status
        await sql`UPDATE import_receipts SET status = 'confirmed', confirmed_at = NOW() WHERE id = ${id}`;
      });

      // Log activity
      await logActivity(
        userId || "unknown",
        userName || "unknown",
        "import_receipt_confirm",
        "import_receipt",
        id,
        `Phiếu nhập hàng ${id}`,
        {
          itemCount: items.length,
          totalCost: receipt[0].totalCost,
          newProductsCount: items.filter(i => i.isNewProduct).length,
        },
        ipAddress
      );

      res.json({
        message: "Xác nhận phiếu nhập hàng thành công",
        itemCount: items.length,
        newProductsCount: items.filter(i => i.isNewProduct).length,
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to confirm import receipt:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // DELETE /api/import-receipts/:id - Delete import receipt
  app.delete("/api/import-receipts/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;

      const receipt = await db.select().from(importReceipts).where(eq(importReceipts.id, id)).limit(1);
      if (!receipt.length) {
        return res.status(404).json({ message: "Phiếu nhập hàng không tồn tại" });
      }
      if (!tc?.isSuperAdmin && receipt[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this import receipt" });
      }
      if (receipt[0].status === "confirmed") {
        return res.status(400).json({ message: "Không thể xóa phiếu đã xác nhận" });
      }

      await db.delete(importReceipts).where(eq(importReceipts.id, id));

      res.json({ message: "Xóa phiếu nhập hàng thành công" });
    } catch (error: any) {
      console.error("[ERROR] Failed to delete import receipt:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // GET /api/import-receipts/:id/export - Export import receipt to Excel
  app.get("/api/import-receipts/:id/export", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;

      const receipt = await db.select().from(importReceipts).where(eq(importReceipts.id, id)).limit(1);

      if (!receipt.length) {
        return res.status(404).json({ message: "Phiếu nhập hàng không tồn tại" });
      }

      // Verify tenant ownership
      if (!tc?.isSuperAdmin && receipt[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this import receipt" });
      }

      const items = await db.select().from(importReceiptItems).where(eq(importReceiptItems.receiptId, id));

      // Build Excel data with headers
      const dataWithHeaders = [
        ["PHIẾU NHẬP HÀNG"],
        [`Mã phiếu: ${receipt[0].id}`],
        [`Nhà cung cấp: ${receipt[0].supplier || 'N/A'}`],
        [`Ngày nhập: ${new Date(receipt[0].receiptDate).toLocaleDateString("vi-VN")}`],
        [`Ngày tạo: ${new Date(receipt[0].createdAt).toLocaleString("vi-VN")}`],
        [`Người tạo: ${receipt[0].createdByName || 'N/A'}`],
        [`Trạng thái: ${receipt[0].status === 'confirmed' ? 'Đã xác nhận' : receipt[0].status === 'cancelled' ? 'Đã hủy' : 'Nháp'}`],
        [],
        ["STT", "Mã SKU", "Tên sản phẩm", "Số lượng", "Đơn giá vốn", "Thành tiền", "Số lô", "Hạn sử dụng", "Loại"],
        ...items.map((item, index) => {
          const pData = item.productData as any;
          return [
            index + 1,
            item.productId ? "" : (pData?.sku || ""),
            item.productId ? "" : (pData?.name || ""),
            item.quantity,
            item.costPrice,
            item.subtotal,
            item.lotNumber || "",
            item.expiryDate ? new Date(item.expiryDate).toLocaleDateString("vi-VN") : "",
            item.isNewProduct ? "Sản phẩm mới" : "Sản phẩm có sẵn",
          ];
        }),
        [],
        ["", "", "", "Tổng cộng:", "", receipt[0].totalCost, "", "", ""],
      ];

      const worksheet = XLSX.utils.aoa_to_sheet(dataWithHeaders);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Phiếu nhập");

      // Generate buffer
      const excelBuffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

      // Generate filename
      const dateStr = new Date().toISOString().split("T")[0];
      const filename = `phieu-nhap-hang-${receipt[0].id}-${dateStr}.xlsx`;

      // Set headers for download
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);

      res.send(excelBuffer);
    } catch (error: any) {
      console.error("[ERROR] Failed to export import receipt:", error);
      res.status(500).json({ message: error.message });
    }
  });

  // ============ CUSTOMER ROUTES ============

  // GET /api/customers - Get customers with optional search and debt filter
  app.get("/api/customers", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;

      // Super Admin can see all customers (or filter by query param)
      // Tenant users can only see their tenant's customers
      const tenantFilter = tc?.isSuperAdmin
        ? (req.query.tenantId as string) || null
        : tc?.tenantId;

      if (!tenantFilter && !tc?.isSuperAdmin) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const search = (req.query.q as string)?.trim() || "";
      const debtOnly = req.query.debtOnly === "true";

      let query = db.select().from(customers);

      // Add tenant filter FIRST
      if (tenantFilter) {
        query = query.where(eq(customers.tenantId, tenantFilter));
      }

      // Add search condition
      if (search) {
        const searchCondition = or(
          like(customers.name, `%${search}%`),
          like(customers.phone, `%${search}%`)
        );
        query = tenantFilter
          ? query.where(and(eq(customers.tenantId, tenantFilter), searchCondition))
          : query.where(searchCondition);
      }

      // Add debt-only filter
      if (debtOnly) {
        const debtCondition = sql`${customers.totalDebt} > ${customers.totalPaid}`;
        query = tenantFilter
          ? query.where(and(eq(customers.tenantId, tenantFilter), debtCondition))
          : query.where(debtCondition);
      }

      const results = await query
        .orderBy(desc(customers.updatedAt))
        .limit(50);

      res.json(results);
    } catch (error) {
      console.error("[ERROR] Failed to get customers:", error);
      res.status(500).json({ message: "Lỗi khi lấy danh sách khách hàng" });
    }
  });

  // GET /api/customers/:id - Get customer details with debt info
  app.get("/api/customers/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      // Get customer
      const customerData = await db.select()
        .from(customers)
        .where(eq(customers.id, Number(id)))
        .limit(1);

      if (customerData.length === 0) {
        return res.status(404).json({ message: "Không tìm thấy khách hàng" });
      }

      const customer = customerData[0];
      const remainingDebt = (customer.totalDebt || 0) - (customer.totalPaid || 0);

      // Get customer's debt orders
      const debtOrders = await db.select({
        id: orders.id,
        total: orders.total,
        createdAt: orders.createdAt,
        paymentMethod: orders.paymentMethod,
        status: orders.status,
      })
        .from(orders)
        .where(and(
          eq(orders.customerId, Number(id)),
          eq(orders.paymentMethod, "debt"),
          ne(orders.status, "cancelled")
        ))
        .orderBy(desc(orders.createdAt));

      // Get payment history
      const paymentHistory = await db.select()
        .from(debtPayments)
        .where(eq(debtPayments.customerId, Number(id)))
        .orderBy(desc(debtPayments.createdAt));

      res.json({
        customer,
        debtOrders,
        paymentHistory,
        remainingDebt,
      });
    } catch (error) {
      console.error("[ERROR] Failed to get customer:", error);
      res.status(500).json({ message: "Lỗi khi lấy thông tin khách hàng" });
    }
  });

  // POST /api/customers - Create new customer
  app.post("/api/customers", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const tenantId = tc?.tenantId;
      const storeId = tc?.storeId;

      if (!tenantId && !tc?.isSuperAdmin) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const { name, phone } = req.body;
      if (!name?.trim()) {
        return res.status(400).json({ message: "Tên khách hàng là bắt buộc" });
      }

      // Check duplicate phone WITHIN TENANT
      if (phone?.trim()) {
        let phoneQuery = db.select().from(customers).where(eq(customers.phone, phone.trim()));
        if (tenantId) {
          phoneQuery = phoneQuery.where(eq(customers.tenantId, tenantId));
        }
        const existing = await phoneQuery.limit(1);

        if (existing.length > 0) {
          return res.status(400).json({ message: "Số điện thoại đã tồn tại" });
        }
      }

      const [newCustomer] = await db.insert(customers)
        .values({
          name: name.trim(),
          phone: phone?.trim() || null,
          totalDebt: 0,
          totalPaid: 0,
          updatedAt: new Date(),
          tenantId,  // ← NEW: Set tenant
          storeId,   // ← NEW: Set store
        })
        .returning();
      res.json(newCustomer);
    } catch (error) {
      console.error("[ERROR] Failed to create customer:", error);
      res.status(500).json({ message: "Lỗi khi tạo khách hàng" });
    }
  });

  // POST /api/customers/:id/payment - Make debt payment
  app.post("/api/customers/:id/payment", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { amount, note } = req.body;
      const userId = req.session?.user?.id;
      const userName = req.session?.user?.name || req.session?.user?.username;
      const ipAddress = req.ip || req.socket.remoteAddress;

      if (!amount || amount <= 0) {
        return res.status(400).json({ message: "Số tiền phải lớn hơn 0" });
      }

      // Get customer
      const customerData = await db.select()
        .from(customers)
        .where(eq(customers.id, Number(id)))
        .limit(1);

      if (customerData.length === 0) {
        return res.status(404).json({ message: "Không tìm thấy khách hàng" });
      }

      const customer = customerData[0];
      const currentPaid = customer.totalPaid || 0;
      const currentDebt = customer.totalDebt || 0;

      // Check if payment exceeds debt
      if (currentPaid + amount > currentDebt) {
        return res.status(400).json({
          message: `Số tiền trả vượt mức nợ. Còn nợ: ${(currentDebt - currentPaid).toLocaleString('vi-VN')}đ`
        });
      }

      // Create payment record
      const paymentId = `PAY-${Date.now()}`;
      await db.insert(debtPayments).values({
        id: paymentId,
        customerId: Number(id),
        amount,
        note: note || null,
        createdById: userId || null,
        createdByName: userName || null,
      });

      // Update customer totalPaid
      await db.update(customers)
        .set({
          totalPaid: currentPaid + amount,
          updatedAt: new Date(),
        })
        .where(eq(customers.id, Number(id)));

      // Log activity
      await logActivity(
        userId || "unknown",
        userName || "unknown",
        "order_settle_debt",
        "customer",
        String(id),
        customer.name,
        {
          paymentId,
          amount,
          previousPaid: currentPaid,
          newPaid: currentPaid + amount,
          remainingDebt: currentDebt - (currentPaid + amount),
        },
        ipAddress
      );

      res.json({
        message: "Đã ghi nhận thanh toán",
        paymentId,
        amount,
        remainingDebt: currentDebt - (currentPaid + amount),
      });
    } catch (error) {
      console.error("[ERROR] Failed to process payment:", error);
      res.status(500).json({ message: "Lỗi khi xử lý thanh toán" });
    }
  });

  // DELETE /api/customers/:id/payment/:paymentId - Delete payment (admin only)
  app.delete("/api/customers/:id/payment/:paymentId", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id, paymentId } = req.params;
      const userId = req.session?.user?.id;
      const userName = req.session?.user?.name || req.session?.user?.username;

      // Get payment
      const paymentData = await db.select()
        .from(debtPayments)
        .where(and(
          eq(debtPayments.id, paymentId),
          eq(debtPayments.customerId, Number(id))
        ))
        .limit(1);

      if (paymentData.length === 0) {
        return res.status(404).json({ message: "Không tìm thấy giao dịch" });
      }

      const payment = paymentData[0];

      // Get customer
      const customerData = await db.select()
        .from(customers)
        .where(eq(customers.id, Number(id)))
        .limit(1);

      if (customerData.length === 0) {
        return res.status(404).json({ message: "Không tìm thấy khách hàng" });
      }

      const customer = customerData[0];

      // Delete payment
      await db.delete(debtPayments)
        .where(eq(debtPayments.id, paymentId));

      // Update customer totalPaid
      await db.update(customers)
        .set({
          totalPaid: Math.max(0, (customer.totalPaid || 0) - payment.amount),
          updatedAt: new Date(),
        })
        .where(eq(customers.id, Number(id)));

      // Log activity
      await logActivity(
        userId || "unknown",
        userName || "unknown",
        "order_settle_debt",
        "customer",
        String(id),
        customer.name,
        {
          action: "delete_payment",
          paymentId,
          amount: payment.amount,
          newTotalPaid: Math.max(0, (customer.totalPaid || 0) - payment.amount),
        }
      );

      res.json({ message: "Đã xóa giao dịch" });
    } catch (error) {
      console.error("[ERROR] Failed to delete payment:", error);
      res.status(500).json({ message: "Lỗi khi xóa giao dịch" });
    }
  });

  // ==================== PRODUCT SCORING ROUTES ====================

  // GET /api/product-scores - Get all product scores with pagination and filters
  app.get("/api/product-scores", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const classification = (req.query.classification as string) || "all";
      const category = (req.query.category as string) || "all";
      const search = (req.query.search as string) || "";
      const sortBy = (req.query.sortBy as string) || "totalScore";
      const sortOrder = (req.query.sortOrder as string) === "desc" ? "DESC" : "ASC";

      const offset = (page - 1) * limit;

      // Build WHERE conditions
      const conditions: string[] = [];
      const params: any[] = [];
      let paramIndex = 1;

      // Add tenant filter for non-Super Admin users
      if (!tc?.isSuperAdmin && tc?.tenantId) {
        conditions.push(`p.tenant_id = $${paramIndex++}`);
        params.push(tc.tenantId);
      } else if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      if (classification !== "all") {
        conditions.push(`ps.classification = $${paramIndex++}`);
        params.push(classification);
      }

      if (category !== "all") {
        conditions.push(`p.category = $${paramIndex++}`);
        params.push(category);
      }

      if (search) {
        conditions.push(`(p.name ILIKE $${paramIndex++} OR p.sku ILIKE $${paramIndex++})`);
        params.push(`%${search}%`, `%${search}%`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

      // Valid sort columns
      const validSortColumns = [
        "total_score", "stock_status_score", "turnover_score",
        "repurchase_rate_score", "expiry_warning_score", "profit_margin_score",
        "price_stability_score", "market_trend_score", "calculated_at"
      ];
      const sortColumn = validSortColumns.includes(sortBy) ? sortBy : "total_score";

      // Main query
      const query = `
        SELECT
          ps.id,
          ps.product_id,
          ps.total_score,
          ps.classification,
          ps.stock_status_score,
          ps.turnover_score,
          ps.repurchase_rate_score,
          ps.expiry_warning_score,
          ps.profit_margin_score,
          ps.price_stability_score,
          ps.market_trend_score,
          ps.recommendation,
          ps.recommendation_reason,
          ps.calculated_at,
          p.sku,
          p.name,
          p.category,
          p.unit,
          p.cost_price,
          p.sell_price,
          p.current_stock,
          p.stock_warning,
          p.expiry_date,
          p.status,
          p.supplier,
          p.image_url
        FROM product_scores ps
        INNER JOIN products p ON ps.product_id = p.id
        ${whereClause}
        ORDER BY ps.${sortColumn} ${sortOrder}
        LIMIT $${paramIndex++} OFFSET $${paramIndex++}
      `;

      params.push(limit, offset);

      const results = await sqlClient.unsafe(query, params);

      // Get total count
      const countParams = params.slice(0, params.length - 2);
      const countQuery = `
        SELECT COUNT(*) as total
        FROM product_scores ps
        INNER JOIN products p ON ps.product_id = p.id
        ${whereClause}
      `;
      const countResult = await sqlClient.unsafe(countQuery, countParams);
      const totalCount = Number(countResult[0]?.total) || 0;
      const totalPages = Math.ceil(totalCount / limit);

      // Convert to response format
      const scores = results.map((row: any) => ({
        id: row.id,
        productId: row.product_id,
        totalScore: row.total_score / 10,
        classification: row.classification,
        stockStatusScore: row.stock_status_score / 10,
        turnoverScore: row.turnover_score / 10,
        repurchaseRateScore: row.repurchase_rate_score / 10,
        expiryWarningScore: row.expiry_warning_score / 10,
        profitMarginScore: row.profit_margin_score / 10,
        priceStabilityScore: row.price_stability_score / 10,
        marketTrendScore: row.market_trend_score / 10,
        recommendation: row.recommendation,
        recommendationReason: row.recommendation_reason,
        calculatedAt: row.calculated_at,
        product: {
          sku: row.sku,
          name: row.name,
          category: row.category,
          unit: row.unit,
          costPrice: row.cost_price,
          sellPrice: row.sell_price,
          currentStock: row.current_stock,
          stockWarning: row.stock_warning,
          expiryDate: row.expiry_date,
          status: row.status,
          supplier: row.supplier,
          imageUrl: row.image_url,
        },
      }));

      res.json({
        scores,
        pagination: {
          page,
          limit,
          totalCount,
          totalPages,
        },
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch product scores:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy danh sách điểm" });
    }
  });

  // GET /api/product-scores/stats - Get scoring statistics
  app.get("/api/product-scores/stats", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;

      if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      // Join with products to filter by tenant
      const result = await sqlClient`
        SELECT
          COUNT(*) as total_products,
          COUNT(*) FILTER (WHERE ps.classification = 'green') as green_count,
          COUNT(*) FILTER (WHERE ps.classification = 'yellow') as yellow_count,
          COUNT(*) FILTER (WHERE ps.classification = 'red') as red_count,
          COUNT(*) FILTER (WHERE ps.classification = 'black') as black_count,
          AVG(ps.total_score) as avg_score,
          MIN(ps.total_score) as min_score,
          MAX(ps.total_score) as max_score
        FROM product_scores ps
        INNER JOIN products p ON ps.product_id = p.id
        ${tc?.isSuperAdmin ? sql`` : sql`WHERE p.tenant_id = ${tc.tenantId}`}
      `;

      const stats = result[0] || {};

      // Get recommendation counts (also filtered by tenant)
      const recResult = await sqlClient`
        SELECT
          ps.recommendation,
          COUNT(*) as count
        FROM product_scores ps
        INNER JOIN products p ON ps.product_id = p.id
        ${tc?.isSuperAdmin ? sql`` : sql`WHERE p.tenant_id = ${tc.tenantId}`}
        GROUP BY ps.recommendation
        ORDER BY count DESC
      `;

      res.json({
        totalProducts: Number(stats.total_products) || 0,
        byClassification: {
          green: Number(stats.green_count) || 0,
          yellow: Number(stats.yellow_count) || 0,
          red: Number(stats.red_count) || 0,
          black: Number(stats.black_count) || 0,
        },
        averageScore: stats.avg_score ? Number(stats.avg_score) / 10 : 0,
        minScore: stats.min_score ? Number(stats.min_score) / 10 : 0,
        maxScore: stats.max_score ? Number(stats.max_score) / 10 : 0,
        byRecommendation: recResult.map((r: any) => ({
          recommendation: r.recommendation,
          count: Number(r.count),
        })),
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch score stats:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy thống kê" });
    }
  });

  // GET /api/product-scores/filters - Get filter options
  app.get("/api/product-scores/filters", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;

      if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const categories = await sqlClient`
        SELECT DISTINCT p.category
        FROM product_scores ps
        INNER JOIN products p ON ps.product_id = p.id
        ${tc?.isSuperAdmin ? sql`` : sql`WHERE p.tenant_id = ${tc.tenantId}`}
        ORDER BY p.category
      `;

      res.json({
        categories: categories.map((c: any) => c.category).filter(Boolean),
        classifications: ["green", "yellow", "red", "black"],
        sortBy: [
          { value: "total_score", label: "Tổng điểm" },
          { value: "stock_status_score", label: "Trạng thái tồn kho" },
          { value: "turnover_score", label: "Vòng quay tồn kho" },
          { value: "profit_margin_score", label: "Lợi nhuận" },
          { value: "expiry_warning_score", label: "Hạn sử dụng" },
          { value: "calculated_at", label: "Thời gian tính" },
        ],
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch filters:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy bộ lọc" });
    }
  });

  // GET /api/product-scores/:productId - Get score for a specific product
  app.get("/api/product-scores/:productId", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { productId } = req.params;

      const result = await sqlClient`
        SELECT
          ps.*,
          p.sku, p.name, p.category, p.unit, p.cost_price, p.sell_price,
          p.current_stock, p.stock_warning, p.expiry_date, p.status,
          p.tenant_id
        FROM product_scores ps
        INNER JOIN products p ON ps.product_id = p.id
        WHERE ps.product_id = ${productId}
      `;

      if (!result.length) {
        return res.status(404).json({ message: "Không tìm thấy điểm sản phẩm" });
      }

      // Verify tenant ownership
      if (!tc?.isSuperAdmin && result[0].tenant_id !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this product" });
      }

      const row = result[0];
      res.json({
        id: row.id,
        productId: row.product_id,
        totalScore: row.total_score / 10,
        classification: row.classification,
        stockStatusScore: row.stock_status_score / 10,
        turnoverScore: row.turnover_score / 10,
        repurchaseRateScore: row.repurchase_rate_score / 10,
        expiryWarningScore: row.expiry_warning_score / 10,
        profitMarginScore: row.profit_margin_score / 10,
        priceStabilityScore: row.price_stability_score / 10,
        marketTrendScore: row.market_trend_score / 10,
        stockStatusRaw: row.stock_status_raw ? row.stock_status_raw / 100 : null,
        turnoverRaw: row.turnover_raw ? row.turnover_raw / 100 : null,
        repurchaseRateRaw: row.repurchase_rate_raw ? row.repurchase_rate_raw / 100 : null,
        expiryWarningRaw: row.expiry_warning_raw,
        profitMarginRaw: row.profit_margin_raw ? row.profit_margin_raw / 100 : null,
        priceStabilityRaw: row.price_stability_raw ? row.price_stability_raw / 100 : null,
        marketTrendRaw: row.market_trend_raw ? row.market_trend_raw / 100 : null,
        recommendation: row.recommendation,
        recommendationReason: row.recommendation_reason,
        calculatedAt: row.calculated_at,
        updatedAt: row.updated_at,
        product: {
          sku: row.sku,
          name: row.name,
          category: row.category,
          unit: row.unit,
          costPrice: row.cost_price,
          sellPrice: row.sell_price,
          currentStock: row.current_stock,
          stockWarning: row.stock_warning,
          expiryDate: row.expiry_date,
          status: row.status,
        },
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch product score:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy điểm sản phẩm" });
    }
  });

  // GET /api/product-scores/:productId/history - Get score history for a product
  app.get("/api/product-scores/:productId/history", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { productId } = req.params;
      const limit = parseInt(req.query.limit as string) || 30;

      // Verify product ownership first
      const product = await db.select().from(products).where(eq(products.id, productId)).limit(1);
      if (!product.length) {
        return res.status(404).json({ message: "Không tìm thấy sản phẩm" });
      }
      if (!tc?.isSuperAdmin && product[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this product" });
      }

      const result = await sqlClient`
        SELECT
          id,
          product_id,
          total_score,
          classification,
          recommendation,
          recorded_at
        FROM product_score_history
        WHERE product_id = ${productId}
        ORDER BY recorded_at DESC
        LIMIT ${limit}
      `;

      const history = result.map((row: any) => ({
        id: row.id,
        productId: row.product_id,
        totalScore: row.total_score / 10,
        classification: row.classification,
        recommendation: row.recommendation,
        recordedAt: row.recorded_at,
      }));

      res.json({ history });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch score history:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy lịch sử điểm" });
    }
  });

  // POST /api/product-scores/recalculate - Trigger manual recalculation
  app.post("/api/product-scores/recalculate", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { productId } = req.body;

      if (productId) {
        // Recalculate single product
        const productResult = await sqlClient`
          SELECT id, current_stock, stock_warning, cost_price, sell_price, expiry_date, tenant_id
          FROM products
          WHERE id = ${productId}
        `;

        if (!productResult.length) {
          return res.status(404).json({ message: "Không tìm thấy sản phẩm" });
        }

        // Verify tenant ownership
        if (!tc?.isSuperAdmin && productResult[0].tenant_id !== tc?.tenantId) {
          return res.status(403).json({ message: "Forbidden - You don't have access to this product" });
        }

        const product = productResult[0];
        const score = await calculateProductScore({
          productId: product.id,
          currentStock: Number(product.current_stock),
          stockWarning: Number(product.stock_warning),
          costPrice: Number(product.cost_price),
          sellPrice: Number(product.sell_price),
          expiryDate: product.expiry_date ? new Date(product.expiry_date) : null,
        });

        await storeProductScore(score);

        res.json({
          message: "Đã tính lại điểm sản phẩm",
          score: {
            totalScore: score.totalScore,
            classification: score.classification,
            recommendation: score.recommendation,
          },
        });
      } else {
        // Recalculate all (async)
        runScoringJob().catch(console.error);

        res.json({
          message: "Đã kích hoạt tính điểm hàng loạt",
          note: "Việc tính điểm chạy trong nền. Vui lòng đợi vài phút rồi làm mới trang.",
        });
      }
    } catch (error: any) {
      console.error("[ERROR] Failed to recalculate scores:", error);
      res.status(500).json({ message: error.message || "Lỗi khi tính lại điểm" });
    }
  });

  // ==================== STRATEGY & ACTION ROUTES ====================

  // ==================== CAMPAIGN ROUTES ====================

  // GET /api/strategy/campaigns - Get all campaigns
  app.get("/api/strategy/campaigns", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { status, type, limit, storeId: filterStoreId } = req.query;

      // Check tenant context
      if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      // Get user's assigned stores
      const userAssignedStores: string[] = tc?.assignedStores || [];
      const userStoreId = tc?.storeId;

      // Build raw SQL for complex scope filtering
      let results;
      if (tc?.isSuperAdmin) {
        // Super Admin sees all campaigns
        results = await db.select().from(campaigns)
          .orderBy(desc(campaigns.startDate))
          .limit(limit ? parseInt(limit as string) : 50);
      } else {
        // For regular users, filter by tenant AND by scope/store access
        // User can see campaigns if:
        // 1. scope = 'all_stores' (applies to all stores)
        // 2. scope = 'specific_store' AND storeId is in user's assigned stores
        // 3. scope = 'selected_stores' AND at least one selectedStoreId overlaps with user's assigned stores
        const allStoresCondition = eq(campaigns.scope, "all_stores");
        
        let specificStoreCondition;
        if (userAssignedStores.length > 0) {
          // User has multiple assigned stores
          specificStoreCondition = and(
            eq(campaigns.scope, "specific_store"),
            or(
              ...userAssignedStores.map((storeId: string) => eq(campaigns.storeId, storeId))
            )
          );
        } else if (userStoreId) {
          // User has single store
          specificStoreCondition = and(
            eq(campaigns.scope, "specific_store"),
            eq(campaigns.storeId, userStoreId)
          );
        }

        // For selected_stores scope, we need to check JSONB overlap
        // This requires raw SQL for proper JSONB array overlap check
        const tenantFilter = eq(campaigns.tenantId, tc.tenantId);

        // Get all campaigns for tenant first, then filter in JS for JSONB overlap
        const allCampaigns = await db.select().from(campaigns)
          .where(tenantFilter)
          .orderBy(desc(campaigns.startDate))
          .limit(limit ? parseInt(limit as string) : 100);

        // Filter campaigns based on scope and user's store access
        const accessibleStores = userAssignedStores.length > 0 
          ? userAssignedStores 
          : (userStoreId ? [userStoreId] : []);

        results = allCampaigns.filter((campaign) => {
          // all_stores: everyone can see
          if (campaign.scope === "all_stores") return true;
          
          // specific_store: check if storeId is in user's accessible stores
          if (campaign.scope === "specific_store") {
            if (!accessibleStores.length) return true; // No store restriction
            return campaign.storeId && accessibleStores.includes(campaign.storeId);
          }
          
          // selected_stores: check if any selectedStoreIds overlap with user's accessible stores
          if (campaign.scope === "selected_stores") {
            if (!accessibleStores.length) return true; // No store restriction
            const selectedStoreIds = (campaign.selectedStoreIds as string[]) || [];
            return selectedStoreIds.some((storeId: string) => accessibleStores.includes(storeId));
          }
          
          return true; // Default allow
        });

        // Apply additional filters
        if (status && typeof status === "string") {
          results = results.filter((c) => c.status === status);
        }
        if (type && typeof type === "string") {
          results = results.filter((c) => c.type === type);
        }
        if (filterStoreId && typeof filterStoreId === "string") {
          results = results.filter((c) => {
            if (c.scope === "all_stores") return true;
            if (c.scope === "specific_store") return c.storeId === filterStoreId;
            if (c.scope === "selected_stores") {
              return (c.selectedStoreIds as string[] || []).includes(filterStoreId);
            }
            return true;
          });
        }

        // Limit results
        results = results.slice(0, limit ? parseInt(limit as string) : 50);
      }

      // Calculate progress for each campaign
      const campaignsWithProgress = await Promise.all(
        results.map(async (campaign) => {
          // Get actual revenue and orders
          const targets = await db.select()
            .from(campaignTargets)
            .where(eq(campaignTargets.campaignId, campaign.id));

          const actualRevenue = targets.reduce((sum, t) => sum + (t.actualRevenue || 0), 0);
          const actualOrders = targets.reduce((sum, t) => sum + (t.actualOrders || 0), 0);

          const startDate = new Date(campaign.startDate as unknown as Date);
          const endDate = new Date(campaign.endDate as unknown as Date);
          const now = new Date();

          const totalDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
          const daysElapsed = Math.max(0, Math.ceil((now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
          const daysRemaining = Math.max(0, totalDays - daysElapsed);

          const revenueProgress = campaign.targetRevenue > 0
            ? (actualRevenue / campaign.targetRevenue) * 100
            : 0;
          const ordersProgress = campaign.targetOrders > 0
            ? (actualOrders / campaign.targetOrders) * 100
            : 0;

          return {
            ...campaign,
            actualRevenue,
            actualOrders,
            revenueProgress,
            ordersProgress,
            daysRemaining,
            daysElapsed,
            totalDays,
          };
        })
      );

      res.json({ campaigns: campaignsWithProgress });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch campaigns:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy danh sách chiến dịch" });
    }
  });

  // GET /api/strategy/campaigns/:id - Get a single campaign
  app.get("/api/strategy/campaigns/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      const campaign = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);

      if (!campaign.length) {
        return res.status(404).json({ message: "Không tìm thấy chiến dịch" });
      }

      // Get targets
      const targets = await db.select().from(campaignTargets).where(eq(campaignTargets.campaignId, id));

      const actualRevenue = targets.reduce((sum, t) => sum + (t.actualRevenue || 0), 0);
      const actualOrders = targets.reduce((sum, t) => sum + (t.actualOrders || 0), 0);

      res.json({
        campaign: {
          ...campaign[0],
          targets,
          actualRevenue,
          actualOrders,
        },
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch campaign:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy thông tin chiến dịch" });
    }
  });

  // GET /api/strategy/campaigns/:id/performance - Get campaign performance calculated by scope
  app.get("/api/strategy/campaigns/:id/performance", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const tc = (req as any).tenantContext;

      const campaign = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
      if (!campaign.length) {
        return res.status(404).json({ message: "Không tìm thấy chiến dịch" });
      }

      const camp = campaign[0];
      let storeFilter: string[] = [];

      // Determine which stores to include based on scope
      if (camp.scope === "specific_store" && camp.storeId) {
        storeFilter = [camp.storeId];
      } else if (camp.scope === "selected_stores" && camp.selectedStoreIds) {
        storeFilter = camp.selectedStoreIds as string[];
      }
      // For all_stores, storeFilter remains empty (include all)

      // Get orders within campaign date range and store scope
      const startDate = new Date(camp.startDate as unknown as Date);
      const endDate = new Date(camp.endDate as unknown as Date);

      let orderQuery = sqlClient`
        SELECT 
          COALESCE(SUM(total), 0) as total_revenue,
          COUNT(*) as total_orders
        FROM orders
        WHERE tenant_id = ${camp.tenantId}
          AND created_at >= ${startDate}
          AND created_at <= ${endDate}
      `;

      // Add store filter if scope is not all_stores
      if (storeFilter.length > 0) {
        const results = await sqlClient`
          SELECT
            COALESCE(SUM(total), 0) as total_revenue,
            COUNT(*) as total_orders
          FROM orders
          WHERE tenant_id = ${camp.tenantId}
            AND created_at >= ${startDate}
            AND created_at <= ${endDate}
            AND store_id IN ${sqlClient(storeFilter)}
        `;

        const actualRevenue = Number(results[0]?.total_revenue || 0);
        const actualOrders = Number(results[0]?.total_orders || 0);

        res.json({
          campaignId: id,
          scope: camp.scope,
          storeFilter,
          period: { startDate, endDate },
          performance: {
            actualRevenue,
            actualOrders,
            targetRevenue: camp.targetRevenue,
            targetOrders: camp.targetOrders,
            revenueProgress: camp.targetRevenue ? (actualRevenue / camp.targetRevenue) * 100 : 0,
            ordersProgress: camp.targetOrders ? (actualOrders / camp.targetOrders) * 100 : 0,
          },
        });
      } else {
        // All stores
        const results = await sqlClient`
          SELECT 
            COALESCE(SUM(total), 0) as total_revenue,
            COUNT(*) as total_orders
          FROM orders
          WHERE tenant_id = ${camp.tenantId}
            AND created_at >= ${startDate}
            AND created_at <= ${endDate}
        `;
        
        const actualRevenue = Number(results[0]?.total_revenue || 0);
        const actualOrders = Number(results[0]?.total_orders || 0);

        res.json({
          campaignId: id,
          scope: camp.scope,
          storeFilter: "all",
          period: { startDate, endDate },
          performance: {
            actualRevenue,
            actualOrders,
            targetRevenue: camp.targetRevenue,
            targetOrders: camp.targetOrders,
            revenueProgress: camp.targetRevenue ? (actualRevenue / camp.targetRevenue) * 100 : 0,
            ordersProgress: camp.targetOrders ? (actualOrders / camp.targetOrders) * 100 : 0,
          },
        });
      }
    } catch (error: any) {
      console.error("[ERROR] Failed to calculate campaign performance:", error);
      res.status(500).json({ message: error.message || "Lỗi khi tính toán hiệu suất" });
    }
  });

  // GET /api/strategy/campaigns/:id/stores - Get per-store performance breakdown
  app.get("/api/strategy/campaigns/:id/stores", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const tc = (req as any).tenantContext;

      const campaign = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
      if (!campaign.length) {
        return res.status(404).json({ message: "Không tìm thấy chiến dịch" });
      }

      const camp = campaign[0];
      const startDate = new Date(camp.startDate as unknown as Date);
      const endDate = new Date(camp.endDate as unknown as Date);

      // Get all stores for this tenant
      const tenantStores = await db.select({
        id: stores.id,
        name: stores.name,
      }).from(stores).where(eq(stores.tenantId, camp.tenantId));

      // Get per-store performance
      const storePerformance = await Promise.all(
        tenantStores.map(async (store) => {
          const results = await sqlClient`
            SELECT 
              COALESCE(SUM(total), 0) as total_revenue,
              COUNT(*) as total_orders
            FROM orders
            WHERE tenant_id = ${camp.tenantId}
              AND store_id = ${store.id}
              AND created_at >= ${startDate}
              AND created_at <= ${endDate}
          `;

          const revenue = Number(results[0]?.total_revenue || 0);
          const orders = Number(results[0]?.total_orders || 0);

          // Determine if this store is included in the campaign scope
          let included = false;
          if (camp.scope === "all_stores") {
            included = true;
          } else if (camp.scope === "specific_store") {
            included = camp.storeId === store.id;
          } else if (camp.scope === "selected_stores") {
            included = (camp.selectedStoreIds as string[] || []).includes(store.id);
          }

          return {
            storeId: store.id,
            storeName: store.name,
            included,
            revenue,
            orders,
            avgOrderValue: orders > 0 ? Math.round(revenue / orders) : 0,
          };
        })
      );

      // Sort by revenue (highest first)
      storePerformance.sort((a, b) => b.revenue - a.revenue);

      // Calculate totals
      const totals = storePerformance.reduce(
        (acc, store) => {
          if (store.included) {
            acc.includedRevenue += store.revenue;
            acc.includedOrders += store.orders;
          }
          acc.totalRevenue += store.revenue;
          acc.totalOrders += store.orders;
          return acc;
        },
        { includedRevenue: 0, includedOrders: 0, totalRevenue: 0, totalOrders: 0 }
      );

      res.json({
        campaignId: id,
        campaignName: camp.name,
        scope: camp.scope,
        period: { startDate, endDate },
        stores: storePerformance,
        totals,
        target: {
          revenue: camp.targetRevenue,
          orders: camp.targetOrders,
        },
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to get campaign store breakdown:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy dữ liệu theo cửa hàng" });
    }
  });

  app.post("/api/strategy/campaigns", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;

      // For Super Admins, get the first available tenant
      let tenantId = tc?.tenantId;
      if (tc?.isSuperAdmin && !tenantId) {
        const tenantResult = await db.select().from(tenants).where(eq(tenants.status, "active")).limit(1);
        if (tenantResult.length === 0) {
          return res.status(403).json({ message: "No active tenant found" });
        }
        tenantId = tenantResult[0].id;
      }

      // Check tenant context
      if (!tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const { name, type, description, startDate, endDate, targetRevenue, targetOrders, scope, storeId, selectedStoreIds } = req.body;

      // Validate required fields
      if (!name || !type || !startDate || !endDate || !targetRevenue || !targetOrders) {
        return res.status(400).json({ message: "Thiếu thông tin bắt buộc" });
      }

      // Validate dates
      const start = new Date(startDate);
      const end = new Date(endDate);
      if (end <= start) {
        return res.status(400).json({ message: "Ngày kết thúc phải sau ngày bắt đầu" });
      }

      // Get next campaign ID
      const counterResult = await db.select().from(campaignCounter).limit(1);
      let nextId = 1;
      if (counterResult.length > 0) {
        await db.update(campaignCounter).set({ counter: sql`counter + 1` });
        nextId = (counterResult[0].counter || 0) + 1;
      } else {
        await db.insert(campaignCounter).values({ counter: 1 });
      }

      const campaignId = `CMP-${tenantId.substring(0, 4).toUpperCase()}-${String(nextId).padStart(4, "0")}`;

      // Insert campaign
      await db.insert(campaigns).values({
        id: campaignId,
        name,
        type,
        description: description || null,
        startDate: start,
        endDate: end,
        targetRevenue,
        targetOrders,
        scope: scope || "all_stores",
        storeId: storeId || null,
        selectedStoreIds: selectedStoreIds || null,
        status: "planning",
        tenantId: tenantId,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // Create initial target entry
      await db.insert(campaignTargets).values({
        campaignId,
        targetRevenue,
        targetOrders,
        actualRevenue: 0,
        actualOrders: 0,
      });

      res.status(201).json({
        message: "Đã tạo chiến dịch thành công",
        campaignId,
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to create campaign:", error);
      res.status(500).json({ message: error.message || "Lỗi khi tạo chiến dịch" });
    }
  });

  // PATCH /api/strategy/campaigns/:id - Update a campaign
  app.patch("/api/strategy/campaigns/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const tc = (req as any).tenantContext;

      // Check if campaign exists and belongs to tenant
      const existing = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);

      if (!existing.length) {
        return res.status(404).json({ message: "Không tìm thấy chiến dịch" });
      }

      // Tenant check
      if (!tc?.isSuperAdmin && existing[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden" });
      }

      const { name, type, description, startDate, endDate, targetRevenue, targetOrders, scope, storeId, selectedStoreIds, status } = req.body;

      // Only allow editing planning or paused campaigns
      if (existing[0].status === "active" && req.body.status !== "paused" && req.body.status !== "completed") {
        return res.status(400).json({ message: "Không thể sửa chiến dịch đang chạy. Vui lòng tạm dừng trước." });
      }

      const updateData: any = {
        updatedAt: new Date(),
      };

      if (name !== undefined) updateData.name = name;
      if (type !== undefined) updateData.type = type;
      if (description !== undefined) updateData.description = description;
      if (startDate !== undefined) updateData.startDate = new Date(startDate);
      if (endDate !== undefined) updateData.endDate = new Date(endDate);
      if (targetRevenue !== undefined) updateData.targetRevenue = targetRevenue;
      if (targetOrders !== undefined) updateData.targetOrders = targetOrders;
      if (scope !== undefined) updateData.scope = scope;
      if (storeId !== undefined) updateData.storeId = storeId;
      if (selectedStoreIds !== undefined) updateData.selectedStoreIds = selectedStoreIds;
      if (status !== undefined) updateData.status = status;

      const updated = await db.update(campaigns)
        .set(updateData)
        .where(eq(campaigns.id, id))
        .returning();

      // Update targets if targets changed
      if (targetRevenue !== undefined || targetOrders !== undefined) {
        await db.update(campaignTargets)
          .set({
            targetRevenue: targetRevenue !== undefined ? targetRevenue : sql`target_revenue`,
            targetOrders: targetOrders !== undefined ? targetOrders : sql`target_orders`,
          })
          .where(eq(campaignTargets.campaignId, id));
      }

      res.json({
        message: "Cập nhật thành công",
        campaign: updated[0],
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to update campaign:", error);
      res.status(500).json({ message: error.message || "Lỗi khi cập nhật chiến dịch" });
    }
  });

  // DELETE /api/strategy/campaigns/:id - Delete a campaign
  app.delete("/api/strategy/campaigns/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const tc = (req as any).tenantContext;

      // Check if campaign exists
      const existing = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);

      if (!existing.length) {
        return res.status(404).json({ message: "Không tìm thấy chiến dịch" });
      }

      // Tenant check
      if (!tc?.isSuperAdmin && existing[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden" });
      }

      // Don't allow deleting active campaigns
      if (existing[0].status === "active") {
        return res.status(400).json({ message: "Không thể xóa chiến dịch đang chạy" });
      }

      await db.delete(campaigns).where(eq(campaigns.id, id));

      res.json({ message: "Đã xóa chiến dịch" });
    } catch (error: any) {
      console.error("[ERROR] Failed to delete campaign:", error);
      res.status(500).json({ message: error.message || "Lỗi khi xóa chiến dịch" });
    }
  });

  // PATCH /api/strategy/campaigns/:id/targets/:targetId - Update campaign target
  app.patch("/api/strategy/campaigns/:id/targets/:targetId", requireAuth, async (req: Request, res: Response) => {
    try {
      const { id: campaignId, targetId } = req.params;
      const tc = (req as any).tenantContext;
      const { actualRevenue, actualOrders, status, notes } = req.body;

      // Check if campaign exists
      const existing = await db.select().from(campaigns).where(eq(campaigns.id, campaignId)).limit(1);

      if (!existing.length) {
        return res.status(404).json({ message: "Không tìm thấy chiến dịch" });
      }

      // Tenant check
      if (!tc?.isSuperAdmin && existing[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden" });
      }

      // Check if target exists and belongs to campaign
      const targetResult = await db.select().from(campaignTargets)
        .where(eq(campaignTargets.id, targetId))
        .limit(1);

      if (!targetResult.length) {
        // Create new target if it doesn't exist (for newly generated targets)
        const newTarget = {
          id: targetId,
          campaignId,
          targetDate: new Date(),
          actualRevenue: actualRevenue || 0,
          actualOrders: actualOrders || 0,
          status: status || "not_started",
          notes: notes || null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        await db.insert(campaignTargets).values(newTarget);
      } else {
        // Update existing target
        const updateData: any = {
          updatedAt: new Date(),
        };
        if (actualRevenue !== undefined) updateData.actualRevenue = actualRevenue;
        if (actualOrders !== undefined) updateData.actualOrders = actualOrders;
        if (status !== undefined) updateData.status = status;
        if (notes !== undefined) updateData.notes = notes;

        await db.update(campaignTargets)
          .set(updateData)
          .where(eq(campaignTargets.id, targetId));
      }

      // Update campaign actuals (sum of all targets)
      const allTargets = await db.select().from(campaignTargets)
        .where(eq(campaignTargets.campaignId, campaignId));

      const totalRevenue = allTargets.reduce((sum, t) => sum + (t.actualRevenue || 0), 0);
      const totalOrders = allTargets.reduce((sum, t) => sum + (t.actualOrders || 0), 0);

      await db.update(campaigns)
        .set({
          actualRevenue: totalRevenue,
          actualOrders: totalOrders,
          updatedAt: new Date(),
        })
        .where(eq(campaigns.id, campaignId));

      res.json({ message: "Đã cập nhật target", actualRevenue: totalRevenue, actualOrders: totalOrders });
    } catch (error: any) {
      console.error("[ERROR] Failed to update campaign target:", error);
      res.status(500).json({ message: error.message || "Lỗi khi cập nhật target" });
    }
  });

  // GET /api/strategy/products/:productId/detail - Get product details for action modal
  app.get("/api/strategy/products/:productId/detail", requireAuth, async (req: Request, res: Response) => {
    try {
      const { productId } = req.params;
      const tc = (req as any).tenantContext;

      // Get product info
      const productResult = await db.select().from(products).where(eq(products.id, productId)).limit(1);

      if (!productResult.length) {
        return res.status(404).json({ message: "Không tìm thấy sản phẩm" });
      }

      const product = productResult[0];

      // Get sales data
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const sevenDaysAgo = new Date(todayStart);
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const thirtyDaysAgo = new Date(todayStart);
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const salesResult = await sqlClient`
        WITH daily_sales AS (
          SELECT
            DATE(o.created_at) as sale_date,
            COALESCE(SUM(oi.quantity), 0) as qty
          FROM orders o
          INNER JOIN order_items oi ON o.id = oi.order_id
          WHERE o.product_id = ${productId}
            AND o.status = 'completed'
            AND o.created_at >= ${thirtyDaysAgo.toISOString()}
          GROUP BY DATE(o.created_at)
        )
        SELECT
          COALESCE(SUM(CASE WHEN sale_date >= ${todayStart.toISOString()} THEN qty END), 0) as sold_today,
          COALESCE(SUM(CASE WHEN sale_date >= ${sevenDaysAgo.toISOString()} THEN qty END), 0) as sold_7days,
          COALESCE(SUM(qty), 0) as sold_30days
        FROM daily_sales
      `;

      // Get expiring lots
      const lotsResult = await sqlClient`
        SELECT
          lot_number,
          quantity,
          expiry_date,
          EXTRACT(DAY FROM expiry_date - CURRENT_DATE) as days_to_expiry
        FROM product_lots
        WHERE product_id = ${productId}
          AND expiry_date > CURRENT_DATE
          AND quantity > 0
        ORDER BY expiry_date ASC
        LIMIT 10
      `;

      // Get product score
      const scoreResult = await db.select().from(productScores)
        .where(eq(productScores.productId, productId))
        .orderBy(desc(productScores.calculatedAt))
        .limit(1);

      const soldToday = Number(salesResult[0]?.sold_today) || 0;
      const sold7Days = Number(salesResult[0]?.sold_7days) || 0;
      const sold30Days = Number(salesResult[0]?.sold_30days) || 0;

      const detail = {
        id: product.id,
        sku: product.sku,
        name: product.name,
        currentStock: Number(product.currentStock),
        stockWarning: Number(product.stockWarning),
        costPrice: Number(product.costPrice),
        sellPrice: Number(product.sellPrice),
        expiryDate: product.expiryDate ? new Date(product.expiryDate) : null,
        category: product.category,
        barcode: product.barcode,
        unit: product.unit,
        soldToday,
        sold7Days,
        sold30Days,
        sold7DaysAvg: sold7Days / 7,
        score: scoreResult[0] ? Number(scoreResult[0].totalScore) / 10 : undefined,
        classification: scoreResult[0]?.classification,
        lots: lotsResult.map((lot: any) => ({
          lotNumber: lot.lot_number,
          quantity: Number(lot.quantity),
          expiryDate: new Date(lot.expiry_date),
          daysToExpiry: Number(lot.days_to_expiry),
        })),
      };

      res.json({ product: detail });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch product detail:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy thông tin sản phẩm" });
    }
  });

  // GET /api/strategy/daily-summary - Get daily operations summary
  app.get("/api/strategy/daily-summary", requireAuth, async (req: Request, res: Response) => {
    try {
      const summary = await getDailySummary();
      res.json(summary);
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch daily summary:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy tổng quan ngày" });
    }
  });

  // GET /api/strategy/actions - Get all action recommendations
  app.get("/api/strategy/actions", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { status, type, priority, limit } = req.query;

      // Check tenant context
      if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      let query = db.select().from(actionRecommendations);

      // Add tenant filter for non-Super Admin users
      if (!tc?.isSuperAdmin && tc?.tenantId) {
        query = query.where(eq(actionRecommendations.tenantId, tc.tenantId));
      }

      // Add filters
      if (status && typeof status === "string") {
        query = query.where(eq(actionRecommendations.status, status as any));
      }
      if (type && typeof type === "string") {
        query = query.where(eq(actionRecommendations.type, type as any));
      }
      if (priority && typeof priority === "string") {
        query = query.where(eq(actionRecommendations.priority, priority as any));
      }

      // Order by priority (urgent first) then created date
      const results = await query
        .orderBy(desc(actionRecommendations.createdAt))
        .limit(limit ? parseInt(limit as string) : 50);

      res.json({ actions: results });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch actions:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy danh sách hành động" });
    }
  });

  // GET /api/strategy/actions/generate - Generate new action recommendations
  app.get("/api/strategy/actions/generate", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const tenantId = tc?.tenantId;
      const storeId = tc?.storeId;

      if (!tenantId && !tc?.isSuperAdmin) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const actions = await generateAllActions();

      // Store generated actions in database
      const userId = req.session?.user?.id;
      const now = new Date();

      for (const action of actions) {
        // Check if action already exists (by ID pattern)
        const existing = await db.select()
          .from(actionRecommendations)
          .where(eq(actionRecommendations.id, action.id))
          .limit(1);

        if (existing.length === 0) {
          await db.insert(actionRecommendations).values({
            id: action.id,
            campaignId: null,
            productId: action.productId || null,
            type: action.type,
            priority: action.priority,
            status: "pending",
            title: action.title,
            description: action.description,
            suggestion: action.suggestion,
            expectedImpact: action.expectedImpact || null,
            effortEstimate: action.effortEstimate || null,
            contextData: action.contextData as any,
            storeContext: action.storeContext as any,
            storeId: action.storeId || storeId || null,
            tenantId: tenantId || null,
            assignedTo: userId || null,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      res.json({
        message: `Đã tạo ${actions.length} hành động đề xuất`,
        actions,
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to generate actions:", error);
      res.status(500).json({ message: error.message || "Lỗi khi tạo hành động đề xuất" });
    }
  });

  // PATCH /api/strategy/actions/:id - Update action status
  app.patch("/api/strategy/actions/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;
      const { status, effectivenessScore, userFeedback, outcome } = req.body;

      // Check ownership first
      const action = await db.select().from(actionRecommendations).where(eq(actionRecommendations.id, id)).limit(1);
      if (!action.length) {
        return res.status(404).json({ message: "Không tìm thấy hành động" });
      }
      if (!tc?.isSuperAdmin && action[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this action" });
      }

      const currentAction = action[0];
      const updateData: any = {
        status,
        updatedAt: new Date(),
      };

      if (status === "completed") {
        updateData.completedAt = new Date();
      }

      if (effectivenessScore !== undefined) {
        updateData.effectivenessScore = effectivenessScore;
      }

      if (userFeedback !== undefined) {
        updateData.userFeedback = userFeedback;
      }

      const updated = await db.update(actionRecommendations)
        .set(updateData)
        .where(eq(actionRecommendations.id, id))
        .returning();

      if (!updated.length) {
        return res.status(404).json({ message: "Không tìm thấy hành động" });
      }

      // Auto-log to strategy_history when action is completed
      if (status === "completed" && currentAction.status !== "completed") {
        try {
          const historyId = `HIST-${Date.now()}-${randomUUID().substring(0, 8)}`;
          
          await db.insert(strategyHistory).values({
            id: historyId,
            campaignId: currentAction.campaignId || null,
            actionTaken: currentAction.title,
            actionType: currentAction.type as any,
            contextBefore: null,
            outcome: (outcome as any) || "unknown",
            contextAfter: null,
            effectivenessScore: effectivenessScore || null,
            lessonsLearned: userFeedback || null,
            tenantId: currentAction.tenantId,
            storeId: null,
            actionTimestamp: new Date(),
            resultTimestamp: effectivenessScore ? new Date() : null,
          });

          console.log(`[INFO] Auto-logged action ${id} to strategy_history as ${historyId}`);
        } catch (historyError) {
          console.error("[WARN] Failed to auto-log to strategy_history:", historyError);
          // Don't fail the main request if history logging fails
        }
      }

      res.json({
        action: updated[0],
        message: "Cập nhật thành công",
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to update action:", error);
      res.status(500).json({ message: error.message || "Lỗi khi cập nhật hành động" });
    }
  });

  // DELETE /api/strategy/actions/:id - Dismiss/delete action
  app.delete("/api/strategy/actions/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;

      // Check ownership first
      const action = await db.select().from(actionRecommendations).where(eq(actionRecommendations.id, id)).limit(1);
      if (!action.length) {
        return res.status(404).json({ message: "Không tìm thấy hành động" });
      }
      if (!tc?.isSuperAdmin && action[0].tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - You don't have access to this action" });
      }

      await db.delete(actionRecommendations).where(eq(actionRecommendations.id, id));

      res.json({ message: "Đã xóa hành động" });
    } catch (error: any) {
      console.error("[ERROR] Failed to delete action:", error);
      res.status(500).json({ message: error.message || "Lỗi khi xóa hành động" });
    }
  });

  // POST /api/strategy/actions/cleanup - Clean up old completed/dismissed actions
  app.post("/api/strategy/actions/cleanup", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { days = 30 } = req.body;
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - days);

      // Filter by tenant for non-Super Admin users
      const deleted = await db.delete(actionRecommendations)
        .where(sql`
          status IN ('completed', 'dismissed')
          AND (completed_at < ${cutoffDate} OR updated_at < ${cutoffDate})
          ${tc?.isSuperAdmin ? sql`` : sql`AND tenant_id = ${tc.tenantId}`}
        `);

      res.json({
        message: `Đã xóa các hành động cũ hơn ${days} ngày`,
        deletedCount: deleted.rowCount || 0,
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to cleanup actions:", error);
      res.status(500).json({ message: error.message || "Lỗi khi dọn dẹp hành động" });
    }
  });

  // ==================== STRATEGY HISTORY ROUTES (Phase 4) ====================

  // GET /api/strategy/history - Get strategy history with filters
  app.get("/api/strategy/history", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { campaignId, actionType, outcome, limit, startDate, endDate } = req.query;

      // Check tenant context
      if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      // Build conditions array
      const conditions = [];
      
      if (!tc?.isSuperAdmin && tc?.tenantId) {
        conditions.push(eq(strategyHistory.tenantId, tc.tenantId));
      }
      
      if (campaignId && typeof campaignId === "string") {
        conditions.push(eq(strategyHistory.campaignId, campaignId));
      }
      
      if (actionType && typeof actionType === "string") {
        conditions.push(eq(strategyHistory.actionType, actionType as any));
      }
      
      if (outcome && typeof outcome === "string") {
        conditions.push(eq(strategyHistory.outcome, outcome as any));
      }

      // Query with conditions
      let query = db.select().from(strategyHistory);
      if (conditions.length > 0) {
        query = query.where(and(...conditions));
      }

      const results = await query
        .orderBy(desc(strategyHistory.actionTimestamp))
        .limit(limit ? parseInt(limit as string) : 50);

      // Get campaign names for display
      const campaignIds = [...new Set(results.filter(r => r.campaignId).map(r => r.campaignId))];
      const campaignNames: Record<string, string> = {};
      
      if (campaignIds.length > 0) {
        const campaignResults = await db.select({
          id: campaigns.id,
          name: campaigns.name,
        }).from(campaigns).where(sql`${campaigns.id} IN ${campaignIds}`);
        
        campaignResults.forEach(c => {
          campaignNames[c.id] = c.name;
        });
      }

      // Enrich results with campaign names
      const enrichedResults = results.map(h => ({
        ...h,
        campaignName: h.campaignId ? campaignNames[h.campaignId] || "Unknown" : null,
      }));

      res.json({ 
        history: enrichedResults,
        total: results.length,
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch strategy history:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy lịch sử chiến lược" });
    }
  });

  // GET /api/strategy/history/effectiveness - Get effectiveness metrics over time
  app.get("/api/strategy/history/effectiveness", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { days = 30, groupBy = "day" } = req.query;

      // Check tenant context
      if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const daysNum = parseInt(days as string);
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysNum);

      // Get effectiveness data grouped by date
      const tenantFilter = tc?.isSuperAdmin ? sql`1=1` : sql`tenant_id = ${tc.tenantId}`;
      
      const effectivenessData = await sqlClient`
        SELECT 
          DATE(action_timestamp) as date,
          action_type,
          outcome,
          COUNT(*) as count,
          COALESCE(AVG(effectiveness_score), 0) as avg_effectiveness
        FROM strategy_history
        WHERE ${tenantFilter}
          AND action_timestamp >= ${startDate}
        GROUP BY DATE(action_timestamp), action_type, outcome
        ORDER BY date DESC
      `;

      // Get summary stats
      const summaryStats = await sqlClient`
        SELECT 
          outcome,
          COUNT(*) as count,
          COALESCE(AVG(effectiveness_score), 0) as avg_effectiveness
        FROM strategy_history
        WHERE ${tenantFilter}
          AND action_timestamp >= ${startDate}
        GROUP BY outcome
      `;

      // Get action type breakdown
      const actionTypeStats = await sqlClient`
        SELECT 
          action_type,
          COUNT(*) as count,
          COALESCE(AVG(effectiveness_score), 0) as avg_effectiveness,
          SUM(CASE WHEN outcome = 'success' THEN 1 ELSE 0 END) as success_count,
          SUM(CASE WHEN outcome = 'failure' THEN 1 ELSE 0 END) as failure_count
        FROM strategy_history
        WHERE ${tenantFilter}
          AND action_timestamp >= ${startDate}
        GROUP BY action_type
        ORDER BY count DESC
      `;

      // Calculate overall metrics
      const totalActions = summaryStats.reduce((sum, s) => sum + Number(s.count), 0);
      const successfulActions = summaryStats.find(s => s.outcome === "success")?.count || 0;
      const successRate = totalActions > 0 ? (Number(successfulActions) / totalActions) * 100 : 0;
      const avgEffectiveness = summaryStats.length > 0
        ? summaryStats.reduce((sum, s) => sum + (Number(s.avg_effectiveness) * Number(s.count)), 0) / totalActions
        : 0;

      res.json({
        period: { startDate, days: daysNum },
        summary: {
          totalActions,
          successRate: Math.round(successRate * 10) / 10,
          avgEffectiveness: Math.round(avgEffectiveness * 10) / 10,
          outcomeBreakdown: summaryStats.map(s => ({
            outcome: s.outcome,
            count: Number(s.count),
            avgEffectiveness: Math.round(Number(s.avg_effectiveness) * 10) / 10,
          })),
        },
        byActionType: actionTypeStats.map(s => ({
          actionType: s.action_type,
          count: Number(s.count),
          avgEffectiveness: Math.round(Number(s.avg_effectiveness) * 10) / 10,
          successCount: Number(s.success_count),
          failureCount: Number(s.failure_count),
          successRate: Number(s.count) > 0 
            ? Math.round((Number(s.success_count) / Number(s.count)) * 1000) / 10 
            : 0,
        })),
        timeline: effectivenessData.map(d => ({
          date: d.date,
          actionType: d.action_type,
          outcome: d.outcome,
          count: Number(d.count),
          avgEffectiveness: Math.round(Number(d.avg_effectiveness) * 10) / 10,
        })),
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch effectiveness metrics:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy metrics hiệu quả" });
    }
  });

  // GET /api/strategy/actions/history - Get action history (completed/dismissed actions)
  app.get("/api/strategy/actions/history", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { type, limit, days = 30 } = req.query;

      // Check tenant context
      if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const daysNum = parseInt(days as string);
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysNum);

      // Build conditions
      const conditions = [
        sql`${actionRecommendations.status} IN ('completed', 'dismissed')`,
        gte(actionRecommendations.updatedAt, startDate),
      ];
      
      if (!tc?.isSuperAdmin && tc?.tenantId) {
        conditions.push(eq(actionRecommendations.tenantId, tc.tenantId));
      }
      
      if (type && typeof type === "string") {
        conditions.push(eq(actionRecommendations.type, type as any));
      }

      const results = await db.select()
        .from(actionRecommendations)
        .where(and(...conditions))
        .orderBy(desc(actionRecommendations.completedAt))
        .limit(limit ? parseInt(limit as string) : 50);

      // Group by status for summary
      const completedCount = results.filter(r => r.status === "completed").length;
      const dismissedCount = results.filter(r => r.status === "dismissed").length;

      // Group by type
      const byType = results.reduce((acc, r) => {
        acc[r.type] = (acc[r.type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      // Calculate avg effectiveness for completed actions
      const completedWithScore = results.filter(r => r.status === "completed" && r.effectivenessScore !== null);
      const avgEffectiveness = completedWithScore.length > 0
        ? completedWithScore.reduce((sum, r) => sum + (r.effectivenessScore || 0), 0) / completedWithScore.length
        : 0;

      res.json({
        actions: results,
        summary: {
          total: results.length,
          completed: completedCount,
          dismissed: dismissedCount,
          avgEffectiveness: Math.round(avgEffectiveness * 10) / 10,
          byType,
        },
        period: { startDate, days: daysNum },
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch action history:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy lịch sử hành động" });
    }
  });

  // ==================== CAMPAIGN REPORTS (Phase 5) ====================

  // GET /api/strategy/reports/campaign-performance/:id - Campaign Performance Report
  app.get("/api/strategy/reports/campaign-performance/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;

      // Get campaign
      const campaignResult = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
      if (!campaignResult.length) {
        return res.status(404).json({ message: "Không tìm thấy chiến dịch" });
      }
      const campaign = campaignResult[0];

      // Tenant check
      if (!tc?.isSuperAdmin && campaign.tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden" });
      }

      // Get daily targets
      const targets = await db.select().from(campaignTargets)
        .where(eq(campaignTargets.campaignId, id))
        .orderBy(campaignTargets.targetDate);

      // Calculate performance metrics
      const totalDays = targets.length || 1;
      const completedDays = targets.filter(t => t.status === "green").length;
      const totalTargetRevenue = targets.reduce((sum, t) => sum + (t.targetRevenue || 0), 0);
      const totalActualRevenue = targets.reduce((sum, t) => sum + (t.actualRevenue || 0), 0);
      const totalTargetOrders = targets.reduce((sum, t) => sum + (t.targetOrders || 0), 0);
      const totalActualOrders = targets.reduce((sum, t) => sum + (t.actualOrders || 0), 0);

      const revenueProgress = totalTargetRevenue > 0 ? (totalActualRevenue / totalTargetRevenue) * 100 : 0;
      const ordersProgress = totalTargetOrders > 0 ? (totalActualOrders / totalTargetOrders) * 100 : 0;
      const avgDailyRevenue = totalActualRevenue / (completedDays || 1);
      const avgDailyOrders = totalActualOrders / (completedDays || 1);

      // Get order data for the campaign period
      const orderStats = await sqlClient`
        SELECT 
          DATE(created_at) as order_date,
          COUNT(*) as order_count,
          COALESCE(SUM(total), 0) as revenue,
          COALESCE(AVG(total), 0) as avg_order_value
        FROM orders
        WHERE status = 'completed'
          AND created_at >= ${campaign.startDate}
          AND created_at <= ${campaign.endDate || new Date()}
          ${tc?.isSuperAdmin ? sql`` : sql`AND tenant_id = ${tc.tenantId}`}
        GROUP BY DATE(created_at)
        ORDER BY order_date
      `;

      // Daily breakdown
      const dailyBreakdown = targets.map(t => ({
        date: t.targetDate,
        targetRevenue: t.targetRevenue || 0,
        actualRevenue: t.actualRevenue || 0,
        targetOrders: t.targetOrders || 0,
        actualOrders: t.actualOrders || 0,
        status: t.status,
        revenueProgress: t.targetRevenue ? ((t.actualRevenue || 0) / t.targetRevenue) * 100 : 0,
        ordersProgress: t.targetOrders ? ((t.actualOrders || 0) / t.targetOrders) * 100 : 0,
      }));

      res.json({
        reportType: "campaign-performance",
        generatedAt: new Date().toISOString(),
        campaign: {
          id: campaign.id,
          name: campaign.name,
          type: campaign.type,
          status: campaign.status,
          startDate: campaign.startDate,
          endDate: campaign.endDate,
          scope: campaign.scope,
          description: campaign.description,
        },
        summary: {
          totalDays,
          completedDays,
          progressPercent: Math.round((completedDays / totalDays) * 100),
          targetRevenue: totalTargetRevenue,
          actualRevenue: totalActualRevenue,
          revenueProgress: Math.round(revenueProgress * 10) / 10,
          targetOrders: totalTargetOrders,
          actualOrders: totalActualOrders,
          ordersProgress: Math.round(ordersProgress * 10) / 10,
          avgDailyRevenue: Math.round(avgDailyRevenue),
          avgDailyOrders: Math.round(avgDailyOrders * 10) / 10,
          avgOrderValue: totalActualOrders > 0 ? Math.round(totalActualRevenue / totalActualOrders) : 0,
        },
        dailyBreakdown,
        orderStats: orderStats.map(s => ({
          date: s.order_date,
          orderCount: Number(s.order_count),
          revenue: Math.round(Number(s.revenue)),
          avgOrderValue: Math.round(Number(s.avg_order_value)),
        })),
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to generate campaign performance report:", error);
      res.status(500).json({ message: error.message || "Lỗi khi tạo báo cáo" });
    }
  });

  // GET /api/strategy/reports/roi-analysis/:id - ROI Analysis Report
  app.get("/api/strategy/reports/roi-analysis/:id", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { id } = req.params;

      // Get campaign
      const campaignResult = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
      if (!campaignResult.length) {
        return res.status(404).json({ message: "Không tìm thấy chiến dịch" });
      }
      const campaign = campaignResult[0];

      // Tenant check
      if (!tc?.isSuperAdmin && campaign.tenantId !== tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden" });
      }

      // Get revenue data during campaign
      const campaignRevenue = await sqlClient`
        SELECT 
          COALESCE(SUM(total), 0) as total_revenue,
          COUNT(*) as total_orders
        FROM orders
        WHERE status = 'completed'
          AND created_at >= ${campaign.startDate}
          AND created_at <= ${campaign.endDate || new Date()}
          ${tc?.isSuperAdmin ? sql`` : sql`AND tenant_id = ${tc.tenantId}`}
      `;

      // Get revenue from prior period (same duration before campaign)
      const campaignDuration = campaign.endDate 
        ? Math.ceil((new Date(campaign.endDate).getTime() - new Date(campaign.startDate).getTime()) / (1000 * 60 * 60 * 24))
        : 30;
      const priorStart = new Date(campaign.startDate);
      priorStart.setDate(priorStart.getDate() - campaignDuration);

      const priorRevenue = await sqlClient`
        SELECT 
          COALESCE(SUM(total), 0) as total_revenue,
          COUNT(*) as total_orders
        FROM orders
        WHERE status = 'completed'
          AND created_at >= ${priorStart}
          AND created_at < ${campaign.startDate}
          ${tc?.isSuperAdmin ? sql`` : sql`AND tenant_id = ${tc.tenantId}`}
      `;

      // Calculate ROI metrics
      const currentRevenue = Number(campaignRevenue[0]?.total_revenue || 0);
      const currentOrders = Number(campaignRevenue[0]?.total_orders || 0);
      const priorRevenueVal = Number(priorRevenue[0]?.total_revenue || 0);
      const priorOrdersVal = Number(priorRevenue[0]?.total_orders || 0);

      const revenueGrowth = priorRevenueVal > 0 
        ? ((currentRevenue - priorRevenueVal) / priorRevenueVal) * 100 
        : currentRevenue > 0 ? 100 : 0;
      const ordersGrowth = priorOrdersVal > 0 
        ? ((currentOrders - priorOrdersVal) / priorOrdersVal) * 100 
        : currentOrders > 0 ? 100 : 0;

      // Estimate costs (using budget if available)
      const estimatedCost = 0;
      const roi = estimatedCost > 0 
        ? ((currentRevenue - priorRevenueVal - estimatedCost) / estimatedCost) * 100 
        : 0;

      // Get actions related to this campaign
      const actionsResult = await db.select().from(actionRecommendations)
        .where(eq(actionRecommendations.campaignId, id));
      
      const completedActions = actionsResult.filter(a => a.status === "completed").length;
      const totalActions = actionsResult.length;

      res.json({
        reportType: "roi-analysis",
        generatedAt: new Date().toISOString(),
        campaign: {
          id: campaign.id,
          name: campaign.name,
          type: campaign.type,
          budget: campaign.budget,
          startDate: campaign.startDate,
          endDate: campaign.endDate,
          durationDays: campaignDuration,
        },
        performance: {
          current: {
            period: `${new Date(campaign.startDate).toLocaleDateString("vi-VN")} - ${campaign.endDate ? new Date(campaign.endDate).toLocaleDateString("vi-VN") : "Đang chạy"}`,
            revenue: Math.round(currentRevenue),
            orders: currentOrders,
            avgOrderValue: currentOrders > 0 ? Math.round(currentRevenue / currentOrders) : 0,
          },
          prior: {
            period: `${priorStart.toLocaleDateString("vi-VN")} - ${new Date(campaign.startDate).toLocaleDateString("vi-VN")}`,
            revenue: Math.round(priorRevenueVal),
            orders: priorOrdersVal,
            avgOrderValue: priorOrdersVal > 0 ? Math.round(priorRevenueVal / priorOrdersVal) : 0,
          },
          growth: {
            revenueGrowth: Math.round(revenueGrowth * 10) / 10,
            ordersGrowth: Math.round(ordersGrowth * 10) / 10,
            revenueIncrease: Math.round(currentRevenue - priorRevenueVal),
            ordersIncrease: currentOrders - priorOrdersVal,
          },
        },
        roi: {
          estimatedCost: estimatedCost,
          netRevenue: Math.round(currentRevenue - priorRevenueVal),
          netProfit: Math.round(currentRevenue - priorRevenueVal - estimatedCost),
          roiPercent: Math.round(roi * 10) / 10,
          costPerOrder: currentOrders > 0 ? Math.round(estimatedCost / currentOrders) : 0,
        },
        actions: {
          total: totalActions,
          completed: completedActions,
          completionRate: totalActions > 0 ? Math.round((completedActions / totalActions) * 100) : 0,
        },
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to generate ROI analysis report:", error);
      res.status(500).json({ message: error.message || "Lỗi khi tạo báo cáo ROI" });
    }
  });

  // GET /api/strategy/reports/action-effectiveness - Action Effectiveness Report
  app.get("/api/strategy/reports/action-effectiveness", requireAuth, async (req: Request, res: Response) => {
    try {
      const tc = (req as any).tenantContext;
      const { days = 30, campaignId } = req.query;

      // Check tenant context
      if (!tc?.isSuperAdmin && !tc?.tenantId) {
        return res.status(403).json({ message: "Forbidden - No tenant context" });
      }

      const daysNum = parseInt(days as string);
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysNum);

      // Get strategy history with effectiveness scores
      const tenantFilter = tc?.isSuperAdmin ? sql`1=1` : sql`tenant_id = ${tc.tenantId}`;
      const campaignFilter = campaignId ? sql`AND campaign_id = ${campaignId}` : sql``;

      const historyData = await sqlClient`
        SELECT 
          action_type,
          outcome,
          effectiveness_score,
          lessons_learned,
          action_taken,
          action_timestamp
        FROM strategy_history
        WHERE ${tenantFilter}
          AND action_timestamp >= ${startDate}
          ${campaignFilter}
        ORDER BY action_timestamp DESC
      `;

      // Group by action type
      const byActionType: Record<string, {
        total: number;
        success: number;
        failure: number;
        partial: number;
        unknown: number;
        avgEffectiveness: number;
        scores: number[];
      }> = {};

      historyData.forEach((h: any) => {
        const type = h.action_type;
        if (!byActionType[type]) {
          byActionType[type] = { total: 0, success: 0, failure: 0, partial: 0, unknown: 0, avgEffectiveness: 0, scores: [] };
        }
        byActionType[type].total++;
        byActionType[type][h.outcome as keyof typeof byActionType[typeof type]]++;
        if (h.effectiveness_score) {
          byActionType[type].scores.push(Number(h.effectiveness_score));
        }
      });

      // Calculate averages
      Object.keys(byActionType).forEach(type => {
        const scores = byActionType[type].scores;
        byActionType[type].avgEffectiveness = scores.length > 0 
          ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length * 10) / 10 
          : 0;
      });

      // Top performing actions
      const topActions = historyData
        .filter((h: any) => h.effectiveness_score && h.outcome === "success")
        .sort((a: any, b: any) => Number(b.effectiveness_score) - Number(a.effectiveness_score))
        .slice(0, 10)
        .map((h: any) => ({
          actionTaken: h.action_taken,
          actionType: h.action_type,
          effectivenessScore: Number(h.effectiveness_score),
          timestamp: h.action_timestamp,
        }));

      // Lessons learned compilation
      const lessonsLearned = historyData
        .filter((h: any) => h.lessons_learned)
        .slice(0, 20)
        .map((h: any) => ({
          lesson: h.lessons_learned,
          actionType: h.action_type,
          outcome: h.outcome,
          effectivenessScore: h.effectiveness_score ? Number(h.effectiveness_score) : null,
        }));

      // Overall summary
      const totalActions = historyData.length;
      const successActions = historyData.filter((h: any) => h.outcome === "success").length;
      const allScores = historyData.filter((h: any) => h.effectiveness_score).map((h: any) => Number(h.effectiveness_score));
      const overallAvgEffectiveness = allScores.length > 0 
        ? Math.round(allScores.reduce((a, b) => a + b, 0) / allScores.length * 10) / 10 
        : 0;

      res.json({
        reportType: "action-effectiveness",
        generatedAt: new Date().toISOString(),
        period: {
          startDate,
          days: daysNum,
        },
        summary: {
          totalActions,
          successRate: totalActions > 0 ? Math.round((successActions / totalActions) * 100 * 10) / 10 : 0,
          overallAvgEffectiveness,
          actionTypesCount: Object.keys(byActionType).length,
        },
        byActionType: Object.entries(byActionType).map(([type, data]) => ({
          actionType: type,
          total: data.total,
          success: data.success,
          failure: data.failure,
          partial: data.partial,
          unknown: data.unknown,
          successRate: data.total > 0 ? Math.round((data.success / data.total) * 100 * 10) / 10 : 0,
          avgEffectiveness: data.avgEffectiveness,
        })).sort((a, b) => b.avgEffectiveness - a.avgEffectiveness),
        topPerformingActions: topActions,
        lessonsLearned,
        recommendations: generateRecommendations(byActionType),
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to generate action effectiveness report:", error);
      res.status(500).json({ message: error.message || "Lỗi khi tạo báo cáo hiệu quả" });
    }
  });

  // Helper function to generate recommendations
  function generateRecommendations(byActionType: Record<string, any>): string[] {
    const recommendations: string[] = [];
    
    Object.entries(byActionType).forEach(([type, data]) => {
      const successRate = data.total > 0 ? (data.success / data.total) * 100 : 0;
      const typeLabels: Record<string, string> = {
        inventory: "Quản lý tồn kho",
        pricing: "Định giá",
        marketing: "Marketing",
        promotion: "Khuyến mãi",
        strategic: "Chiến lược",
      };
      const label = typeLabels[type] || type;
      
      if (successRate >= 70 && data.avgEffectiveness >= 70) {
        recommendations.push(`✅ ${label}: Hiệu quả cao (${Math.round(successRate)}% thành công). Tiếp tục phát huy.`);
      } else if (successRate < 40 || data.avgEffectiveness < 40) {
        recommendations.push(`⚠️ ${label}: Cần cải thiện (${Math.round(successRate)}% thành công). Xem xét lại chiến lược.`);
      } else {
        recommendations.push(`📊 ${label}: Hiệu quả trung bình (${Math.round(successRate)}% thành công). Có thể tối ưu thêm.`);
      }
    });
    
    return recommendations;
  }

  // ==================== MULTI-STORE STRATEGY ROUTES ====================

  // GET /api/strategy/stores - Get all stores for the tenant
  app.get("/api/strategy/stores", requireAuth, async (req: Request, res: Response) => {
    try {
      const stores = await getTenantStores();
      res.json({ stores });
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch stores:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy danh sách cửa hàng" });
    }
  });

  // GET /api/strategy/stores/comparison - Get store comparison data
  app.get("/api/strategy/stores/comparison", requireAuth, async (req: Request, res: Response) => {
    try {
      const comparison = await getStoreComparison();
      res.json(comparison);
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch store comparison:", error);
      res.status(500).json({ message: error.message || "Lỗi khi so sánh cửa hàng" });
    }
  });

  // GET /api/strategy/stores/:storeId/metrics - Get metrics for a specific store
  app.get("/api/strategy/stores/:storeId/metrics", requireAuth, async (req: Request, res: Response) => {
    try {
      const { storeId } = req.params;
      const metrics = await getStoreMetricsForStore(storeId);
      res.json(metrics);
    } catch (error: any) {
      console.error("[ERROR] Failed to fetch store metrics:", error);
      res.status(500).json({ message: error.message || "Lỗi khi lấy chỉ số cửa hàng" });
    }
  });

  // GET /api/strategy/stores/:storeId/actions - Generate/get actions for a specific store
  app.get("/api/strategy/stores/:storeId/actions", requireAuth, async (req: Request, res: Response) => {
    try {
      const { storeId } = req.params;
      const actions = await generateActionsForStore(storeId);
      res.json({ actions });
    } catch (error: any) {
      console.error("[ERROR] Failed to generate store actions:", error);
      res.status(500).json({ message: error.message || "Lỗi khi tạo hành động cho cửa hàng" });
    }
  });

  // POST /api/strategy/stores/actions/generate-all - Generate actions for all stores
  app.post("/api/strategy/stores/actions/generate-all", requireAuth, async (req: Request, res: Response) => {
    try {
      const stores = await getTenantStores();
      const allActions: any[] = [];
      const now = new Date();
      const userId = req.session?.user?.id;

      for (const store of stores) {
        const storeActions = await generateActionsForStore(store.id);

        for (const action of storeActions) {
          // Check if action already exists
          const existing = await db.select()
            .from(actionRecommendations)
            .where(eq(actionRecommendations.id, action.id))
            .limit(1);

          if (existing.length === 0) {
            await db.insert(actionRecommendations).values({
              id: action.id,
              campaignId: null,
              productId: action.productId || null,
              type: action.type,
              priority: action.priority,
              status: "pending",
              title: action.title,
              description: action.description,
              suggestion: action.suggestion,
              expectedImpact: action.expectedImpact || null,
              effortEstimate: action.effortEstimate || null,
              contextData: action.contextData as any,
              storeContext: action.storeContext as any,
              storeId: action.storeId || null,
              assignedTo: userId || null,
              createdAt: now,
              updatedAt: now,
            });
          }
        }

        allActions.push(...storeActions);
      }

      res.json({
        message: `Đã tạo ${allActions.length} hành động cho ${stores.length} cửa hàng`,
        actions: allActions,
        storeCount: stores.length,
      });
    } catch (error: any) {
      console.error("[ERROR] Failed to generate all store actions:", error);
      res.status(500).json({ message: error.message || "Lỗi khi tạo hành động cho tất cả cửa hàng" });
    }
  });

  return httpServer;
}
