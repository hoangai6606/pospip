import { z } from "zod";
import { pgTable, text, integer, numeric, varchar, timestamp, json, serial, boolean } from "drizzle-orm/pg-core";

// Drizzle Tables
export const users = pgTable("users", {
  id: varchar("id").primaryKey(),
  username: varchar("username").notNull().unique(),
  email: varchar("email").notNull(),
  name: varchar("name").notNull(),
  passwordHash: varchar("password_hash"),
  role: varchar("role").notNull().default("MemberPip"),
  memberCode: varchar("member_code").unique(),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const sessions = pgTable("sessions", {
  sid: varchar("sid").primaryKey(),
  sessJson: json("sess_json").notNull(),
  expire: timestamp("expire").notNull(),
});

export const orderItems = pgTable("order_items", {
  id: varchar("id").primaryKey(),
  orderId: varchar("order_id").notNull(),
  productId: varchar("product_id").notNull(),
  productName: varchar("product_name").notNull(),
  quantity: integer("quantity").notNull(),
  price: integer("price").notNull(),
  subtotal: integer("subtotal").notNull(),
  unit: varchar("unit").notNull(),
  productSku: varchar("product_sku"),
});

export const products = pgTable("products", {
  id: varchar("id").primaryKey(),
  sku: varchar("sku").notNull(),
  name: varchar("name").notNull(),
  category: varchar("category").notNull(),
  unit: varchar("unit").notNull(),
  costPrice: integer("cost_price").notNull(),
  sellPrice: integer("sell_price").notNull(),
  barcode: varchar("barcode"),
  stockWarning: integer("stock_warning").notNull(),
  currentStock: integer("current_stock").notNull(),
  status: varchar("status").notNull().default("active"),
  expiryDate: timestamp("expiry_date"),  // Hạn sử dụng
  expiryWarning: integer("expiry_warning"),  // Số ngày cảnh báo trước hạn
  supplier: varchar("supplier"),  // Nhà cung cấp
  lotNumber: varchar("lot_number"),  // Số lô hàng
  imageUrl: varchar("image_url"),  // URL hình ảnh sản phẩm
  createdAt: timestamp("created_at").defaultNow(),
});

export const orders = pgTable("orders", {
  id: varchar("id").primaryKey(),
  customerName: varchar("customer_name"),
  paymentMethod: varchar("payment_method").notNull(),
  subtotal: integer("subtotal").notNull(),
  tax: integer("tax").notNull(),
  total: integer("total").notNull(),
  status: varchar("status").notNull().default("pending"),
  source: varchar("source").notNull().default("POS"),
  createdById: varchar("created_by_id"),
  createdByName: varchar("created_by_name"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const inventoryMovements = pgTable("inventory_movements", {
  id: varchar("id").primaryKey(),
  productId: varchar("product_id").notNull(),
  type: varchar("type").notNull(),
  quantity: integer("quantity").notNull(),
  notes: text("notes"),
  timestamp: timestamp("timestamp").defaultNow(),
});

// Zod Schemas
export const productSchema = z.object({
  id: z.string(),
  sku: z.string(),
  name: z.string(),
  category: z.string(),
  unit: z.string(),
  costPrice: z.number(),
  sellPrice: z.number(),
  barcode: z.string().optional(),
  stockWarning: z.number(),
  currentStock: z.number(),
  status: z.enum(["active", "inactive"]),
  expiryDate: z.date().nullable().optional(),
  expiryWarning: z.number().nullable().optional(),
  supplier: z.string().nullable().optional(),
  lotNumber: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  createdAt: z.date().optional(),
});

export type Product = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;

export const inventoryMovementSchema = z.object({
  id: z.string(),
  productId: z.string(),
  type: z.enum(["IN", "OUT", "ADJUST"]),
  quantity: z.number(),
  notes: z.string(),
  timestamp: z.date(),
});

export type InventoryMovement = typeof inventoryMovements.$inferSelect;
export type InsertInventoryMovement = typeof inventoryMovements.$inferInsert;

// ==================== Product Lot Schema ====================

export const productLotSchema = z.object({
  id: z.string(),
  productId: z.string(),
  lotNumber: z.string(),
  expiryDate: z.date().nullable(),
  quantity: z.number(),
  costPrice: z.number(),
  supplier: z.string().nullable(),
  receivedDate: z.date(),
  notes: z.string().nullable(),
  createdAt: z.date(),
});

export type ProductLot = z.infer<typeof productLotSchema>;

// Product with lots (for API responses)
export const productWithLotsSchema = productSchema.extend({
  lots: z.array(productLotSchema).optional(),
  totalStock: z.number().optional(),
});

export type ProductWithLots = z.infer<typeof productWithLotsSchema>;

export const orderSchema = z.object({
  id: z.string(),
  customerName: z.string().optional(),
  items: z.array(
    z.object({
      productId: z.string(),
      productName: z.string(),
      productSku: z.string().optional(),
      lotId: z.string().optional(),
      lotNumber: z.string().optional(),
      lotExpiryDate: z.date().optional(),
      quantity: z.number(),
      price: z.number(),
      originalPrice: z.number().optional(),
      subtotal: z.number(),
      unit: z.string(),
    })
  ).optional(),
  subtotal: z.number(),
  tax: z.number(),
  total: z.number(),
  paymentMethod: z.enum(["cash", "card", "transfer", "debt", "cod"]),
  paidAmount: z.number().default(0),
  status: z.enum(["pending", "completed", "cancelled"]),
  source: z.enum(["POS", "Shopee", "Website", "Other"]).default("POS"),
  createdById: z.string().optional(),
  createdByName: z.string().optional(),
  createdAt: z.date(),
});

export type Order = typeof orders.$inferSelect;
export type InsertOrder = typeof orders.$inferInsert;

export const userSchema = z.object({
  id: z.string(),
  username: z.string(),
  email: z.string(),
  name: z.string(),
  passwordHash: z.string().optional(),
  role: z.enum(["AdminPip", "StaffPip", "StaffPipCustom"]),
  memberCode: z.string().optional(),
  expiresAt: z.date().nullable().optional(),
  permissions: z.array(z.string()).optional(),
  createdAt: z.date().optional(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const createUserSchema = z.object({
  username: z.string().min(3, "Username must be at least 3 characters"),
  email: z.string().email("Invalid email"),
  name: z.string().min(2, "Name must be at least 2 characters"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["AdminPip", "StaffPip", "StaffPipCustom"]).default("StaffPip"),
  expiresAt: z.string().nullable().optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

// Bulk Order Import Schema
export const bulkOrderItemSchema = z.object({
  orderId: z.string().optional(), // Mã đơn từ Excel (để nhóm nhiều dòng thành 1 đơn)
  sku: z.string().min(1, "SKU không được để trống"),
  quantity: z.number().positive("Số lượng phải lớn hơn 0"),
  price: z.number().positive("Đơn giá phải lớn hơn 0"),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  paymentMethod: z.enum(["cash", "card", "transfer", "debt", "cod"]).optional(),
  notes: z.string().optional(),
  // New fields for bulk import
  orderDate: z.string().optional(), // Ngày đặt hàng (dd/mm/yyyy hoặc yyyy-mm-dd)
  source: z.enum(["POS", "Shopee", "Website", "Other"]).optional(), // Kênh bán hàng
  paidAmount: z.number().optional(), // Số tiền đã thanh toán (cho đơn công nợ)
});

export type BulkOrderItem = z.infer<typeof bulkOrderItemSchema>;

export const bulkOrderImportSchema = z.object({
  items: z.array(bulkOrderItemSchema).min(1, "Phải có ít nhất 1 sản phẩm"),
});

export type BulkOrderImport = z.infer<typeof bulkOrderImportSchema>;

// Bulk Order Result
export const bulkOrderResultSchema = z.object({
  success: z.boolean(),
  importedCount: z.number(),
  failedCount: z.number(),
  errors: z.array(z.object({
    row: z.number(),
    message: z.string(),
    sku: z.string().optional(),
  })),
  importedOrders: z.array(z.object({
    orderId: z.string(),
    externalOrderId: z.string().optional(), // Mã đơn từ Excel
    itemCount: z.number(),
    total: z.number(),
  })),
});

export type BulkOrderResult = z.infer<typeof bulkOrderResultSchema>;

// Customer Schema
export const customerSchema = z.object({
  id: z.number(),
  name: z.string(),
  phone: z.string().nullable().optional(),
  totalDebt: z.number().default(0),
  totalPaid: z.number().default(0),
  updatedAt: z.date().optional(),
  createdAt: z.date().optional(),
});

export type Customer = z.infer<typeof customerSchema>;

export const createCustomerSchema = z.object({
  name: z.string().min(1, "Tên không được để trống"),
  phone: z.string().optional(),
});

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;

// Debt Payment Schema
export const debtPaymentSchema = z.object({
  id: z.string(),
  customerId: z.number(),
  amount: z.number(),
  note: z.string().nullable().optional(),
  createdById: z.string().nullable().optional(),
  createdByName: z.string().nullable().optional(),
  createdAt: z.date(),
});

export type DebtPayment = z.infer<typeof debtPaymentSchema>;

export const createDebtPaymentSchema = z.object({
  amount: z.number().positive("Số tiền phải lớn hơn 0"),
  note: z.string().optional(),
});

export type CreateDebtPaymentInput = z.infer<typeof createDebtPaymentSchema>;

// ==================== Import Receipt Schemas ====================

export const importReceiptSchema = z.object({
  id: z.string(),
  supplier: z.string().nullable().optional(),
  status: z.enum(["draft", "confirmed", "cancelled"]),
  receiptDate: z.date(),
  notes: z.string().nullable().optional(),
  createdById: z.string().nullable().optional(),
  createdByName: z.string().nullable().optional(),
  createdAt: z.date(),
  confirmedAt: z.date().nullable().optional(),
  totalCost: z.number(),
});

export type ImportReceipt = z.infer<typeof importReceiptSchema>;

export const importReceiptItemSchema = z.object({
  id: z.string(),
  receiptId: z.string(),
  productId: z.string().nullable().optional(),
  productData: z.object({
    sku: z.string(),
    name: z.string(),
    category: z.string(),
    unit: z.string(),
    costPrice: z.number(),
    sellPrice: z.number(),
    barcode: z.string().optional(),
    stockWarning: z.number().optional(),
    status: z.string().optional(),
    expiryDate: z.string().optional(),
    expiryWarning: z.number().optional(),
    supplier: z.string().optional(),
    imageUrl: z.string().optional(),
  }).nullable().optional(),
  quantity: z.number(),
  costPrice: z.number(),
  lotNumber: z.string().nullable().optional(),
  expiryDate: z.date().nullable().optional(),
  subtotal: z.number(),
  isNewProduct: z.boolean(),
});

export type ImportReceiptItem = z.infer<typeof importReceiptItemSchema>;

export const createImportReceiptItemSchema = z.object({
  // For existing product
  sku: z.string().optional(),
  // For new product - full product data
  productData: z.object({
    sku: z.string().min(1, "SKU là bắt buộc"),
    name: z.string().min(1, "Tên sản phẩm là bắt buộc"),
    category: z.string().min(1, "Danh mục là bắt buộc"),
    unit: z.string().min(1, "Đơn vị là bắt buộc"),
    costPrice: z.number().positive("Giá vốn phải lớn hơn 0"),
    sellPrice: z.number().positive("Giá bán phải lớn hơn 0"),
    barcode: z.string().optional(),
    stockWarning: z.number().optional(),
    status: z.enum(["active", "inactive"]).optional(),
    expiryDate: z.string().optional(),
    expiryWarning: z.number().optional(),
    supplier: z.string().optional(),
    imageUrl: z.string().optional(),
  }).optional(),
  quantity: z.number().positive("Số lượng phải lớn hơn 0"),
  costPrice: z.number().positive("Giá vốn phải lớn hơn 0"),
  lotNumber: z.string().optional(),
  expiryDate: z.string().optional(),
});

export type CreateImportReceiptItemInput = z.infer<typeof createImportReceiptItemSchema>;

// Permissions for StaffPipCustom role
export const PERMISSIONS = [
  { category: "products", name: "Sản phẩm", items: [
    { code: "products.view", name: "Xem" },
    { code: "products.create", name: "Thêm mới" },
    { code: "products.edit", name: "Sửa" },
    { code: "products.delete", name: "Xóa" },
    { code: "products.import", name: "Import" },
    { code: "products.export", name: "Export" },
  ]},
  { category: "pos", name: "Bán hàng", items: [
    { code: "pos.access", name: "Truy cập POS" },
    { code: "pos.sell", name: "Tạo đơn hàng" },
    { code: "pos.edit_price", name: "Sửa giá" },
    { code: "pos.handle_debt", name: "Xử lý công nợ" },
  ]},
  { category: "orders", name: "Đơn hàng", items: [
    { code: "orders.view", name: "Xem" },
    { code: "orders.delete", name: "Xóa" },
    { code: "orders.return", name: "Trả hàng" },
    { code: "orders.settle_debt", name: "Thanh toán công nợ" },
    { code: "orders.import", name: "Import" },
  ]},
  { category: "inventory", name: "Kho hàng", items: [
    { code: "inventory.view", name: "Xem tồn kho" },
    { code: "inventory.in", name: "Nhập kho" },
    { code: "inventory.out", name: "Xuất kho" },
    { code: "inventory.adjust", name: "Điều chỉnh" },
  ]},
  { category: "stock_check", name: "Kiểm kê", items: [
    { code: "stock_check.view", name: "Xem phiếu" },
    { code: "stock_check.create", name: "Tạo phiếu" },
    { code: "stock_check.complete", name: "Hoàn thành" },
  ]},
  { category: "reports", name: "Báo cáo", items: [
    { code: "reports.sales", name: "Doanh thu" },
    { code: "reports.business", name: "Kinh doanh" },
    { code: "reports.daily", name: "Báo cáo ngày" },
    { code: "reports.activity", name: "Nhật ký hoạt động" },
    { code: "reports.export", name: "Export" },
  ]},
  { category: "customers", name: "Khách hàng", items: [
    { code: "customers.view", name: "Xem/Tìm kiếm" },
    { code: "customers.create", name: "Thêm mới" },
    { code: "customers.manage_debt", name: "Quản lý công nợ" },
  ]},
  { category: "accounts", name: "Tài khoản", items: [
    { code: "accounts.view", name: "Xem" },
    { code: "accounts.create", name: "Tạo mới" },
    { code: "accounts.edit", name: "Sửa" },
    { code: "accounts.delete", name: "Xóa" },
  ]},
];

export type Permission = typeof PERMISSIONS;

// ==================== Product Score Schemas ====================

// Product score classification enum
export const productScoreClassificationSchema = z.enum(["green", "yellow", "red", "black"]);

// Product score schema
export const productScoreSchema = z.object({
  id: z.string(),
  productId: z.string(),
  totalScore: z.number(), // 0-100 (divide by 10 for display 0-10)
  classification: productScoreClassificationSchema,
  stockStatusScore: z.number(), // 0-100
  turnoverScore: z.number(), // 0-100
  repurchaseRateScore: z.number(), // 0-100
  expiryWarningScore: z.number(), // 0-100
  profitMarginScore: z.number(), // 0-100
  priceStabilityScore: z.number(), // 0-100
  marketTrendScore: z.number(), // 0-100
  stockStatusRaw: z.number().nullable(), // raw ratio value
  turnoverRaw: z.number().nullable(), // raw turnover value
  repurchaseRateRaw: z.number().nullable(), // raw repurchase rate
  expiryWarningRaw: z.number().nullable(), // days until expiry
  profitMarginRaw: z.number().nullable(), // margin percentage
  priceStabilityRaw: z.number().nullable(), // 0-100
  marketTrendRaw: z.number().nullable(), // percent change
  recommendation: z.string().nullable(),
  recommendationReason: z.string().nullable(),
  calculatedAt: z.date(),
  updatedAt: z.date(),
});

export type ProductScore = z.infer<typeof productScoreSchema>;

// Product score history schema
export const productScoreHistorySchema = z.object({
  id: z.string(),
  productId: z.string(),
  totalScore: z.number(),
  classification: productScoreClassificationSchema,
  recommendation: z.string().nullable(),
  recordedAt: z.date(),
});

export type ProductScoreHistory = z.infer<typeof productScoreHistorySchema>;

// Product with score joined
export const productWithScoreSchema = productSchema.extend({
  score: productScoreSchema.nullable(),
});

export type ProductWithScore = z.infer<typeof productWithScoreSchema>;

// Product score statistics schema
export const productScoreStatsSchema = z.object({
  totalProducts: z.number(),
  byClassification: z.object({
    green: z.number(),
    yellow: z.number(),
    red: z.number(),
    black: z.number(),
  }),
  averageScore: z.number(),
  minScore: z.number(),
  maxScore: z.number(),
  byRecommendation: z.array(z.object({
    recommendation: z.string(),
    count: z.number(),
  })),
});

export type ProductScoreStats = z.infer<typeof productScoreStatsSchema>;

// Scoring configuration weights
export const SCORING_WEIGHTS = {
  STOCK_STATUS: 0.20,
  TURNOVER: 0.20,
  REPURCHASE_RATE: 0.15,
  EXPIRY_WARNING: 0.15,
  PROFIT_MARGIN: 0.15,
  PRICE_STABILITY: 0.10,
  MARKET_TREND: 0.05,
} as const;

// Scoring thresholds
export const SCORING_THRESHOLDS = {
  GREEN_MIN: 8.0,
  YELLOW_MIN: 6.0,
  RED_MIN: 4.0,
} as const;

// Recommendation labels (Vietnamese)
export const RECOMMENDATION_LABELS: Record<string, string> = {
  maintain_price: "Giữ nguyên giá",
  reorder: "Đặt hàng nhập lại",
  optimize: "Tích cực tiếp thị",
  light_promo: "Khuyến mại nhẹ",
  discount_promo: "Giảm giá mạnh",
  clearance: "Xả hàng gần hết hạn",
  urgent_clearance: "Xả kho khẩn cấp",
  discontinue: "Ngừng kinh doanh",
  review: "Xem xét lại",
};

// Classification labels (Vietnamese)
export const CLASSIFICATION_LABELS: Record<string, { label: string; color: string; icon: string }> = {
  green: { label: "Tuyển chọn", color: "green", icon: "CheckCircle2" },
  yellow: { label: "Tiềm năng", color: "yellow", icon: "Lightbulb" },
  red: { label: "Cần cảnh báo", color: "red", icon: "AlertTriangle" },
  black: { label: "Ngừng KD", color: "gray", icon: "XCircle" },
};

// ==================== Strategy & Campaign Schemas ====================

// Campaign type enum
export const campaignTypeEnum = z.enum([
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

// Campaign status enum
export const campaignStatusEnum = z.enum([
  "planning",
  "active",
  "paused",
  "completed",
  "cancelled",
]);

// Target status enum (Green/Yellow/Red based on variance)
export const targetStatusEnum = z.enum([
  "green",
  "yellow",
  "red",
  "not_started",
]);

// Action type enum
export const actionTypeEnum = z.enum([
  "inventory",
  "pricing",
  "marketing",
  "promotion",
  "strategic",
]);

// Action priority enum
export const actionPriorityEnum = z.enum([
  "urgent",
  "high",
  "medium",
  "low",
]);

// Action status enum
export const actionStatusEnum = z.enum([
  "pending",
  "in_progress",
  "completed",
  "dismissed",
]);

// Action outcome enum (for learning)
export const actionOutcomeEnum = z.enum([
  "success",
  "partial",
  "failure",
  "unknown",
]);

// Campaign schema
export const campaignSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable().optional(),
  type: campaignTypeEnum,
  status: campaignStatusEnum,
  targetRevenue: z.number().nullable().optional(),
  targetOrders: z.number().nullable().optional(),
  targetConversionRate: z.number().nullable().optional(),
  startDate: z.date().nullable().optional(),
  endDate: z.date().nullable().optional(),
  // Multi-store fields
  scope: z.enum(["all_stores", "specific_store", "selected_stores"]).nullable().optional(),
  storeId: z.string().nullable().optional(),
  selectedStoreIds: z.array(z.string()).nullable().optional(),
  tenantId: z.string().optional(),
  leadingIndicators: z.object({
    adSpend: z.number().optional(),
    impressions: z.number().optional(),
    emailSends: z.number().optional(),
    socialPosts: z.number().optional(),
  }).nullable().optional(),
  createdById: z.string().nullable().optional(),
  createdByName: z.string().nullable().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
  completedAt: z.date().nullable().optional(),
  actualRevenue: z.number().default(0),
  actualOrders: z.number().default(0),
  actualConversionRate: z.number().default(0),
  notes: z.string().nullable().optional(),
});

export type Campaign = z.infer<typeof campaignSchema>;

export const createCampaignSchema = z.object({
  name: z.string().min(1, "Tên campaign không được để trống"),
  description: z.string().optional(),
  type: campaignTypeEnum.default("custom"),
  targetRevenue: z.number().positive("Doanh thu mục tiêu phải lớn hơn 0").optional(),
  targetOrders: z.number().positive("Số đơn mục tiêu phải lớn hơn 0").optional(),
  targetConversionRate: z.number().min(0).max(100).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  leadingIndicators: z.object({
    adSpend: z.number().optional(),
    impressions: z.number().optional(),
    emailSends: z.number().optional(),
    socialPosts: z.number().optional(),
  }).optional(),
  notes: z.string().optional(),
});

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;

// Campaign target schema (daily breakdown)
export const campaignTargetSchema = z.object({
  id: z.string(),
  campaignId: z.string(),
  targetDate: z.date(),
  targetRevenue: z.number().nullable().optional(),
  targetOrders: z.number().nullable().optional(),
  actualRevenue: z.number().default(0),
  actualOrders: z.number().default(0),
  status: targetStatusEnum,
  checkInTimes: z.object({
    morning: z.string().optional(),
    midday: z.string().optional(),
    evening: z.string().optional(),
  }).nullable().optional(),
  notes: z.string().nullable().optional(),
  actionsTaken: z.array(z.string()).optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type CampaignTarget = z.infer<typeof campaignTargetSchema>;

// Action recommendation schema
export const actionRecommendationSchema = z.object({
  id: z.string(),
  campaignId: z.string().nullable().optional(),
  productId: z.string().nullable().optional(),
  type: actionTypeEnum,
  priority: actionPriorityEnum,
  status: actionStatusEnum,
  title: z.string(),
  description: z.string().nullable().optional(),
  suggestion: z.string().nullable().optional(),
  expectedImpact: z.string().nullable().optional(),
  effortEstimate: z.string().nullable().optional(),
  contextData: z.object({
    score: z.number().optional(),
    stockLevel: z.number().optional(),
    stockWarning: z.number().optional(),
    daysToExpiry: z.number().optional(),
    dailySales: z.number().optional(),
    margin: z.number().optional(),
    currentRevenue: z.number().optional(),
    targetRevenue: z.number().optional(),
    variance: z.number().optional(),
  }).nullable().optional(),
  // Multi-store fields
  storeId: z.string().nullable().optional(),
  storeContext: z.object({
    storeId: z.string().optional(),
    storeName: z.string().optional(),
    storeMetrics: z.object({
      todayRevenue: z.number().optional(),
      todayOrders: z.number().optional(),
      lowStockCount: z.number().optional(),
      expiringSoonCount: z.number().optional(),
    }).optional(),
  }).nullable().optional(),
  assignedTo: z.string().nullable().optional(),
  completedAt: z.date().nullable().optional(),
  effectivenessScore: z.number().nullable().optional(),
  userFeedback: z.string().nullable().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
  expiresAt: z.date().nullable().optional(),
});

export type ActionRecommendation = z.infer<typeof actionRecommendationSchema>;

// Update action status schema
export const updateActionSchema = z.object({
  status: actionStatusEnum,
  effectivenessScore: z.number().min(0).max(100).optional(),
  userFeedback: z.string().optional(),
});

export type UpdateActionInput = z.infer<typeof updateActionSchema>;

// Strategy history schema
export const strategyHistorySchema = z.object({
  id: z.string(),
  campaignId: z.string().nullable().optional(),
  actionTaken: z.string(),
  actionType: actionTypeEnum,
  contextBefore: z.object({
    revenue: z.number().optional(),
    orders: z.number().optional(),
    conversionRate: z.number().optional(),
    stockLevel: z.number().optional(),
    score: z.number().optional(),
  }).nullable().optional(),
  outcome: actionOutcomeEnum,
  contextAfter: z.object({
    revenue: z.number().optional(),
    orders: z.number().optional(),
    conversionRate: z.number().optional(),
    stockLevel: z.number().optional(),
    score: z.number().optional(),
  }).nullable().optional(),
  effectivenessScore: z.number().nullable().optional(),
  lessonsLearned: z.string().nullable().optional(),
  actionTimestamp: z.date(),
  resultTimestamp: z.date().nullable().optional(),
});

export type StrategyHistory = z.infer<typeof strategyHistorySchema>;

// Daily operations summary schema
export const dailyMetricsSchema = z.object({
  todayRevenue: z.number(),
  yesterdayRevenue: z.number(),
  todayOrders: z.number(),
  todayConversionRate: z.number(),
  activeProducts: z.number(),
  lowStockCount: z.number(),
  expiringSoonCount: z.number(),
  targetRevenue: z.number().optional(),
  targetOrders: z.number().optional(),
});

export type DailyMetrics = z.infer<typeof dailyMetricsSchema>;

export const dailySummarySchema = z.object({
  metrics: dailyMetricsSchema,
  actions: z.object({
    total: z.number(),
    urgent: z.number(),
    high: z.number(),
    medium: z.number(),
    low: z.number(),
    items: actionRecommendationSchema.array(),
  }),
  status: z.object({
    revenue: z.object({
      today: z.number(),
      yesterday: z.number(),
      growth: z.number(),
      status: z.enum(["good", "neutral", "bad"]),
    }),
    inventory: z.object({
      lowStock: z.number(),
      expiring: z.number(),
      status: z.enum(["good", "neutral", "bad"]),
    }),
  }),
});

export type DailySummary = z.infer<typeof dailySummarySchema>;

// Multi-store types
export const storeInfoSchema = z.object({
  id: z.string(),
  name: z.string(),
  address: z.string().nullable().optional(),
  isActive: z.boolean(),
});

export type StoreInfo = z.infer<typeof storeInfoSchema>;

export const storeMetricsSchema = z.object({
  storeId: z.string().optional(),
  storeName: z.string().optional(),
  todayRevenue: z.number(),
  yesterdayRevenue: z.number(),
  todayOrders: z.number(),
  todayConversionRate: z.number(),
  activeProducts: z.number(),
  lowStockCount: z.number(),
  expiringSoonCount: z.number(),
  targetRevenue: z.number().optional(),
  targetOrders: z.number().optional(),
});

export type StoreMetrics = z.infer<typeof storeMetricsSchema>;

export const storeComparisonDataSchema = z.object({
  storeId: z.string(),
  storeName: z.string(),
  todayRevenue: z.number(),
  todayOrders: z.number(),
  lowStockCount: z.number(),
  expiringSoonCount: z.number(),
  urgentActions: z.number(),
  vsAverageRevenue: z.number(),
  vsAverageOrders: z.number(),
});

export type StoreComparisonData = z.infer<typeof storeComparisonDataSchema>;

export const multiStoreSummarySchema = z.object({
  stores: storeComparisonDataSchema.array(),
  averageRevenue: z.number(),
  averageOrders: z.number(),
  bestStore: storeComparisonDataSchema.nullable().optional(),
  worstStore: storeComparisonDataSchema.nullable().optional(),
});

export type MultiStoreSummary = z.infer<typeof multiStoreSummarySchema>;

// Campaign type labels (Vietnamese)
export const CAMPAIGN_TYPE_LABELS: Record<string, { label: string; icon: string }> = {
  black_friday: { label: "Black Friday", icon: "ShoppingBag" },
  tet: { label: "Tết", icon: "Sparkles" },
  summer_sale: { label: "Summer Sale", icon: "Sun" },
  custom: { label: "Tùy chỉnh", icon: "Target" },
  daily_ops: { label: "Vận hành", icon: "Calendar" },
};

// Campaign status labels
export const CAMPAIGN_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  planning: { label: "Lập kế hoạch", color: "blue" },
  active: { label: "Đang chạy", color: "green" },
  paused: { label: "Tạm dừng", color: "yellow" },
  completed: { label: "Hoàn thành", color: "gray" },
  cancelled: { label: "Đã hủy", color: "red" },
};

// Action type labels
export const ACTION_TYPE_LABELS: Record<string, { label: string; icon: string; color: string }> = {
  inventory: { label: "Tồn kho", icon: "Package", color: "blue" },
  pricing: { label: "Định giá", icon: "DollarSign", color: "green" },
  marketing: { label: "Marketing", icon: "Megaphone", color: "purple" },
  promotion: { label: "Khuyến mãi", icon: "Tag", color: "orange" },
  strategic: { label: "Chiến lược", icon: "Lightbulb", color: "yellow" },
};

// Action priority labels
export const ACTION_PRIORITY_LABELS: Record<string, { label: string; color: string }> = {
  urgent: { label: "Khẩn cấp", color: "red" },
  high: { label: "Cao", color: "orange" },
  medium: { label: "Trung bình", color: "yellow" },
  low: { label: "Thấp", color: "gray" },
};

// Target status labels
export const TARGET_STATUS_LABELS: Record<string, { label: string; color: string; icon: string }> = {
  green: { label: "Đạt mục tiêu", color: "green", icon: "CheckCircle2" },
  yellow: { label: "Cần nỗ lực", color: "yellow", icon: "AlertTriangle" },
  red: { label: "Chậm tiến độ", color: "red", icon: "XCircle" },
  not_started: { label: "Chưa bắt đầu", color: "gray", icon: "Circle" },
};

// ==================== Notification Schemas ====================

// Notification type enum
export const notificationTypeEnum = z.enum([
  "campaign_milestone",
  "action_urgent",
  "campaign_ending",
  "budget_warning",
  "stock_alert",
  "expiry_alert",
  "daily_summary",
]);

// Notification schema
export const notificationSchema = z.object({
  id: z.string(),
  userId: z.string().nullable().optional(),
  tenantId: z.string(),
  type: notificationTypeEnum,
  title: z.string(),
  message: z.string(),
  link: z.string().nullable().optional(),
  metadata: z.any().nullable().optional(),
  read: z.boolean().default(false),
  createdAt: z.date(),
});

export type Notification = z.infer<typeof notificationSchema>;

// Notification type labels
export const NOTIFICATION_TYPE_LABELS: Record<string, { label: string; icon: string; color: string }> = {
  campaign_milestone: { label: "Cột mốc", icon: "Target", color: "blue" },
  action_urgent: { label: "Khẩn cấp", icon: "AlertCircle", color: "red" },
  campaign_ending: { label: "Sắp kết thúc", icon: "Clock", color: "orange" },
  budget_warning: { label: "Cảnh báo ngân sách", icon: "DollarSign", color: "yellow" },
  stock_alert: { label: "Cảnh báo tồn kho", icon: "Package", color: "purple" },
  expiry_alert: { label: "Cảnh báo hạn sử dụng", icon: "AlertTriangle", color: "red" },
  daily_summary: { label: "Tóm tắt ngày", icon: "Calendar", color: "gray" },
};
