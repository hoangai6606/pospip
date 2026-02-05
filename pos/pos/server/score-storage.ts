import { db, sqlClient } from "./db/db";
import { productScores, productScoreHistory, productScoreCounter } from "./db/schema";
import { eq, sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { calculateAllProductScores, type ScoreResult } from "./scoring-engine";

/**
 * Score Storage Module
 * Handles storing and retrieving product scores from database
 */

/**
 * Store or update product score
 * If score exists, update it; otherwise insert new record
 */
export async function storeProductScore(score: ScoreResult): Promise<void> {
  const now = new Date();

  // Check if score exists for this product
  const existing = await db
    .select()
    .from(productScores)
    .where(eq(productScores.productId, score.productId))
    .limit(1);

  if (existing.length > 0) {
    // Update existing score
    await db
      .update(productScores)
      .set({
        totalScore: Math.round(score.totalScore * 10), // Store as integer (0-100)
        classification: score.classification,
        stockStatusScore: Math.round(score.scores.stockStatusScore * 10),
        turnoverScore: Math.round(score.scores.turnoverScore * 10),
        repurchaseRateScore: Math.round(score.scores.repurchaseRateScore * 10),
        expiryWarningScore: Math.round(score.scores.expiryWarningScore * 10),
        profitMarginScore: Math.round(score.scores.profitMarginScore * 10),
        priceStabilityScore: Math.round(score.scores.priceStabilityScore * 10),
        marketTrendScore: Math.round(score.scores.marketTrendScore * 10),
        stockStatusRaw: score.rawValues.stockStatusRaw !== null
          ? Math.round(score.rawValues.stockStatusRaw * 100)
          : null,
        turnoverRaw: score.rawValues.turnoverRaw !== null
          ? Math.round(score.rawValues.turnoverRaw * 100)
          : null,
        repurchaseRateRaw: score.rawValues.repurchaseRateRaw !== null
          ? Math.round(score.rawValues.repurchaseRateRaw * 100)
          : null,
        expiryWarningRaw: score.rawValues.expiryWarningRaw,
        profitMarginRaw: score.rawValues.profitMarginRaw !== null
          ? Math.round(score.rawValues.profitMarginRaw * 100)
          : null,
        priceStabilityRaw: score.rawValues.priceStabilityRaw !== null
          ? Math.round(score.rawValues.priceStabilityRaw * 100)
          : null,
        marketTrendRaw: score.rawValues.marketTrendRaw !== null
          ? Math.round(score.rawValues.marketTrendRaw * 100)
          : null,
        recommendation: score.recommendation,
        recommendationReason: score.recommendationReason,
        updatedAt: now,
      })
      .where(eq(productScores.id, existing[0].id));
  } else {
    // Insert new score
    await db.insert(productScores).values({
      id: randomUUID(),
      productId: score.productId,
      totalScore: Math.round(score.totalScore * 10),
      classification: score.classification,
      stockStatusScore: Math.round(score.scores.stockStatusScore * 10),
      turnoverScore: Math.round(score.scores.turnoverScore * 10),
      repurchaseRateScore: Math.round(score.scores.repurchaseRateScore * 10),
      expiryWarningScore: Math.round(score.scores.expiryWarningScore * 10),
      profitMarginScore: Math.round(score.scores.profitMarginScore * 10),
      priceStabilityScore: Math.round(score.scores.priceStabilityScore * 10),
      marketTrendScore: Math.round(score.scores.marketTrendScore * 10),
      stockStatusRaw: score.rawValues.stockStatusRaw !== null
        ? Math.round(score.rawValues.stockStatusRaw * 100)
        : null,
      turnoverRaw: score.rawValues.turnoverRaw !== null
        ? Math.round(score.rawValues.turnoverRaw * 100)
        : null,
      repurchaseRateRaw: score.rawValues.repurchaseRateRaw !== null
        ? Math.round(score.rawValues.repurchaseRateRaw * 100)
        : null,
      expiryWarningRaw: score.rawValues.expiryWarningRaw,
      profitMarginRaw: score.rawValues.profitMarginRaw !== null
        ? Math.round(score.rawValues.profitMarginRaw * 100)
        : null,
      priceStabilityRaw: score.rawValues.priceStabilityRaw !== null
        ? Math.round(score.rawValues.priceStabilityRaw * 100)
        : null,
      marketTrendRaw: score.rawValues.marketTrendRaw !== null
        ? Math.round(score.rawValues.marketTrendRaw * 100)
        : null,
      recommendation: score.recommendation,
      recommendationReason: score.recommendationReason,
      calculatedAt: now,
      updatedAt: now,
    });
  }
}

/**
 * Store history record for a score
 * This tracks score changes over time for analytics
 */
export async function storeScoreHistory(score: ScoreResult): Promise<void> {
  await db.insert(productScoreHistory).values({
    id: randomUUID(),
    productId: score.productId,
    totalScore: Math.round(score.totalScore * 10),
    classification: score.classification,
    recommendation: score.recommendation,
    recordedAt: new Date(),
  });
}

/**
 * Run full scoring calculation and storage
 * Calculates scores for all products and stores them
 */
export async function runScoringJob(): Promise<{
  success: number;
  failed: number;
  duration: number;
}> {
  const startTime = Date.now();

  console.log("[SCORING] Starting scoring job...");

  const scores = await calculateAllProductScores();
  let success = 0;
  let failed = 0;

  for (const score of scores) {
    try {
      await storeProductScore(score);
      await storeScoreHistory(score);
      success++;
    } catch (error) {
      console.error(`[ERROR] Failed to store score for product ${score.productId}:`, error);
      failed++;
    }
  }

  // Update counter
  const existingCounter = await db.select().from(productScoreCounter).limit(1);
  if (existingCounter.length === 0) {
    await db.insert(productScoreCounter).values({
      id: 1,
      counter: 1,
      lastCalculatedAt: new Date()
    });
  } else {
    await db.update(productScoreCounter)
      .set({
        counter: sql`counter + 1`,
        lastCalculatedAt: new Date()
      })
      .where(eq(productScoreCounter.id, 1));
  }

  const duration = Date.now() - startTime;
  console.log(`[SCORING] Job completed: ${success} succeeded, ${failed} failed in ${duration}ms`);

  return { success, failed, duration };
}

/**
 * Get product score for a single product
 */
export async function getProductScore(productId: string): Promise<ScoreResult | null> {
  const result = await sqlClient`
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
      ps.stock_status_raw,
      ps.turnover_raw,
      ps.repurchase_rate_raw,
      ps.expiry_warning_raw,
      ps.profit_margin_raw,
      ps.price_stability_raw,
      ps.market_trend_raw,
      ps.recommendation,
      ps.recommendation_reason,
      ps.calculated_at,
      ps.updated_at
    FROM product_scores ps
    WHERE ps.product_id = ${productId}
  `;

  if (!result.length) {
    return null;
  }

  const row = result[0];
  return {
    productId: row.product_id,
    totalScore: row.total_score / 10,
    classification: row.classification,
    scores: {
      stockStatusScore: row.stock_status_score / 10,
      turnoverScore: row.turnover_score / 10,
      repurchaseRateScore: row.repurchase_rate_score / 10,
      expiryWarningScore: row.expiry_warning_score / 10,
      profitMarginScore: row.profit_margin_score / 10,
      priceStabilityScore: row.price_stability_score / 10,
      marketTrendScore: row.market_trend_score / 10,
    },
    rawValues: {
      stockStatusRaw: row.stock_status_raw ? row.stock_status_raw / 100 : null,
      turnoverRaw: row.turnover_raw ? row.turnover_raw / 100 : null,
      repurchaseRateRaw: row.repurchase_rate_raw ? row.repurchase_rate_raw / 100 : null,
      expiryWarningRaw: row.expiry_warning_raw,
      profitMarginRaw: row.profit_margin_raw ? row.profit_margin_raw / 100 : null,
      priceStabilityRaw: row.price_stability_raw ? row.price_stability_raw / 100 : null,
      marketTrendRaw: row.market_trend_raw ? row.market_trend_raw / 100 : null,
    },
    recommendation: row.recommendation,
    recommendationReason: row.recommendation_reason,
  };
}

/**
 * Get score history for a product
 */
export async function getProductScoreHistory(
  productId: string,
  limit: number = 30
): Promise<Array<{
  id: string;
  productId: string;
  totalScore: number;
  classification: string;
  recommendation: string | null;
  recordedAt: Date;
}>> {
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

  return result.map((row: any) => ({
    id: row.id,
    productId: row.product_id,
    totalScore: row.total_score / 10,
    classification: row.classification,
    recommendation: row.recommendation,
    recordedAt: row.recorded_at,
  }));
}
