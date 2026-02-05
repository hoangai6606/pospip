import { sqlClient } from "./db/db";

/**
 * Product Scoring Engine
 * Calculates product scores (0-10) based on 7 criteria
 */

// Configuration constants
export const SCORING_CONFIG = {
  WEIGHTS: {
    STOCK_STATUS: 0.20,
    TURNOVER: 0.20,
    REPURCHASE_RATE: 0.15,
    EXPIRY_WARNING: 0.15,
    PROFIT_MARGIN: 0.15,
    PRICE_STABILITY: 0.10,
    MARKET_TREND: 0.05,
  },

  THRESHOLDS: {
    GREEN_MIN: 8.0,
    YELLOW_MIN: 6.0,
    RED_MIN: 4.0,
  },

  TIME_WINDOWS: {
    TURNOVER_DAYS: 90,       // 3 months for inventory turnover
    MARKET_TREND_DAYS: 30,  // 30 days for trend
    PRICE_STABILITY_DAYS: 90, // 90 days for price stability
  },
};

// Types
export interface ProductScoreInput {
  productId: string;
  currentStock: number;
  stockWarning: number;
  costPrice: number;
  sellPrice: number;
  expiryDate?: Date | null;
  category?: string;
}

export interface ScoreResult {
  productId: string;
  totalScore: number;
  classification: "green" | "yellow" | "red" | "black";
  scores: {
    stockStatusScore: number;
    turnoverScore: number;
    repurchaseRateScore: number;
    expiryWarningScore: number;
    profitMarginScore: number;
    priceStabilityScore: number;
    marketTrendScore: number;
  };
  rawValues: {
    stockStatusRaw: number | null;
    turnoverRaw: number | null;
    repurchaseRateRaw: number | null;
    expiryWarningRaw: number | null;
    profitMarginRaw: number | null;
    priceStabilityRaw: number | null;
    marketTrendRaw: number | null;
  };
  recommendation: string;
  recommendationReason: string;
}

/**
 * Calculate Stock Status Score (20%)
 * Formula: (current_stock / stock_warning) × 10, capped at 10
 * Higher score = better stock health (not overstocked, not understocked)
 */
export async function calculateStockStatusScore(
  currentStock: number,
  stockWarning: number
): Promise<{ score: number; raw: number }> {
  if (stockWarning <= 0) {
    return { score: 5, raw: 0 }; // Neutral score if no warning threshold set
  }

  const ratio = currentStock / stockWarning;

  // Optimal range: 0.8 to 1.5 (not too low, not overstocked)
  let score: number;
  if (ratio >= 0.8 && ratio <= 1.5) {
    // Optimal range
    score = 10;
  } else if (ratio < 0.8) {
    // Understocked - score decreases
    score = Math.max(0, (ratio / 0.8) * 10);
  } else {
    // Overstocked - score decreases
    score = Math.max(0, 10 - ((ratio - 1.5) / 1.5) * 10);
  }

  return { score: Math.round(score * 10) / 10, raw: ratio };
}

/**
 * Calculate Inventory Turnover Score (20%)
 * Formula: (3-month sales / avg stock) × 10, capped at 10
 * Higher score = faster turnover (better sales velocity)
 */
export async function calculateTurnoverScore(
  productId: string
): Promise<{ score: number; raw: number }> {
  const result = await sqlClient`
    SELECT COALESCE(SUM(oi.quantity), 0) as total_sold
    FROM order_items oi
    INNER JOIN orders o ON oi.order_id = o.id
    WHERE oi.product_id = ${productId}
      AND o.status != 'cancelled'
      AND o.created_at >= NOW() - INTERVAL '1 day' * ${SCORING_CONFIG.TIME_WINDOWS.TURNOVER_DAYS}
  `;

  const totalSold = Number(result[0]?.total_sold) || 0;

  // Get average stock (current stock for simplicity)
  const productResult = await sqlClient`
    SELECT current_stock FROM products WHERE id = ${productId}
  `;
  const avgStock = Number(productResult[0]?.current_stock) || 0;

  if (avgStock <= 0) {
    // No stock but sold something = very good turnover
    return { score: totalSold > 0 ? 10 : 0, raw: totalSold };
  }

  const turnover = totalSold / avgStock;

  // Scale: 0 turnover = 0, 4+ turnovers in 3 months = 10
  const score = Math.min(10, (turnover / 4) * 10);

  return { score: Math.round(score * 10) / 10, raw: turnover };
}

/**
 * Calculate Repurchase Rate Score (15%)
 * Formula: (repeat customers / total customers) × 10
 * Higher score = more customers buying again (better loyalty)
 */
export async function calculateRepurchaseRateScore(
  productId: string
): Promise<{ score: number; raw: number }> {
  const result = await sqlClient`
    WITH product_customers AS (
      SELECT DISTINCT
        o.customer_id,
        COUNT(DISTINCT o.id) as order_count
      FROM orders o
      INNER JOIN order_items oi ON o.id = oi.order_id
      WHERE oi.product_id = ${productId}
        AND o.status = 'completed'
        AND o.customer_id IS NOT NULL
      GROUP BY o.customer_id
    )
    SELECT
      COUNT(*) as total_customers,
      SUM(CASE WHEN order_count > 1 THEN 1 ELSE 0 END) as repeat_customers
    FROM product_customers
  `;

  const totalCustomers = Number(result[0]?.total_customers) || 0;
  const repeatCustomers = Number(result[0]?.repeat_customers) || 0;

  if (totalCustomers === 0) {
    return { score: 5, raw: 0 }; // Neutral for new products
  }

  const repurchaseRate = repeatCustomers / totalCustomers;

  // Scale: 0% = 0, 50%+ = 10
  const score = Math.min(10, repurchaseRate * 20);

  return { score: Math.round(score * 10) / 10, raw: repurchaseRate };
}

/**
 * Calculate Expiry Warning Score (15%)
 * Formula: Based on days until expiry
 * Higher score = more days until expiry (safer)
 * Lower score = closer to expiry (urgent action needed)
 */
export async function calculateExpiryWarningScore(
  productId: string,
  productExpiryDate?: Date | null
): Promise<{ score: number; raw: number }> {
  // Get earliest expiry date from lots
  const lotResult = await sqlClient`
    SELECT MIN(expiry_date) as earliest_expiry
    FROM product_lots
    WHERE product_id = ${productId}
      AND quantity > 0
      AND expiry_date IS NOT NULL
  `;

  let expiryDate: Date | null = null;

  if (lotResult[0]?.earliest_expiry) {
    expiryDate = new Date(lotResult[0].earliest_expiry);
  } else if (productExpiryDate) {
    expiryDate = new Date(productExpiryDate);
  }

  if (!expiryDate) {
    return { score: 10, raw: 999 }; // No expiry = best score
  }

  const now = new Date();
  const daysUntilExpiry = Math.floor((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  // Already expired
  if (daysUntilExpiry < 0) {
    return { score: 0, raw: daysUntilExpiry };
  }

  // Score based on days remaining
  // < 7 days = 0, 7-30 days = 3, 30-90 days = 6, > 90 days = 10
  let score: number;
  if (daysUntilExpiry < 7) {
    score = 0;
  } else if (daysUntilExpiry < 30) {
    score = 3;
  } else if (daysUntilExpiry < 90) {
    score = 6;
  } else {
    score = 10;
  }

  return { score: Math.round(score * 10) / 10, raw: daysUntilExpiry };
}

/**
 * Calculate Unit Profit Margin Score (15%)
 * Formula: (profit / cost_price) × 10
 * Higher score = better profit margin
 */
export function calculateProfitMarginScore(
  costPrice: number,
  sellPrice: number
): { score: number; raw: number } {
  if (costPrice <= 0) {
    return { score: 5, raw: 0 }; // Neutral if no cost price
  }

  const profit = sellPrice - costPrice;
  const margin = (profit / costPrice) * 100; // Percentage

  // Scale: 0% margin = 0, 100%+ margin = 10
  const score = Math.min(10, Math.max(0, (margin / 100) * 10));

  return { score: Math.round(score * 10) / 10, raw: margin };
}

/**
 * Calculate Price Stability Score (10%)
 * Measures price changes over 90 days in sales orders
 * Higher score = more stable pricing (better for customer trust)
 */
export async function calculatePriceStabilityScore(
  productId: string,
  currentSellPrice: number
): Promise<{ score: number; raw: number }> {
  const result = await sqlClient`
    SELECT
      COUNT(DISTINCT oi.price) as unique_prices,
      COUNT(*) as total_transactions,
      MIN(oi.price) as min_price,
      MAX(oi.price) as max_price
    FROM order_items oi
    INNER JOIN orders o ON oi.order_id = o.id
    WHERE oi.product_id = ${productId}
      AND o.created_at >= NOW() - INTERVAL '1 day' * ${SCORING_CONFIG.TIME_WINDOWS.PRICE_STABILITY_DAYS}
  `;

  const uniquePrices = Number(result[0]?.unique_prices) || 0;
  const totalPrice = Number(result[0]?.total_transactions) || 0;

  if (totalPrice === 0) {
    return { score: 10, raw: 100 }; // New product, stable
  }

  // Price stability based on variance
  // If all prices same = 100% stable
  const priceVariance = uniquePrices / totalPrice;
  const stability = Math.max(0, (1 - priceVariance) * 100);
  const score = (stability / 100) * 10;

  return { score: Math.round(score * 10) / 10, raw: stability };
}

/**
 * Calculate Market Trend Score (5%)
 * Measures 30-day demand change vs previous 30 days
 * Higher score = increasing demand (positive trend)
 */
export async function calculateMarketTrendScore(
  productId: string
): Promise<{ score: number; raw: number }> {
  const result = await sqlClient`
    WITH time_periods AS (
      SELECT
        SUM(CASE
          WHEN o.created_at >= NOW() - INTERVAL '30 days'
          THEN oi.quantity
          ELSE 0
        END) as recent_qty,
        SUM(CASE
          WHEN o.created_at >= NOW() - INTERVAL '60 days'
          AND o.created_at < NOW() - INTERVAL '30 days'
          THEN oi.quantity
          ELSE 0
        END) as previous_qty
      FROM order_items oi
      INNER JOIN orders o ON oi.order_id = o.id
      WHERE oi.product_id = ${productId}
        AND o.status != 'cancelled'
    )
    SELECT
      COALESCE(recent_qty, 0) as recent_qty,
      COALESCE(previous_qty, 0) as previous_qty
    FROM time_periods
  `;

  const recentQty = Number(result[0]?.recent_qty) || 0;
  const previousQty = Number(result[0]?.previous_qty) || 0;

  if (previousQty === 0) {
    // No previous data
    if (recentQty > 0) {
      return { score: 7, raw: 100 }; // New product with sales = good
    }
    return { score: 5, raw: 0 }; // No sales at all
  }

  const percentChange = ((recentQty - previousQty) / previousQty) * 100;

  // Growth = higher score
  // -50% = 0, 0% = 5, +50% = 10
  const score = Math.min(10, Math.max(0, ((percentChange + 50) / 100) * 10));

  return { score: Math.round(score * 10) / 10, raw: percentChange };
}

/**
 * Generate classification from total score
 */
export function getClassification(
  totalScore: number
): "green" | "yellow" | "red" | "black" {
  if (totalScore >= SCORING_CONFIG.THRESHOLDS.GREEN_MIN) return "green";
  if (totalScore >= SCORING_CONFIG.THRESHOLDS.YELLOW_MIN) return "yellow";
  if (totalScore >= SCORING_CONFIG.THRESHOLDS.RED_MIN) return "red";
  return "black";
}

/**
 * Generate recommendation based on score and conditions
 * Rule-based matrix (no AI)
 */
export function generateRecommendation(
  totalScore: number,
  classification: string,
  currentStock: number,
  stockWarning: number,
  daysUntilExpiry: number | null
): { recommendation: string; reason: string } {
  const isLowStock = currentStock < stockWarning;
  const isExpiringSoon = daysUntilExpiry !== null && daysUntilExpiry < 30;

  switch (classification) {
    case "green":
      if (isLowStock) {
        return {
          recommendation: "reorder",
          reason: "Sản phẩm bán tốt, tồn kho thấp - cần đặt hàng nhập lại"
        };
      }
      return {
        recommendation: "maintain_price",
        reason: "Sản phẩm bán tốt - giữ nguyên giá để tối đa lợi nhuận"
      };

    case "yellow":
      if (isLowStock) {
        return {
          recommendation: "light_promo",
          reason: "Sản phẩm tiềm năng, tồn kho thấp - có thể khuyến mại nhẹ để kích thích"
        };
      }
      return {
        recommendation: "optimize",
        reason: "Sản phẩm tiềm năng - cần tối ưu hóa tiếp thị hoặc điều chỉnh giá"
      };

    case "red":
      if (isExpiringSoon) {
        return {
          recommendation: "clearance",
          reason: "Sản phẩm sắp hết hạn - cần xả hàng ngay lập tức"
        };
      }
      return {
        recommendation: "discount_promo",
        reason: "Sản phẩm gặp vấn đề - cần tạo chương trình khuyến mại giảm giá"
      };

    case "black":
      if (isExpiringSoon) {
        return {
          recommendation: "urgent_clearance",
          reason: "Sản phẩm chết sắp hết hạn - xả khẩn cấp dưới giá vốn"
        };
      }
      return {
        recommendation: "discontinue",
        reason: "Sản phẩm không hiệu quả - cân nhắc ngừng kinh doanh"
      };

    default:
      return {
        recommendation: "review",
        reason: "Cần xem xét lại hiệu quả sản phẩm"
      };
  }
}

/**
 * Calculate complete product score for a single product
 */
export async function calculateProductScore(
  input: ProductScoreInput
): Promise<ScoreResult> {
  const { productId, currentStock, stockWarning, costPrice, sellPrice, expiryDate } = input;

  // Calculate individual scores
  const stockStatus = await calculateStockStatusScore(currentStock, stockWarning);
  const turnover = await calculateTurnoverScore(productId);
  const repurchaseRate = await calculateRepurchaseRateScore(productId);
  const expiryWarning = await calculateExpiryWarningScore(productId, expiryDate);
  const profitMargin = calculateProfitMarginScore(costPrice, sellPrice);
  const priceStability = await calculatePriceStabilityScore(productId, sellPrice);
  const marketTrend = await calculateMarketTrendScore(productId);

  // Calculate weighted total
  const totalScore =
    (stockStatus.score * SCORING_CONFIG.WEIGHTS.STOCK_STATUS) +
    (turnover.score * SCORING_CONFIG.WEIGHTS.TURNOVER) +
    (repurchaseRate.score * SCORING_CONFIG.WEIGHTS.REPURCHASE_RATE) +
    (expiryWarning.score * SCORING_CONFIG.WEIGHTS.EXPIRY_WARNING) +
    (profitMargin.score * SCORING_CONFIG.WEIGHTS.PROFIT_MARGIN) +
    (priceStability.score * SCORING_CONFIG.WEIGHTS.PRICE_STABILITY) +
    (marketTrend.score * SCORING_CONFIG.WEIGHTS.MARKET_TREND);

  const roundedTotalScore = Math.round(totalScore * 10) / 10;
  const classification = getClassification(roundedTotalScore);

  const { recommendation, reason } = generateRecommendation(
    roundedTotalScore,
    classification,
    currentStock,
    stockWarning,
    expiryWarning.raw
  );

  return {
    productId,
    totalScore: roundedTotalScore,
    classification,
    scores: {
      stockStatusScore: stockStatus.score,
      turnoverScore: turnover.score,
      repurchaseRateScore: repurchaseRate.score,
      expiryWarningScore: expiryWarning.score,
      profitMarginScore: profitMargin.score,
      priceStabilityScore: priceStability.score,
      marketTrendScore: marketTrend.score,
    },
    rawValues: {
      stockStatusRaw: stockStatus.raw,
      turnoverRaw: turnover.raw,
      repurchaseRateRaw: repurchaseRate.raw,
      expiryWarningRaw: expiryWarning.raw,
      profitMarginRaw: profitMargin.raw,
      priceStabilityRaw: priceStability.raw,
      marketTrendRaw: marketTrend.raw,
    },
    recommendation,
    recommendationReason: reason,
  };
}

/**
 * Calculate scores for all active products
 */
export async function calculateAllProductScores(): Promise<ScoreResult[]> {
  const productsResult = await sqlClient`
    SELECT id, current_stock, stock_warning, cost_price, sell_price, expiry_date, category
    FROM products
    WHERE status = 'active'
  `;

  const scores: ScoreResult[] = [];

  for (const product of productsResult) {
    try {
      const score = await calculateProductScore({
        productId: product.id,
        currentStock: Number(product.current_stock),
        stockWarning: Number(product.stock_warning),
        costPrice: Number(product.cost_price),
        sellPrice: Number(product.sell_price),
        expiryDate: product.expiry_date ? new Date(product.expiry_date) : null,
        category: product.category,
      });
      scores.push(score);
    } catch (error) {
      console.error(`[ERROR] Failed to calculate score for product ${product.id}:`, error);
    }
  }

  return scores;
}
