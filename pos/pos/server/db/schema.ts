import { pgTable, text, integer, decimal, timestamp, pgEnum, uuid, jsonb, varchar, serial, boolean } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// Enum for activity log action type
export const activityActionEnum = pgEnum("activity_action", [
  "product_create",
  "product_update",
  "product_delete",
  "product_import",
  "product_export",
  "inventory_in",
  "inventory_out",
  "inventory_adjust",
  "order_create",
  "order_delete",
  "order_return",
  "order_settle_debt",
  "import_receipt_create",
  "import_receipt_confirm",
  "import_receipt_cancel",
]);

// Enum for product status
export const productStatusEnum = pgEnum("product_status", ["active", "inactive"]);

// Enum for inventory movement type
export const movementTypeEnum = pgEnum("movement_type", ["IN", "OUT", "ADJUST"]);

// Enum for payment method
export const paymentMethodEnum = pgEnum("payment_method", ["cash", "card", "transfer", "debt"]);

// Enum for order status
export const orderStatusEnum = pgEnum("order_status", ["pending", "completed", "cancelled"]);

// Enum for user role
// Note: StaffPipCustom will be displayed as "StaffPip*" in UI
export const userRoleEnum = pgEnum("user_role", ["AdminPip", "StaffPip", "StaffPipCustom", "SuperAdmin"]);

// ==================== Multi-Tenant Tables ====================

// Enum for tenant type (package type)
export const tenantTypeEnum = pgEnum("tenant_type", ["single_store", "multi_store"]);

// Enum for tenant status
export const tenantStatusEnum = pgEnum("tenant_status", ["active", "suspended", "expired"]);

// Tenants table - Mỗi tenant = 1 gói phần mềm (1 khách hàng mua PosPip)
export const tenants = pgTable("tenants", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name").notNull(), // Tên doanh nghiệp
  type: tenantTypeEnum("type").notNull().default("single_store"), // Loại gói phần mềm
  status: tenantStatusEnum("status").notNull().default("active"), // Trạng thái gói
  maxStores: integer("max_stores").notNull().default(1), // Giới hạn số store (-1 = unlimited)
  maxUsers: integer("max_users").notNull().default(5), // Giới hạn số user
  expiresAt: timestamp("expires_at"), // Ngày hết hạn gói (nếu có)
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Stores table - Chi nhánh của từng tenant
export const stores = pgTable("stores", {
  id: text("id").primaryKey(), // Format: STORE-xxx
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  name: varchar("name").notNull(), // Tên chi nhánh
  address: text("address"), // Địa chỉ
  phone: varchar("phone"), // Số điện thoại
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(1), // Trạng thái hoạt động
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Tenant settings table - Cài đặt riêng cho từng tenant (branding, etc.)
export const tenantSettings = pgTable("tenant_settings", {
  tenantId: uuid("tenant_id")
    .primaryKey()
    .references(() => tenants.id, { onDelete: "cascade" }),
  logoUrl: varchar("logo_url"), // URL logo riêng của tenant
  primaryColor: varchar("primary_color"), // Màu chủ đạo
  currency: varchar("currency").notNull().default("VND"), // Đơn vị tiền tệ
  dateFormat: varchar("date_format").notNull().default("DD/MM/YYYY"), // Định dạng ngày
});

// ==================== Users Table (Updated) ====================

// Users table
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  username: varchar("username").notNull().unique(),
  email: varchar("email").notNull(),
  name: varchar("name").notNull(),
  passwordHash: varchar("password_hash"),
  role: userRoleEnum("role").notNull().default("StaffPip"),
  memberCode: varchar("member_code").unique(),
  expiresAt: timestamp("expires_at"),
  permissions: jsonb("permissions").$type<string[]>(),
  // Multi-tenant fields
  tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "cascade" }), // null for SuperAdmin
  storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }), // Default store for single-store
  assignedStores: jsonb("assigned_stores").$type<string[]>(), // Array of store IDs for multi-store staff
  isSuperAdmin: integer("is_super_admin", { mode: "boolean" }).notNull().default(0), // Super Admin flag
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// User counter table - for sequential member codes (Pip001, Pip002...)
export const userCounter = pgTable("user_counter", {
  id: integer("id").primaryKey().default(1),
  counter: integer("counter").notNull().default(0),
});

// Products table
export const products = pgTable("products", {
  id: text("id").primaryKey(),  // Changed from uuid to text to match database (product IDs are like PROD-xxx)
  sku: text("sku").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  unit: text("unit").notNull(),
  costPrice: integer("cost_price").notNull(),
  sellPrice: integer("sell_price").notNull(),
  barcode: text("barcode"),
  stockWarning: integer("stock_warning").notNull().default(10),
  currentStock: integer("current_stock").notNull().default(0),
  status: productStatusEnum("status").notNull().default("active"),
  expiryDate: timestamp("expiry_date"),  // Hạn sử dụng sản phẩm (nullable)
  expiryWarning: integer("expiry_warning"),  // Số ngày cảnh báo trước khi hết hạn (nullable)
  supplier: text("supplier"),  // Nhà cung cấp (nullable)
  lotNumber: text("lot_number"),  // Số lô hàng (nullable)
  imageUrl: text("image_url"),  // URL hình ảnh sản phẩm (nullable)
  // Multi-tenant fields
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }), // null = shared across all stores
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ==================== Product Lots Table ====================
// Product lots - quản lý lô hàng cho từng sản phẩm
// Một sản phẩm có thể có nhiều lô với hạn sử dụng khác nhau
export const productLots = pgTable("product_lots", {
  id: text("id").primaryKey(),
  productId: text("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  lotNumber: text("lot_number").notNull(),  // Số lô hàng
  expiryDate: timestamp("expiry_date"),  // Hạn sử dụng của lô
  quantity: integer("quantity").notNull().default(0),  // Số lượng trong lô
  costPrice: integer("cost_price").notNull(),  // Giá vốn (có thể khác theo lô)
  supplier: text("supplier"),  // Nhà cung cấp (có thể khác theo lô)
  receivedDate: timestamp("received_date").notNull().defaultNow(),  // Ngày nhận hàng
  notes: text("notes"),  // Ghi chú
  // Multi-tenant fields
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Inventory movements table
export const inventoryMovements = pgTable("inventory_movements", {
  id: text("id").primaryKey(),  // Changed from uuid to text to match product ID format
  productId: text("product_id")  // Changed from uuid to text to match products.id
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  lotId: text("lot_id").references(() => productLots.id, { onDelete: "set null" }),  // Track which lot
  type: movementTypeEnum("type").notNull(),
  quantity: integer("quantity").notNull(),
  notes: text("notes").default(""),
  // Multi-tenant fields
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
});

// Enum for order source
export const orderSourceEnum = pgEnum("order_source", ["POS", "Shopee", "Website", "Other"]);

// Orders table
export const orders = pgTable("orders", {
  id: text("id").primaryKey(),
  customerId: integer("customer_id").references(() => customers.id, { onDelete: "set null" }),
  customerName: text("customer_name"),
  paymentMethod: paymentMethodEnum("payment_method").notNull(),
  subtotal: integer("subtotal").notNull(),
  tax: integer("tax").notNull(),
  discount: integer("discount").notNull().default(0),
  total: integer("total").notNull(),
  paidAmount: integer("paid_amount").notNull().default(0),
  status: orderStatusEnum("status").notNull().default("completed"),
  source: orderSourceEnum("source").notNull().default("POS"),
  createdById: text("created_by_id"),  // Changed from uuid to text to support string user IDs like 'admin-001'
  createdByName: varchar("created_by_name"),
  // Multi-tenant fields
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Order items table (line items in each order)
export const orderItems = pgTable("order_items", {
  id: text("id").primaryKey(),  // Changed from uuid to text to match database
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  productId: text("product_id")  // Changed from uuid to text to match database
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  lotId: text("lot_id").references(() => productLots.id, { onDelete: "set null" }),  // Track which lot was sold
  lotNumber: text("lot_number"),  // Snapshot of lot number for historical records
  lotExpiryDate: timestamp("lot_expiry_date"),  // Snapshot of expiry date for historical records
  productName: text("product_name").notNull(),
  quantity: integer("quantity").notNull(),
  price: integer("price").notNull(),
  originalPrice: integer("original_price"),  // Original unit price before discount
  subtotal: integer("subtotal").notNull(),
  unit: text("unit").notNull(),
  productSku: text("product_sku"),
});

// Order counter table - single row to track sequential order IDs
export const orderCounter = pgTable("order_counter", {
  id: integer("id").primaryKey().default(1),
  counter: integer("counter").notNull().default(0),
});

// Session table for express-session + connect-pg-simple
export const sessions = pgTable("session", {
  sid: text("sid").primaryKey(),
  sess: jsonb("sess").notNull(),
  expire: timestamp("expire").notNull(),
});

// Activity logs table - for tracking user actions
export const activityLogs = pgTable("activity_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),  // Changed from uuid to text to match users.id type
  username: varchar("username").notNull(),
  action: activityActionEnum("action").notNull(),
  entityType: varchar("entity_type").notNull().default("product"),
  entityId: text("entity_id"),  // Changed from uuid to text to support any entity ID type
  entityName: text("entity_name"),
  details: jsonb("details").default({}),
  ipAddress: varchar("ip_address"),
  // Multi-tenant field
  tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
  storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ==================== Multi-Tenant Relations ====================

export const tenantsRelations = relations(tenants, ({ many, one }) => ({
  users: many(users),
  stores: many(stores),
  settings: one(tenantSettings),
  products: many(products),
  customers: many(customers),
  orders: many(orders),
}));

export const storesRelations = relations(stores, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [stores.tenantId],
    references: [tenants.id],
  }),
}));

export const tenantSettingsRelations = relations(tenantSettings, ({ one }) => ({
  tenant: one(tenants, {
    fields: [tenantSettings.tenantId],
    references: [tenants.id],
  }),
}));

// ==================== Existing Relations ====================

// Define relations
export const productsRelations = relations(products, ({ many }) => ({
  inventoryMovements: many(inventoryMovements),
  orderItems: many(orderItems),
  lots: many(productLots),
}));

export const productLotsRelations = relations(productLots, ({ one }) => ({
  product: one(products, {
    fields: [productLots.productId],
    references: [products.id],
  }),
}));

export const inventoryMovementsRelations = relations(inventoryMovements, ({ one }) => ({
  product: one(products, {
    fields: [inventoryMovements.productId],
    references: [products.id],
  }),
  lot: one(productLots, {
    fields: [inventoryMovements.lotId],
    references: [productLots.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  items: many(orderItems),
  customer: one(customers, {
    fields: [orders.customerId],
    references: [customers.id],
  }),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  product: one(products, {
    fields: [orderItems.productId],
    references: [products.id],
  }),
  lot: one(productLots, {
    fields: [orderItems.lotId],
    references: [productLots.id],
  }),
}));

// Enum for stock check status
export const stockCheckStatusEnum = pgEnum("stock_check_status", ["draft", "completed"]);

// Stock checks table - phiếu kiểm hàng
export const stockChecks = pgTable("stock_checks", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  status: stockCheckStatusEnum("status").notNull().default("draft"),
  notes: text("notes"),
  createdById: text("created_by_id"),
  createdByName: varchar("created_by_name"),
  // Multi-tenant fields
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
});

// Stock check items table - chi tiết phiếu kiểm hàng
export const stockCheckItems = pgTable("stock_check_items", {
  id: text("id").primaryKey(),
  stockCheckId: text("stock_check_id")
    .notNull()
    .references(() => stockChecks.id, { onDelete: "cascade" }),
  productId: text("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  sku: text("sku").notNull(),
  productName: text("product_name").notNull(),
  expectedQuantity: integer("expected_quantity").notNull(), // Số lượng tồn
  actualQuantity: integer("actual_quantity").notNull().default(0), // Tồn thực tế
});

// Stock check counter table
export const stockCheckCounter = pgTable("stock_check_counter", {
  id: integer("id").primaryKey().default(1),
  counter: integer("counter").notNull().default(0),
});

// Stock checks relations
export const stockChecksRelations = relations(stockChecks, ({ many }) => ({
  items: many(stockCheckItems),
}));

export const stockCheckItemsRelations = relations(stockCheckItems, ({ one }) => ({
  stockCheck: one(stockChecks, {
    fields: [stockCheckItems.stockCheckId],
    references: [stockChecks.id],
  }),
  product: one(products, {
    fields: [stockCheckItems.productId],
    references: [products.id],
  }),
}));

// Customers table
export const customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  phone: text("phone").unique(),
  totalDebt: integer("total_debt").notNull().default(0),
  totalPaid: integer("total_paid").notNull().default(0),
  // Multi-tenant fields
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }), // null = shared across all stores
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const customersRelations = relations(customers, ({ many }) => ({
  orders: many(orders),
  debtPayments: many(debtPayments),
}));

// Debt payments table - Lịch sử trả nợ của khách hàng
export const debtPayments = pgTable("debt_payments", {
  id: text("id").primaryKey(),
  customerId: integer("customer_id")
    .notNull()
    .references(() => customers.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(),
  note: text("note"),
  createdById: text("created_by_id"),
  createdByName: varchar("created_by_name"),
  // Multi-tenant fields
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const debtPaymentsRelations = relations(debtPayments, ({ one }) => ({
  customer: one(customers, {
    fields: [debtPayments.customerId],
    references: [customers.id],
  }),
}));

// ==================== Import Receipt Tables ====================

// Enum for import receipt status
export const importReceiptStatusEnum = pgEnum("import_receipt_status", ["draft", "confirmed", "cancelled"]);

// Import receipts table - phiếu nhập hàng
export const importReceipts = pgTable("import_receipts", {
  id: text("id").primaryKey(),
  supplier: text("supplier"),  // Nhà cung cấp (optional)
  status: importReceiptStatusEnum("status").notNull().default("draft"),
  receiptDate: timestamp("receipt_date").notNull().defaultNow(),  // Ngày nhập hàng
  notes: text("notes"),
  createdById: text("created_by_id"),
  createdByName: varchar("created_by_name"),
  // Multi-tenant fields
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  confirmedAt: timestamp("confirmed_at"),
  totalCost: integer("total_cost").notNull().default(0),  // Tổng giá vốn
});

// Import receipt items table - chi tiết phiếu nhập hàng
export const importReceiptItems = pgTable("import_receipt_items", {
  id: text("id").primaryKey(),
  receiptId: text("receipt_id")
    .notNull()
    .references(() => importReceipts.id, { onDelete: "cascade" }),

  // For existing products
  productId: text("product_id").references(() => products.id, { onDelete: "restrict" }),

  // For new products (store full details)
  productData: jsonb("product_data").$type<{
    sku: string;
    name: string;
    category: string;
    unit: string;
    costPrice: number;
    sellPrice: number;
    barcode?: string;
    stockWarning?: number;
    status?: string;
    expiryDate?: string;
    expiryWarning?: number;
    supplier?: string;
    imageUrl?: string;
  }>(),

  quantity: integer("quantity").notNull(),  // Số lượng nhập
  costPrice: integer("cost_price").notNull(),  // Giá vốn
  lotNumber: text("lot_number"),  // Số lô
  expiryDate: timestamp("expiry_date"),  // Hạn sử dụng
  subtotal: integer("subtotal").notNull(),  // quantity * costPrice
  isNewProduct: integer("is_new_product", { mode: "boolean" }).notNull().default(0),
});

// Import receipt counter table
export const importReceiptCounter = pgTable("import_receipt_counter", {
  id: integer("id").primaryKey().default(1),
  counter: integer("counter").notNull().default(0),
});

// Import receipts relations
export const importReceiptsRelations = relations(importReceipts, ({ many }) => ({
  items: many(importReceiptItems),
}));

export const importReceiptItemsRelations = relations(importReceiptItems, ({ one }) => ({
  receipt: one(importReceipts, {
    fields: [importReceiptItems.receiptId],
    references: [importReceipts.id],
  }),
  product: one(products, {
    fields: [importReceiptItems.productId],
    references: [products.id],
  }),
}));

// ==================== Product Scoring System Tables ====================

// Enum for product score classification
// green: 8.0-10.0 (Best Seller), yellow: 6.0-7.9 (Potential), red: 4.0-5.9 (Problem), black: < 4.0 (Dead)
export const productScoreClassificationEnum = pgEnum("product_score_classification", [
  "green",
  "yellow",
  "red",
  "black",
]);

// Product scores - stores current score for each product
export const productScores = pgTable("product_scores", {
  id: text("id").primaryKey(),
  productId: text("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),

  // Final score (0-100, stored as integer for precision, divide by 10 for display 0-10)
  totalScore: integer("total_score").notNull(),

  // Classification based on score range
  classification: productScoreClassificationEnum("classification").notNull(),

  // Individual criteria scores (0-100, stored as integer)
  stockStatusScore: integer("stock_status_score").notNull(),      // 20% weight
  turnoverScore: integer("turnover_score").notNull(),             // 20% weight
  repurchaseRateScore: integer("repurchase_rate_score").notNull(), // 15% weight
  expiryWarningScore: integer("expiry_warning_score").notNull(),   // 15% weight
  profitMarginScore: integer("profit_margin_score").notNull(),     // 15% weight
  priceStabilityScore: integer("price_stability_score").notNull(), // 10% weight
  marketTrendScore: integer("market_trend_score").notNull(),       // 5% weight

  // Raw values for debugging/reporting (stored scaled by 100 for decimals)
  stockStatusRaw: integer("stock_status_raw"),         // current_stock / stock_warning ratio
  turnoverRaw: integer("turnover_raw"),                // 3-month sales / avg stock
  repurchaseRateRaw: integer("repurchase_rate_raw"),   // repeat customers / total customers
  expiryWarningRaw: integer("expiry_warning_raw"),     // days until expiry
  profitMarginRaw: integer("profit_margin_raw"),       // margin percentage (x100)
  priceStabilityRaw: integer("price_stability_raw"),   // 0-100 stability score (x100)
  marketTrendRaw: integer("market_trend_raw"),         // percent change (x100)

  // Recommendation based on score + conditions
  recommendation: text("recommendation"),               // e.g., "maintain_price", "clearance", "discontinue"
  recommendationReason: text("recommendation_reason"),  // Human-readable explanation

  // Multi-tenant fields
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  storeId: text("store_id").references(() => stores.id, { onDelete: "cascade" }), // null = aggregate score for all stores
  isAggregate: boolean("is_aggregate").notNull().default(false), // true = aggregate score across all stores

  // Metadata
  calculatedAt: timestamp("calculated_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Product score history - tracks score changes over time for analytics
export const productScoreHistory = pgTable("product_score_history", {
  id: text("id").primaryKey(),
  productId: text("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),

  totalScore: integer("total_score").notNull(),
  classification: productScoreClassificationEnum("classification").notNull(),
  recommendation: text("recommendation"),

  // Multi-tenant field
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),

  recordedAt: timestamp("recorded_at").notNull().defaultNow(),
});

// Score calculation counter - tracks job runs
export const productScoreCounter = pgTable("product_score_counter", {
  id: integer("id").primaryKey().default(1),
  counter: integer("counter").notNull().default(0),
  lastCalculatedAt: timestamp("last_calculated_at"),
});

// Product scores relations
export const productScoresRelations = relations(productScores, ({ one }) => ({
  product: one(products, {
    fields: [productScores.productId],
    references: [products.id],
  }),
}));

export const productScoreHistoryRelations = relations(productScoreHistory, ({ one }) => ({
  product: one(products, {
    fields: [productScoreHistory.productId],
    references: [products.id],
  }),
}));

// ==================== Strategy & Campaign Tables ====================

// Enum for campaign type
export const campaignTypeEnum = pgEnum("campaign_type", [
  "black_friday",
  "tet",
  "summer_sale",
  "back_to_school",
  "mid_year_sale",
  "year_end_sale",
  "flash_sale",
  "custom",
  "daily_ops",
]);

// Enum for campaign status
export const campaignStatusEnum = pgEnum("campaign_status", [
  "planning",
  "active",
  "paused",
  "completed",
  "cancelled",
]);

// Enum for target status (Green/Yellow/Red based on variance)
export const targetStatusEnum = pgEnum("target_status", [
  "green",
  "yellow",
  "red",
  "not_started",
]);

// Enum for campaign scope (multi-store support)
export const campaignScopeEnum = pgEnum("campaign_scope", [
  "all_stores",
  "specific_store",
  "selected_stores",
]);

// Enum for action type
export const actionTypeEnum = pgEnum("action_type", [
  "inventory",
  "pricing",
  "marketing",
  "promotion",
  "strategic",
]);

// Enum for action priority
export const actionPriorityEnum = pgEnum("action_priority", [
  "urgent",
  "high",
  "medium",
  "low",
]);

// Enum for action status
export const actionStatusEnum = pgEnum("action_status", [
  "pending",
  "in_progress",
  "completed",
  "dismissed",
]);

// Enum for action outcome (for learning)
export const actionOutcomeEnum = pgEnum("action_outcome", [
  "success",
  "partial",
  "failure",
  "unknown",
]);

// Enum for notification type
export const notificationTypeEnum = pgEnum("notification_type", [
  "campaign_milestone", // Đạt 50%, 80%, 100% target
  "action_urgent", // Action priority = urgent
  "campaign_ending", // Chiến dịch sắp kết thúc (3 ngày)
  "budget_warning", // Vượt 80% ngân sách
  "stock_alert", // Sản phẩm sắp hết hàng
  "expiry_alert", // Sản phẩm sắp hết hạn
  "daily_summary", // Tóm tắt hoạt động hàng ngày
]);

// Campaigns table - stores campaign/project information
export const campaigns = pgTable("campaigns", {
  id: text("id").primaryKey(),
  name: varchar("name").notNull(),
  description: text("description"),
  type: campaignTypeEnum("type").notNull().default("custom"),
  status: campaignStatusEnum("status").notNull().default("planning"),

  // Target goals
  targetRevenue: integer("target_revenue"), // in VND (stored as integer, divide by 1000 for display)
  targetOrders: integer("target_orders"),
  targetConversionRate: integer("target_conversion_rate"), // stored as integer (e.g., 40 = 4.0%)

  // Dates
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),

  // Leading indicators targets
  leadingIndicators: jsonb("leading_indicators").$type<{
    adSpend?: number;
    impressions?: number;
    emailSends?: number;
    socialPosts?: number;
  }>(),

  // Metadata
  createdById: text("created_by_id"),
  createdByName: varchar("created_by_name"),
  // Multi-tenant fields
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }), // null = all stores
  scope: campaignScopeEnum("scope").notNull().default("all_stores"), // Campaign scope for multi-store
  selectedStoreIds: jsonb("selected_store_ids").$type<string[]>(), // For selected_stores scope
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),

  // Results (actual performance)
  actualRevenue: integer("actual_revenue").default(0),
  actualOrders: integer("actual_orders").default(0),
  actualConversionRate: integer("actual_conversion_rate").default(0),

  // Performance summary
  notes: text("notes"),
});

// Campaign targets - daily breakdown for multi-day campaigns
export const campaignTargets = pgTable("campaign_targets", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),

  targetDate: timestamp("target_date").notNull(),

  // Daily targets
  targetRevenue: integer("target_revenue"),
  targetOrders: integer("target_orders"),

  // Actual performance
  actualRevenue: integer("actual_revenue").default(0),
  actualOrders: integer("actual_orders").default(0),

  // Status based on variance (Green/Yellow/Red)
  status: targetStatusEnum("status").notNull().default("not_started"),

  // Check-in times (Morning/Midday/Evening)
  checkInTimes: jsonb("check_in_times").$type<{
    morning?: string;
    midday?: string;
    evening?: string;
  }>(),

  // Notes and adjustments made during the day
  notes: text("notes"),
  actionsTaken: jsonb("actions_taken").$type<string[]>(), // List of action IDs taken

  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Action recommendations - generated by action engine
export const actionRecommendations = pgTable("action_recommendations", {
  id: text("id").primaryKey(),

  // Optional: link to a specific campaign
  campaignId: text("campaign_id").references(() => campaigns.id, { onDelete: "cascade" }),

  // Optional: link to a specific product
  productId: text("product_id").references(() => products.id, { onDelete: "cascade" }),

  // Action details
  type: actionTypeEnum("type").notNull(),
  priority: actionPriorityEnum("priority").notNull(),
  status: actionStatusEnum("status").notNull().default("pending"),

  title: varchar("title").notNull(),
  description: text("description"),
  suggestion: text("suggestion"), // Specific action to take

  // Expected impact
  expectedImpact: text("expected_impact"),
  effortEstimate: varchar("effort_estimate"), // e.g., "5 min", "15 min", "1 hour"

  // Context for why this action is recommended
  contextData: jsonb("context_data").$type<{
    score?: number;
    stockLevel?: number;
    daysToExpiry?: number;
    currentRevenue?: number;
    targetRevenue?: number;
    variance?: number;
  }>(),

  // Multi-store context (for multi-tenant scenarios)
  storeContext: jsonb("store_context").$type<{
    storeId?: string;
    storeName?: string;
    storeMetrics?: {
      todayRevenue?: number;
      todayOrders?: number;
      lowStockCount?: number;
      expiringSoonCount?: number;
    };
  }>(),

  // Assignment and completion
  assignedTo: text("assigned_to"), // user ID
  completedAt: timestamp("completed_at"),

  // Learning/feedback
  effectivenessScore: integer("effectiveness_score"), // 0-100
  userFeedback: text("user_feedback"), // "Helpful", "Not helpful", etc.

  // Multi-tenant field
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }),

  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  expiresAt: timestamp("expires_at"), // Actions can expire (e.g., after campaign ends)
});

// Strategy history - learn from past actions
export const strategyHistory = pgTable("strategy_history", {
  id: text("id").primaryKey(),

  campaignId: text("campaign_id").references(() => campaigns.id, { onDelete: "set null" }),

  actionTaken: varchar("action_taken").notNull(), // What was done
  actionType: actionTypeEnum("action_type").notNull(),

  // Context before action
  contextBefore: jsonb("context_before").$type<{
    revenue?: number;
    orders?: number;
    conversionRate?: number;
    stockLevel?: number;
    score?: number;
  }>(),

  // Outcome after action
  outcome: actionOutcomeEnum("outcome").notNull().default("unknown"),

  contextAfter: jsonb("context_after").$type<{
    revenue?: number;
    orders?: number;
    conversionRate?: number;
    stockLevel?: number;
    score?: number;
  }>(),

  // Learning
  effectivenessScore: integer("effectiveness_score"), // 0-100
  lessonsLearned: text("lessons_learned"),

  // Multi-tenant fields
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  storeId: text("store_id").references(() => stores.id, { onDelete: "set null" }), // For store-specific tracking

  // Timing
  actionTimestamp: timestamp("action_timestamp").notNull().defaultNow(),
  resultTimestamp: timestamp("result_timestamp"), // When outcome was measured
});

// Campaign counter - for sequential campaign IDs
export const campaignCounter = pgTable("campaign_counter", {
  id: integer("id").primaryKey().default(1),
  counter: integer("counter").notNull().default(0),
});

// Action counter - for sequential action IDs
export const actionCounter = pgTable("action_counter", {
  id: integer("id").primaryKey().default(1),
  counter: integer("counter").notNull().default(0),
});

// Notifications table - Thông báo cho users
export const notifications = pgTable("notifications", {
  id: text("id").primaryKey(),
  userId: text("user_id"), // null = broadcast to all tenant users
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  type: notificationTypeEnum("type").notNull(),
  title: varchar("title").notNull(),
  message: text("message").notNull(),
  link: text("link"), // Deep link: "/campaigns/xxx", "/daily-operations", etc.
  metadata: jsonb("metadata").$type<any>(), // Additional data
  read: integer("read", { mode: "boolean" }).notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Notification counter - for sequential notification IDs
export const notificationCounter = pgTable("notification_counter", {
  id: integer("id").primaryKey().default(1),
  counter: integer("counter").notNull().default(0),
});

// Campaign relations
export const campaignsRelations = relations(campaigns, ({ many }) => ({
  targets: many(campaignTargets),
  actions: many(actionRecommendations),
  history: many(strategyHistory),
}));

export const campaignTargetsRelations = relations(campaignTargets, ({ one }) => ({
  campaign: one(campaigns, {
    fields: [campaignTargets.campaignId],
    references: [campaigns.id],
  }),
}));

export const actionRecommendationsRelations = relations(actionRecommendations, ({ one }) => ({
  campaign: one(campaigns, {
    fields: [actionRecommendations.campaignId],
    references: [campaigns.id],
  }),
  product: one(products, {
    fields: [actionRecommendations.productId],
    references: [products.id],
  }),
}));

export const strategyHistoryRelations = relations(strategyHistory, ({ one }) => ({
  campaign: one(campaigns, {
    fields: [strategyHistory.campaignId],
    references: [campaigns.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  tenant: one(tenants, {
    fields: [notifications.tenantId],
    references: [tenants.id],
  }),
}));