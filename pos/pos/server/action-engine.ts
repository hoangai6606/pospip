/**
 * Action Recommendation Engine
 * Generates actionable recommendations based on product scores, inventory levels,
 * sales trends, and campaign performance.
 *
 * Based on the business strategy framework from research document.
 */

import { sqlClient } from "./db/db";
import { calculateAllProductScores, ScoreResult } from "./scoring-engine";

// ============================================================================
// TYPES
// ============================================================================

export type ActionType = "inventory" | "pricing" | "marketing" | "promotion" | "strategic";
export type ActionPriority = "urgent" | "high" | "medium" | "low";
export type ActionStatus = "pending" | "in_progress" | "completed" | "dismissed";

export interface ActionRecommendation {
  id: string;
  type: ActionType;
  priority: ActionPriority;
  status: ActionStatus;
  title: string;
  description: string;
  suggestion: string;
  expectedImpact?: string;
  effortEstimate?: string;
  productId?: string;
  productName?: string;
  productSku?: string;
  contextData: {
    score?: number;
    classification?: string;
    stockLevel?: number;
    stockWarning?: number;
    daysToExpiry?: number;
    dailySales?: number;
    margin?: number;
    currentRevenue?: number;
    targetRevenue?: number;
    variance?: number;
  };
  // Multi-store context
  storeId?: string;
  storeContext?: {
    storeId?: string;
    storeName?: string;
    storeMetrics?: {
      todayRevenue?: number;
      todayOrders?: number;
      lowStockCount?: number;
      expiringSoonCount?: number;
    };
  };
  createdAt: Date;
  expiresAt?: Date;
}

export interface StoreMetrics {
  storeId?: string;
  storeName?: string;
  todayRevenue: number;
  yesterdayRevenue: number;
  todayOrders: number;
  todayConversionRate: number;
  activeProducts: number;
  lowStockCount: number;
  expiringSoonCount: number;
  targetRevenue?: number;
  targetOrders?: number;
}

export interface StoreInfo {
  id: string;
  name: string;
  address?: string;
  isActive: boolean;
}

export interface StoreComparisonData {
  storeId: string;
  storeName: string;
  todayRevenue: number;
  todayOrders: number;
  lowStockCount: number;
  expiringSoonCount: number;
  urgentActions: number;
  vsAverageRevenue: number; // percentage vs average
  vsAverageOrders: number; // percentage vs average
}

// ============================================================================
// CONFIGURATION
// ============================================================================

const ACTION_CONFIG = {
  // Stock thresholds
  CRITICAL_STOCK: 3,
  LOW_STOCK: 10,
  OVERSTOCK: 100,

  // Expiry thresholds (days)
  EXPIRY_CRITICAL: 7,
  EXPIRY_WARNING: 30,
  EXPIRY_CAUTION: 90,

  // Variance thresholds (from research)
  GREEN_THRESHOLD: 0.90,  // 90%+ of target
  YELLOW_THRESHOLD: 0.70, // 70-89% of target
  // < 70% = RED

  // Score thresholds
  SCORE_GREEN_MIN: 8.0,
  SCORE_YELLOW_MIN: 6.0,
  SCORE_RED_MIN: 4.0,
};

// Priority order for sorting
const PRIORITY_ORDER: Record<ActionPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

// ============================================================================
// DATA GATHERING
// ============================================================================

/**
 * Get today's store metrics for daily operations dashboard
 */
export async function getStoreMetrics(): Promise<StoreMetrics> {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);

  // Today's revenue and orders
  const todayResult = await sqlClient`
    SELECT
      COALESCE(SUM(total), 0) as revenue,
      COUNT(*) as orders
    FROM orders
    WHERE created_at >= ${todayStart.toISOString()}
      AND status = 'completed'
  `;

  // Yesterday's revenue
  const yesterdayResult = await sqlClient`
    SELECT COALESCE(SUM(total), 0) as revenue
    FROM orders
    WHERE created_at >= ${yesterdayStart.toISOString()}
      AND created_at < ${todayStart.toISOString()}
      AND status = 'completed'
  `;

  // Low stock products
  const lowStockResult = await sqlClient`
    SELECT COUNT(*) as count
    FROM products
    WHERE current_stock < stock_warning
      AND status = 'active'
  `;

  // Expiring soon products
  const warningDate = new Date();
  warningDate.setDate(warningDate.getDate() + ACTION_CONFIG.EXPIRY_WARNING);

  const expiringResult = await sqlClient`
    SELECT COUNT(*) as count
    FROM product_lots
    WHERE expiry_date <= ${warningDate.toISOString()}
      AND expiry_date > NOW()
      AND quantity > 0
  `;

  // Active products count
  const productsResult = await sqlClient`
    SELECT COUNT(*) as count
    FROM products
    WHERE status = 'active'
  `;

  // Calculate conversion rate (orders / total customers served)
  const customersResult = await sqlClient`
    SELECT COUNT(DISTINCT customer_id) as unique_customers
    FROM orders
    WHERE created_at >= ${todayStart.toISOString()}
      AND customer_id IS NOT NULL
  `;

  const todayRevenue = Number(todayResult[0]?.revenue) || 0;
  const todayOrders = Number(todayResult[0]?.orders) || 0;
  const uniqueCustomers = Number(customersResult[0]?.unique_customers) || 0;
  const conversionRate = uniqueCustomers > 0 ? (todayOrders / uniqueCustomers) * 100 : 0;

  return {
    todayRevenue,
    yesterdayRevenue: Number(yesterdayResult[0]?.revenue) || 0,
    todayOrders,
    todayConversionRate: Math.round(conversionRate * 10) / 10,
    activeProducts: Number(productsResult[0]?.count) || 0,
    lowStockCount: Number(lowStockResult[0]?.count) || 0,
    expiringSoonCount: Number(expiringResult[0]?.count) || 0,
  };
}

/**
 * Get product sales data for action rules
 */
export async function getProductSalesData() {
  const result = await sqlClient`
    SELECT
      p.id,
      p.sku,
      p.name,
      p.current_stock,
      p.stock_warning,
      p.cost_price,
      p.sell_price,
      p.expiry_date,
      COALESCE(SUM(oi.quantity), 0) as sold_today,
      COALESCE(SUM(oi.quantity), 0) as sold_7days,
      COALESCE(ps.total_score, 0) as score,
      ps.classification
    FROM products p
    LEFT JOIN product_scores ps ON p.id = ps.product_id
    LEFT JOIN order_items oi ON p.id = oi.product_id
    LEFT JOIN orders o ON oi.order_id = o.id
      AND o.status = 'completed'
      AND o.created_at >= NOW() - INTERVAL '7 days'
    WHERE p.status = 'active'
    GROUP BY p.id, p.sku, p.name, p.current_stock, p.stock_warning,
             p.cost_price, p.sell_price, p.expiry_date, ps.total_score, ps.classification
    ORDER BY sold_7days DESC NULLS LAST
  `;

  return result.map(row => ({
    productId: row.id as string,
    sku: row.sku as string,
    name: row.name as string,
    currentStock: Number(row.current_stock),
    stockWarning: Number(row.stock_warning),
    costPrice: Number(row.cost_price),
    sellPrice: Number(row.sell_price),
    expiryDate: row.expiry_date ? new Date(row.expiry_date) : null,
    soldToday: Number(row.sold_today) || 0,
    sold7Days: Number(row.sold_7days) || 0,
    dailySales: (Number(row.sold_7days) || 0) / 7,
    score: Number(row.score) || 0,
    classification: (row.classification as string) || null,
  }));
}

/**
 * Get products with lots expiring soon
 */
export async function getExpiringProducts() {
  const warningDate = new Date();
  warningDate.setDate(warningDate.getDate() + ACTION_CONFIG.EXPIRY_WARNING);

  const result = await sqlClient`
    SELECT
      p.id,
      p.sku,
      p.name,
      p.current_stock,
      p.sell_price,
      p.cost_price,
      COALESCE(ps.total_score, 0) as score,
      ps.classification,
      MIN(pl.expiry_date) as earliest_expiry,
      SUM(pl.quantity) as expiring_quantity
    FROM product_lots pl
    INNER JOIN products p ON pl.product_id = p.id
    LEFT JOIN product_scores ps ON p.id = ps.product_id
    WHERE pl.expiry_date <= ${warningDate.toISOString()}
      AND pl.expiry_date > NOW()
      AND pl.quantity > 0
      AND p.status = 'active'
    GROUP BY p.id, p.sku, p.name, p.current_stock, p.sell_price,
             p.cost_price, ps.total_score, ps.classification
    ORDER BY earliest_expiry ASC
  `;

  const now = new Date();
  return result.map(row => {
    const expiryDate = new Date(row.earliest_expiry as Date);
    const daysUntilExpiry = Math.floor((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    return {
      productId: row.id as string,
      sku: row.sku as string,
      name: row.name as string,
      currentStock: Number(row.current_stock),
      sellPrice: Number(row.sell_price),
      costPrice: Number(row.cost_price),
      score: Number(row.score) || 0,
      classification: row.classification as string | null,
      daysUntilExpiry,
      expiringQuantity: Number(row.expiring_quantity),
      expiryDate,
    };
  });
}

// ============================================================================
// MULTI-STORE FUNCTIONS
// ============================================================================

/**
 * Get all stores for the current tenant
 */
export async function getTenantStores(): Promise<StoreInfo[]> {
  const result = await sqlClient`
    SELECT id, name, address, is_active
    FROM stores
    WHERE is_active = true
    ORDER BY name
  `;

  return result.map(row => ({
    id: row.id as string,
    name: row.name as string,
    address: row.address as string | undefined,
    isActive: row.is_active as boolean,
  }));
}

/**
 * Get metrics for a specific store
 */
export async function getStoreMetricsForStore(storeId: string): Promise<StoreMetrics> {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);

  // Get store name
  const storeResult = await sqlClient`
    SELECT name FROM stores WHERE id = ${storeId}
  `;

  const storeName = storeResult[0]?.name as string || "";

  // Today's revenue and orders for this store
  const todayResult = await sqlClient`
    SELECT
      COALESCE(SUM(total), 0) as revenue,
      COUNT(*) as orders
    FROM orders
    WHERE created_at >= ${todayStart.toISOString()}
      AND status = 'completed'
      AND store_id = ${storeId}
  `;

  // Yesterday's revenue for this store
  const yesterdayResult = await sqlClient`
    SELECT COALESCE(SUM(total), 0) as revenue
    FROM orders
    WHERE created_at >= ${yesterdayStart.toISOString()}
      AND created_at < ${todayStart.toISOString()}
      AND status = 'completed'
      AND store_id = ${storeId}
  `;

  // Low stock products for this store
  const lowStockResult = await sqlClient`
    SELECT COUNT(*) as count
    FROM products
    WHERE current_stock < stock_warning
      AND status = 'active'
      AND store_id = ${storeId}
  `;

  // Expiring soon products for this store
  const warningDate = new Date();
  warningDate.setDate(warningDate.getDate() + ACTION_CONFIG.EXPIRY_WARNING);

  const expiringResult = await sqlClient`
    SELECT COUNT(*) as count
    FROM product_lots pl
    INNER JOIN products p ON pl.product_id = p.id
    WHERE pl.expiry_date <= ${warningDate.toISOString()}
      AND pl.expiry_date > NOW()
      AND pl.quantity > 0
      AND p.store_id = ${storeId}
  `;

  // Active products count for this store
  const productsResult = await sqlClient`
    SELECT COUNT(*) as count
    FROM products
    WHERE status = 'active'
      AND store_id = ${storeId}
  `;

  // Calculate conversion rate
  const customersResult = await sqlClient`
    SELECT COUNT(DISTINCT customer_id) as unique_customers
    FROM orders
    WHERE created_at >= ${todayStart.toISOString()}
      AND customer_id IS NOT NULL
      AND store_id = ${storeId}
  `;

  const todayRevenue = Number(todayResult[0]?.revenue) || 0;
  const todayOrders = Number(todayResult[0]?.orders) || 0;
  const uniqueCustomers = Number(customersResult[0]?.unique_customers) || 0;
  const conversionRate = uniqueCustomers > 0 ? (todayOrders / uniqueCustomers) * 100 : 0;

  return {
    storeId,
    storeName,
    todayRevenue,
    yesterdayRevenue: Number(yesterdayResult[0]?.revenue) || 0,
    todayOrders,
    todayConversionRate: Math.round(conversionRate * 10) / 10,
    activeProducts: Number(productsResult[0]?.count) || 0,
    lowStockCount: Number(lowStockResult[0]?.count) || 0,
    expiringSoonCount: Number(expiringResult[0]?.count) || 0,
  };
}

/**
 * Get metrics for all stores (multi-store comparison)
 */
export async function getPerStoreMetrics(): Promise<StoreMetrics[]> {
  const stores = await getTenantStores();

  if (stores.length === 0) {
    return [];
  }

  const metrics = await Promise.all(
    stores.map(store => getStoreMetricsForStore(store.id))
  );

  return metrics;
}

/**
 * Get store comparison data for analytics
 */
export async function getStoreComparison(): Promise<{
  stores: StoreComparisonData[];
  averageRevenue: number;
  averageOrders: number;
  bestStore: StoreComparisonData | null;
  worstStore: StoreComparisonData | null;
}> {
  const perStoreMetrics = await getPerStoreMetrics();

  if (perStoreMetrics.length === 0) {
    return {
      stores: [],
      averageRevenue: 0,
      averageOrders: 0,
      bestStore: null,
      worstStore: null,
    };
  }

  const totalRevenue = perStoreMetrics.reduce((sum, m) => sum + m.todayRevenue, 0);
  const totalOrders = perStoreMetrics.reduce((sum, m) => sum + m.todayOrders, 0);
  const averageRevenue = totalRevenue / perStoreMetrics.length;
  const averageOrders = totalOrders / perStoreMetrics.length;

  // Generate actions for each store to count urgent ones
  const storeComparisons: StoreComparisonData[] = [];

  for (const metrics of perStoreMetrics) {
    // Count urgent actions for this store
    const storeActions = await generateActionsForStore(metrics.storeId!);
    const urgentActions = storeActions.filter(a => a.priority === "urgent").length;

    storeComparisons.push({
      storeId: metrics.storeId!,
      storeName: metrics.storeName!,
      todayRevenue: metrics.todayRevenue,
      todayOrders: metrics.todayOrders,
      lowStockCount: metrics.lowStockCount,
      expiringSoonCount: metrics.expiringSoonCount,
      urgentActions,
      vsAverageRevenue: averageRevenue > 0
        ? ((metrics.todayRevenue - averageRevenue) / averageRevenue) * 100
        : 0,
      vsAverageOrders: averageOrders > 0
        ? ((metrics.todayOrders - averageOrders) / averageOrders) * 100
        : 0,
    });
  }

  // Sort by revenue
  storeComparisons.sort((a, b) => b.todayRevenue - a.todayRevenue);

  return {
    stores: storeComparisons,
    averageRevenue,
    averageOrders,
    bestStore: storeComparisons[0] || null,
    worstStore: storeComparisons[storeComparisons.length - 1] || null,
  };
}

/**
 * Generate actions for a specific store
 */
export async function generateActionsForStore(storeId: string): Promise<ActionRecommendation[]> {
  const actions: ActionRecommendation[] = [];

  // Get store info
  const storeResult = await sqlClient`
    SELECT id, name FROM stores WHERE id = ${storeId}
  `;
  const storeInfo = storeResult[0];
  const storeName = storeInfo?.name || "Unknown Store";

  // Get store metrics
  const storeMetrics = await getStoreMetricsForStore(storeId);

  // Get product sales data for this store
  const productSalesResult = await sqlClient`
    SELECT
      p.id,
      p.sku,
      p.name,
      p.current_stock,
      p.stock_warning,
      p.cost_price,
      p.sell_price,
      p.expiry_date,
      COALESCE(SUM(oi.quantity), 0) as sold_today,
      COALESCE(SUM(oi.quantity), 0) as sold_7days,
      COALESCE(ps.total_score, 0) as score,
      ps.classification
    FROM products p
    LEFT JOIN product_scores ps ON p.id = ps.product_id AND ps.store_id = ${storeId}
    LEFT JOIN order_items oi ON p.id = oi.product_id
    LEFT JOIN orders o ON oi.order_id = o.id
      AND o.status = 'completed'
      AND o.created_at >= NOW() - INTERVAL '7 days'
      AND o.store_id = ${storeId}
    WHERE p.status = 'active'
      AND p.store_id = ${storeId}
    GROUP BY p.id, p.sku, p.name, p.current_stock, p.stock_warning,
             p.cost_price, p.sell_price, p.expiry_date, ps.total_score, ps.classification
    ORDER BY sold_7days DESC NULLS LAST
  `;

  const productSalesData = productSalesResult.map(row => ({
    productId: row.id as string,
    sku: row.sku as string,
    name: row.name as string,
    currentStock: Number(row.current_stock),
    stockWarning: Number(row.stock_warning),
    costPrice: Number(row.cost_price),
    sellPrice: Number(row.sell_price),
    expiryDate: row.expiry_date ? new Date(row.expiry_date) : null,
    soldToday: Number(row.sold_today) || 0,
    sold7Days: Number(row.sold_7days) || 0,
    dailySales: (Number(row.sold_7days) || 0) / 7,
    score: Number(row.score) || 0,
    classification: (row.classification as string) || null,
  }));

  // Get expiring products for this store
  const warningDate = new Date();
  warningDate.setDate(warningDate.getDate() + ACTION_CONFIG.EXPIRY_WARNING);

  const expiringResult = await sqlClient`
    SELECT
      p.id,
      p.sku,
      p.name,
      p.current_stock,
      p.sell_price,
      p.cost_price,
      COALESCE(ps.total_score, 0) as score,
      ps.classification,
      MIN(pl.expiry_date) as earliest_expiry,
      SUM(pl.quantity) as expiring_quantity
    FROM product_lots pl
    INNER JOIN products p ON pl.product_id = p.id
    LEFT JOIN product_scores ps ON p.id = ps.product_id AND ps.store_id = ${storeId}
    WHERE pl.expiry_date <= ${warningDate.toISOString()}
      AND pl.expiry_date > NOW()
      AND pl.quantity > 0
      AND p.status = 'active'
      AND p.store_id = ${storeId}
    GROUP BY p.id, p.sku, p.name, p.current_stock, p.sell_price,
             p.cost_price, ps.total_score, ps.classification
    ORDER BY earliest_expiry ASC
  `;

  const now = new Date();
  const expiringProducts = expiringResult.map(row => {
    const expiryDate = new Date(row.earliest_expiry as Date);
    const daysUntilExpiry = Math.floor((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    return {
      productId: row.id as string,
      sku: row.sku as string,
      name: row.name as string,
      currentStock: Number(row.current_stock),
      sellPrice: Number(row.sell_price),
      costPrice: Number(row.cost_price),
      score: Number(row.score) || 0,
      classification: row.classification as string | null,
      daysUntilExpiry,
      expiringQuantity: Number(row.expiring_quantity),
      expiryDate,
    };
  });

  // Create store context to attach to all actions
  const storeContext = {
    storeId,
    storeName,
    storeMetrics: {
      todayRevenue: storeMetrics.todayRevenue,
      todayOrders: storeMetrics.todayOrders,
      lowStockCount: storeMetrics.lowStockCount,
      expiringSoonCount: storeMetrics.expiringSoonCount,
    },
  };

  // Run all rules for this store's data
  // For simplicity, we'll generate a subset of key actions per store
  for (const product of productSalesData) {
    // Critical stock check
    if (product.currentStock <= ACTION_CONFIG.CRITICAL_STOCK && product.dailySales > 3) {
      actions.push({
        id: `action-stock-critical-${storeId}-${product.sku}`,
        type: "inventory",
        priority: "urgent",
        status: "pending",
        title: `[${storeName}] Sắp hết hàng - ${product.name}`,
        description: `Cửa hàng ${storeName}: ${product.name} còn chỉ ${product.currentStock} units nhưng bán ${product.dailySales.toFixed(1)}/ngày`,
        suggestion: `Nhập gấp ${Math.ceil(product.dailySales * 7)}-${Math.ceil(product.dailySales * 14)} units cho ${storeName}`,
        expectedImpact: "Tránh mất doanh thu từ thiếu hàng",
        effortEstimate: "15 phút",
        productId: product.productId,
        productName: product.name,
        productSku: product.sku,
        contextData: {
          score: product.score,
          stockLevel: product.currentStock,
          dailySales: product.dailySales,
        },
        storeId,
        storeContext,
        createdAt: new Date(),
      });
    }

    // Expiring products check
    const expiringProduct = expiringProducts.find(e => e.productId === product.productId);
    if (expiringProduct && expiringProduct.daysUntilExpiry <= ACTION_CONFIG.EXPIRY_CRITICAL) {
      actions.push({
        id: `action-expiry-critical-${storeId}-${expiringProduct.sku}`,
        type: "pricing",
        priority: "urgent",
        status: "pending",
        title: `[${storeName}] Hết hạn gấp - ${expiringProduct.name}`,
        description: `Cửa hàng ${storeName}: ${expiringProduct.name} hết hạn sau ${expiringProduct.daysUntilExpiry} ngày`,
        suggestion: "Giảm giá 40-50% hoặc làm combo cực mạnh để xả ngay",
        expectedImpact: "Tránh hàng hết hạn phải tiêu hủy",
        effortEstimate: "5 phút",
        productId: expiringProduct.productId,
        productName: expiringProduct.name,
        productSku: expiringProduct.sku,
        contextData: {
          score: expiringProduct.score,
          stockLevel: expiringProduct.currentStock,
          daysToExpiry: expiringProduct.daysUntilExpiry,
        },
        storeId,
        storeContext,
        createdAt: new Date(),
      });
    }

    // Limit to top 10 urgent actions per store
    if (actions.filter(a => a.priority === "urgent").length >= 10) {
      break;
    }
  }

  // Add store-specific summary action if there are issues
  if (storeMetrics.lowStockCount > 5 || storeMetrics.expiringSoonCount > 3) {
    actions.push({
      id: `action-store-summary-${storeId}`,
      type: "strategic",
      priority: "high",
      status: "pending",
      title: `[${storeName}] Cần kiểm tra tồn kho`,
      description: `Cửa hàng ${storeName} có ${storeMetrics.lowStockCount} sản phẩm sắp hết và ${storeMetrics.expiringSoonCount} sản phẩm sắp hết hạn`,
      suggestion: "Kiểm tra và nhập hàng cho các sản phẩm sắp hết, xả hàng cho sản phẩm sắp hết hạn",
      expectedImpact: "Cải thiện tình trạng tồn kho",
      effortEstimate: "30 phút",
      storeId,
      storeContext,
      contextData: {
        stockLevel: storeMetrics.lowStockCount,
        daysToExpiry: storeMetrics.expiringSoonCount,
      },
      createdAt: new Date(),
    });
  }

  return actions;
}

// ============================================================================
// ACTION RULES
// ============================================================================

interface ActionRule {
  name: string;
  check: (data: ProductSalesData, expiring: ExpiringProduct[]) => ActionRecommendation | null;
}

type ProductSalesData = Awaited<ReturnType<typeof getProductSalesData>>[0];
type ExpiringProduct = Awaited<ReturnType<typeof getExpiringProducts>>[0];

/**
 * INVENTORY ACTION RULES
 */

// Rule 1: Critical stock - almost out of stock on fast-moving items
const ruleStockCritical: ActionRule = {
  name: "STOCK_CRITICAL",
  check: (product) => {
    const { currentStock, dailySales, score, sku, name } = product;

    if (currentStock <= ACTION_CONFIG.CRITICAL_STOCK && dailySales > 3) {
      return {
        id: `action-stock-critical-${sku}`,
        type: "inventory",
        priority: "urgent",
        status: "pending",
        title: `Sắp hết hàng - ${name}`,
        description: `Sản phẩm ${name} (SKU: ${sku}) còn chỉ ${currentStock} units nhưng bán trung bình ${dailySales.toFixed(1)}/ngày`,
        suggestion: `Nhập gấp ${Math.ceil(dailySales * 7)}-${Math.ceil(dailySales * 14)} units ngay hôm nay để tránh hết hàng`,
        expectedImpact: "Tránh mất doanh thu từ thiếu hàng",
        effortEstimate: "15 phút",
        productId: product.productId,
        productName: name,
        productSku: sku,
        contextData: {
          score,
          stockLevel: currentStock,
          dailySales,
        },
        createdAt: new Date(),
      };
    }
    return null;
  },
};

// Rule 2: Low stock on high-scoring products (Green products)
const ruleStockLowHighScore: ActionRule = {
  name: "STOCK_LOW_HIGH_SCORE",
  check: (product) => {
    const { currentStock, stockWarning, score, classification, sku, name } = product;

    if (score >= ACTION_CONFIG.SCORE_GREEN_MIN && currentStock < stockWarning * 0.5) {
      return {
        id: `action-stock-low-green-${sku}`,
        type: "inventory",
        priority: "high",
        status: "pending",
        title: `Sản phẩm điểm cao - Sắp hết hàng`,
        description: `${name} đạt ${score.toFixed(1)} điểm (${classification === 'green' ? 'Tuyển chọn' : 'Tiềm năng'}) nhưng tồn kho thấp`,
        suggestion: `Nhập thêm ${stockWarning * 2}-${stockWarning * 3} units để duy trì doanh thu`,
        expectedImpact: "Duy trì doanh thu từ sản phẩm bán chạy",
        effortEstimate: "10 phút",
        productId: product.productId,
        productName: name,
        productSku: sku,
        contextData: {
          score,
          classification,
          stockLevel: currentStock,
          stockWarning,
        },
        createdAt: new Date(),
      };
    }
    return null;
  },
};

// Rule 3: Overstock - too much inventory, slow moving
const ruleOverstock: ActionRule = {
  name: "OVERSTOCK",
  check: (product) => {
    const { currentStock, dailySales, score, sku, name } = product;

    if (currentStock >= ACTION_CONFIG.OVERSTOCK && dailySales < 1) {
      return {
        id: `action-overstock-${sku}`,
        type: "pricing",
        priority: "medium",
        status: "pending",
        title: `Tồn kho quá cao - ${name}`,
        description: `${name} có ${currentStock} units nhưng bán rất chậm (${dailySales.toFixed(1)}/ngày)`,
        suggestion: "Chạy chương trình xả hàng hoặc bundle với sản phẩm bán chạy",
        expectedImpact: "Giải phóng vốn hàng tồn",
        effortEstimate: "30 phút",
        productId: product.productId,
        productName: name,
        productSku: sku,
        contextData: {
          score,
          stockLevel: currentStock,
          dailySales,
        },
        createdAt: new Date(),
      };
    }
    return null;
  },
};

/**
 * PRICING ACTION RULES
 */

// Rule 4: Expiring soon with low score - urgent clearance
const ruleExpiryCritical: ActionRule = {
  name: "EXPIRY_CRITICAL",
  check: (_product, expiringList) => {
    // Find expiring products with critical status
    const criticalItem = expiringList.find(
      e => e.daysUntilExpiry <= ACTION_CONFIG.EXPIRY_CRITICAL && e.score < ACTION_CONFIG.SCORE_YELLOW_MIN
    );

    if (criticalItem) {
      return {
        id: `action-expiry-critical-${criticalItem.sku}`,
        type: "pricing",
        priority: "urgent",
        status: "pending",
        title: `Hết hạn gấp - ${criticalItem.name}`,
        description: `${criticalItem.name} hết hạn sau ${criticalItem.daysUntilExpiry} ngày, còn ${criticalItem.expiringQuantity} units`,
        suggestion: "Giảm giá 40-50% hoặc làm combo cực mạnh để xả ngay",
        expectedImpact: "Tránh hàng hết hạn phải tiêu hủy",
        effortEstimate: "5 phút",
        productId: criticalItem.productId,
        productName: criticalItem.name,
        productSku: criticalItem.sku,
        contextData: {
          score: criticalItem.score,
          classification: criticalItem.classification,
          stockLevel: criticalItem.currentStock,
          daysToExpiry: criticalItem.daysUntilExpiry,
        },
        createdAt: new Date(),
      };
    }
    return null;
  },
};

// Rule 5: Expiring within 30 days - clearance
const ruleExpiryWarning: ActionRule = {
  name: "EXPIRY_WARNING",
  check: (_product, expiringList) => {
    // Find expiring products that aren't critical
    const warningItem = expiringList.find(
      e =>
        e.daysUntilExpiry > ACTION_CONFIG.EXPIRY_CRITICAL &&
        e.daysUntilExpiry <= ACTION_CONFIG.EXPIRY_WARNING &&
        e.currentStock > 10
    );

    if (warningItem) {
      return {
        id: `action-expiry-warning-${warningItem.sku}`,
        type: "pricing",
        priority: "high",
        status: "pending",
        title: `Sắp hết hạn - ${warningItem.name}`,
        description: `${warningItem.name} hết hạn sau ${warningItem.daysUntilExpiry} ngày, còn ${warningItem.expiringQuantity} units`,
        suggestion: "Giảm giá 20-30% hoặc làm combo với sản phẩm bán chạy",
        expectedImpact: "Xả hàng trước khi hết hạn",
        effortEstimate: "10 phút",
        productId: warningItem.productId,
        productName: warningItem.name,
        productSku: warningItem.sku,
        contextData: {
          score: warningItem.score,
          classification: warningItem.classification,
          stockLevel: warningItem.currentStock,
          daysToExpiry: warningItem.daysUntilExpiry,
        },
        createdAt: new Date(),
      };
    }
    return null;
  },
};

// Rule 6: Red score products - need promotion
const ruleRedScorePromo: ActionRule = {
  name: "RED_SCORE_PROMO",
  check: (product) => {
    const { score, classification, currentStock, sku, name, sellPrice, costPrice } = product;

    if (score < ACTION_CONFIG.SCORE_YELLOW_MIN && currentStock > 0) {
      const margin = ((sellPrice - costPrice) / costPrice) * 100;
      const suggestion = margin > 30
        ? "Giảm giá 15-20% để thúc đẩy doanh số"
        : "Làm combo hoặc khuyến mại kèm sản phẩm khác";

      return {
        id: `action-red-score-${sku}`,
        type: "promotion",
        priority: score < ACTION_CONFIG.SCORE_RED_MIN ? "high" : "medium",
        status: "pending",
        title: `Sản phẩm cần cảnh báo - ${name}`,
        description: `${name} chỉ đạt ${score.toFixed(1)} điểm, còn ${currentStock} units trong kho`,
        suggestion,
        expectedImpact: "Tăng doanh số và cải thiện điểm số",
        effortEstimate: "15 phút",
        productId: product.productId,
        productName: name,
        productSku: sku,
        contextData: {
          score,
          classification,
          stockLevel: currentStock,
          margin,
        },
        createdAt: new Date(),
      };
    }
    return null;
  },
};

/**
 * MARKETING ACTION RULES
 */

// Rule 7: Yellow score with upward trend - push to green
const ruleYellowPotential: ActionRule = {
  name: "YELLOW_POTENTIAL",
  check: (product) => {
    const { score, classification, sold7Days, sku, name } = product;

    if (
      score >= ACTION_CONFIG.SCORE_YELLOW_MIN &&
      score < ACTION_CONFIG.SCORE_GREEN_MIN &&
      sold7Days > 5
    ) {
      return {
        id: `action-yellow-potential-${sku}`,
        type: "marketing",
        priority: "medium",
        status: "pending",
        title: `Tiềm năng tăng điểm - ${name}`,
        description: `${name} đạt ${score.toFixed(1)} điểm và có ${sold7Days} đơn trong 7 ngày qua`,
        suggestion: "Tăng quảng cáo hoặc promotion nhẹ để đẩy lên nhóm Tuyển chọn",
        expectedImpact: "Nâng sản phẩm lên Green (8+ điểm)",
        effortEstimate: "20 phút",
        productId: product.productId,
        productName: name,
        productSku: sku,
        contextData: {
          score,
          classification,
          dailySales: sold7Days / 7,
        },
        createdAt: new Date(),
      };
    }
    return null;
  },
};

// Rule 8: High score products with declining sales - need attention
const ruleGreenDeclining: ActionRule = {
  name: "GREEN_DECLINING",
  check: (product) => {
    const { score, classification, sold7Days, dailySales, sku, name } = product;

    // Check if high score but very low recent sales
    if (score >= ACTION_CONFIG.SCORE_GREEN_MIN && sold7Days < 3) {
      return {
        id: `action-green-declining-${sku}`,
        type: "marketing",
        priority: "high",
        status: "pending",
        title: `Sản phẩm tốt đang bán chậm - ${name}`,
        description: `${name} đạt ${score.toFixed(1)} điểm (${classification === 'green' ? 'Tuyển chọn' : 'Tiềm năng'}) nhưng chỉ bán ${sold7Days} đơn/tuần`,
        suggestion: "Chạy lại quảng cáo hoặc kiểm tra xem có vấn đề gì không",
        expectedImpact: "Phục hồi doanh thu từ sản phẩm tốt",
        effortEstimate: "20 phút",
        productId: product.productId,
        productName: name,
        productSku: sku,
        contextData: {
          score,
          classification,
          dailySales,
        },
        createdAt: new Date(),
      };
    }
    return null;
  },
};

/**
 * STRATEGIC ACTION RULES
 */

// Rule 9: Black score - consider discontinuing
const ruleBlackScore: ActionRule = {
  name: "BLACK_SCORE",
  check: (product) => {
    const { score, classification, currentStock, sku, name } = product;

    if (score < ACTION_CONFIG.SCORE_RED_MIN && score > 0) {
      const suggestion = currentStock > 0
        ? "Ngừng nhập hàng mới, xả hết tồn kho rồi ngừng KD"
        : "Ngừng kinh doanh sản phẩm này";

      return {
        id: `action-black-score-${sku}`,
        type: "strategic",
        priority: currentStock > 10 ? "high" : "medium",
        status: "pending",
        title: `Cân nhắc ngừng KD - ${name}`,
        description: `${name} chỉ đạt ${score.toFixed(1)} điểm, còn ${currentStock} units trong kho`,
        suggestion,
        expectedImpact: "Giảm vốn hàng tồn không hiệu quả",
        effortEstimate: "Thảo luận với đội ngũ",
        productId: product.productId,
        productName: name,
        productSku: sku,
        contextData: {
          score,
          classification,
          stockLevel: currentStock,
        },
        createdAt: new Date(),
      };
    }
    return null;
  },
};

// All rules to check
const ALL_RULES: ActionRule[] = [
  ruleStockCritical,
  ruleStockLowHighScore,
  ruleOverstock,
  ruleExpiryCritical,
  ruleExpiryWarning,
  ruleRedScorePromo,
  ruleYellowPotential,
  ruleGreenDeclining,
  ruleBlackScore,
];

// ============================================================================
// ACTION GENERATION
// ============================================================================

/**
 * Generate all action recommendations based on current store data
 */
export async function generateAllActions(): Promise<ActionRecommendation[]> {
  const actions: ActionRecommendation[] = [];

  // Get data
  const productSalesData = await getProductSalesData();
  const expiringProducts = await getExpiringProducts();

  // Run all rules
  for (const rule of ALL_RULES) {
    try {
      // For rules that check individual products
      if (rule.name !== "EXPIRY_CRITICAL" && rule.name !== "EXPIRY_WARNING") {
        for (const product of productSalesData) {
          const action = rule.check(product, expiringProducts);
          if (action) {
            actions.push(action);
          }
        }
      } else {
        // For rules that check the expiring list as a whole
        const action = rule.check(productSalesData[0] || {} as ProductSalesData, expiringProducts);
        if (action) {
          actions.push(action);
        }
      }
    } catch (error) {
      console.error(`[ERROR] Rule ${rule.name} failed:`, error);
    }
  }

  // Sort by priority and remove duplicates
  const seen = new Set<string>();
  const uniqueActions = actions.filter(action => {
    if (seen.has(action.id)) return false;
    seen.add(action.id);
    return true;
  });

  return uniqueActions.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
}

/**
 * Generate actions specifically for a campaign (based on performance)
 */
export async function generateCampaignActions(campaignId: string): Promise<ActionRecommendation[]> {
  // Get campaign data
  const campaignResult = await sqlClient`
    SELECT
      c.*,
      COALESCE(SUM(ct.actual_revenue), 0) as total_actual_revenue,
      COALESCE(SUM(ct.actual_orders), 0) as total_actual_orders
    FROM campaigns c
    LEFT JOIN campaign_targets ct ON c.id = ct.campaign_id
    WHERE c.id = ${campaignId}
    GROUP BY c.id
  `;

  if (!campaignResult[0]) {
    return [];
  }

  const campaign = campaignResult[0];
  const targetRevenue = Number(campaign.target_revenue) || 0;
  const actualRevenue = Number(campaign.total_actual_revenue) || 0;
  const targetOrders = Number(campaign.target_orders) || 0;
  const actualOrders = Number(campaign.total_actual_orders) || 0;

  const actions: ActionRecommendation[] = [];
  const now = new Date();
  const hour = now.getHours();

  // Calculate variance
  const revenueVariance = targetRevenue > 0 ? actualRevenue / targetRevenue : 1;
  const ordersVariance = targetOrders > 0 ? actualOrders / targetOrders : 1;

  // Campaign status based on variance
  let status: "green" | "yellow" | "red";
  if (revenueVariance >= ACTION_CONFIG.GREEN_THRESHOLD) {
    status = "green";
  } else if (revenueVariance >= ACTION_CONFIG.YELLOW_THRESHOLD) {
    status = "yellow";
  } else {
    status = "red";
  }

  // Rule: Behind schedule and afternoon
  if (status === "red" && hour >= 14) {
    actions.push({
      id: `action-campaign-behind-${campaignId}`,
      type: "marketing",
      priority: "urgent",
      status: "pending",
      title: `Campaign đang chậm tiến độ - ${campaign.name}`,
      description: `Mới đạt ${Math.round(revenueVariance * 100)}% mục tiêu doanh thu (${actualRevenue.toLocaleString()} / ${targetRevenue.toLocaleString()})`,
      suggestion: "Tăng ad budget 30-50% hoặc flash sale 2 tiếng cho giờ cao điểm",
      expectedImpact: "Cải thiện doanh thu để đạt mục tiêu",
      effortEstimate: "15 phút",
      contextData: {
        currentRevenue: actualRevenue,
        targetRevenue,
        variance: revenueVariance,
      },
      createdAt: new Date(),
    });
  }

  // Rule: Yellow status - need optimization
  if (status === "yellow" && hour >= 12) {
    actions.push({
      id: `action-campaign-yellow-${campaignId}`,
      type: "marketing",
      priority: "high",
      status: "pending",
      title: `Campaign cần điều chỉnh - ${campaign.name}`,
      description: `Đạt ${Math.round(revenueVariance * 100)}% mục tiêu, cần điều chỉnh để đạt target`,
      suggestion: "Kiểm tra conversion rate, tối ưu landing page hoặc thêm FOMO urgency",
      expectedImpact: "Tăng conversion để đạt mục tiêu",
      effortEstimate: "20 phút",
      contextData: {
        currentRevenue: actualRevenue,
        targetRevenue,
        variance: revenueVariance,
      },
      createdAt: new Date(),
    });
  }

  // Rule: Low conversion rate
  if (actualOrders > 0 && targetOrders > 0) {
    const conversionVariance = actualOrders / targetOrders;
    if (conversionVariance < ACTION_CONFIG.YELLOW_THRESHOLD) {
      actions.push({
        id: `action-campaign-conversion-${campaignId}`,
        type: "marketing",
        priority: "high",
        status: "pending",
        title: `Conversion rate thấp - ${campaign.name}`,
        description: `Số đơn thấp: ${actualOrders} / ${targetOrders} (${Math.round(conversionVariance * 100)}%)`,
        suggestion: "Kiểm tra và đơn giản hóa quy trình checkout, thêm tính năng urgency",
        expectedImpact: "Tăng số đơn hàng",
        effortEstimate: "30 phút",
        contextData: {
          currentRevenue: actualRevenue,
          targetRevenue,
          variance: conversionVariance,
        },
        createdAt: new Date(),
      });
    }
  }

  return actions;
}

// ============================================================================
// DAILY SUMMARY
// ============================================================================

/**
 * Get daily operations summary for dashboard
 */
export async function getDailySummary() {
  const [metrics, actions] = await Promise.all([
    getStoreMetrics(),
    generateAllActions(),
  ]);

  // Count actions by priority
  const urgentActions = actions.filter(a => a.priority === "urgent").length;
  const highActions = actions.filter(a => a.priority === "high").length;
  const mediumActions = actions.filter(a => a.priority === "medium").length;
  const lowActions = actions.filter(a => a.priority === "low").length;

  // Calculate daily status
  const revenueGrowth = metrics.yesterdayRevenue > 0
    ? ((metrics.todayRevenue - metrics.yesterdayRevenue) / metrics.yesterdayRevenue) * 100
    : 0;

  return {
    metrics,
    actions: {
      total: actions.length,
      urgent: urgentActions,
      high: highActions,
      medium: mediumActions,
      low: lowActions,
      items: actions.slice(0, 10), // Top 10 actions
    },
    status: {
      revenue: {
        today: metrics.todayRevenue,
        yesterday: metrics.yesterdayRevenue,
        growth: Math.round(revenueGrowth * 10) / 10,
        status: revenueGrowth >= 10 ? "good" : revenueGrowth >= -5 ? "neutral" : "bad",
      },
      inventory: {
        lowStock: metrics.lowStockCount,
        expiring: metrics.expiringSoonCount,
        status: metrics.lowStockCount === 0 && metrics.expiringSoonCount === 0 ? "good" :
               metrics.lowStockCount <= 3 && metrics.expiringSoonCount <= 3 ? "neutral" : "bad",
      },
    },
  };
}
