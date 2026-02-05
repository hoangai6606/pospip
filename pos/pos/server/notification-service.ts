/**
 * Notification Service
 * Centralized service for creating and managing notifications
 */

import { db } from "./db/db";
import { notifications, notificationCounter, tenants, users } from "./db/schema";
import { eq, and, desc, isNull, sql } from "drizzle-orm";

export type NotificationType =
  | "campaign_milestone"
  | "action_urgent"
  | "campaign_ending"
  | "budget_warning"
  | "stock_alert"
  | "expiry_alert"
  | "daily_summary";

interface CreateNotificationParams {
  tenantId: string;
  userId?: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  metadata?: any;
}

/**
 * Generate sequential notification ID (NOTIF-xxx)
 */
async function generateNotificationId(): Promise<string> {
  const result = await db
    .update(notificationCounter)
    .set({ counter: sql`${notificationCounter.counter} + 1` })
    .returning({ counter: notificationCounter.counter });

  if (result.length === 0) {
    // Initialize counter if not exists
    await db.insert(notificationCounter).values({ id: 1, counter: 1 });
    return "NOTIF-001";
  }

  const counter = result[0].counter;
  return `NOTIF-${String(counter).padStart(3, "0")}`;
}

/**
 * Create a new notification
 */
export async function createNotification(params: CreateNotificationParams): Promise<string> {
  const id = await generateNotificationId();

  await db.insert(notifications).values({
    id,
    userId: params.userId || null,
    tenantId: params.tenantId,
    type: params.type,
    title: params.title,
    message: params.message,
    link: params.link || null,
    metadata: params.metadata || null,
    read: false,
  });

  return id;
}

/**
 * Notify users in a tenant (broadcast)
 */
export async function notifyTenant(params: {
  tenantId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  metadata?: any;
}): Promise<string> {
  return createNotification({
    tenantId: params.tenantId,
    userId: undefined, // undefined = broadcast to all users
    type: params.type,
    title: params.title,
    message: params.message,
    link: params.link,
    metadata: params.metadata,
  });
}

/**
 * Notify a specific user
 */
export async function notifyUser(params: {
  tenantId: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  metadata?: any;
}): Promise<string> {
  return createNotification({
    tenantId: params.tenantId,
    userId: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
    link: params.link,
    metadata: params.metadata,
  });
}

// ==================== Specific Notification Helpers ====================

/**
 * Notify about campaign milestone (50%, 80%, 100% of target)
 */
export async function notifyCampaignMilestone(params: {
  tenantId: string;
  campaignId: string;
  campaignName: string;
  milestone: string; // e.g., "50%", "80%", "100%"
  metric?: "revenue" | "orders";
}): Promise<string> {
  return notifyTenant({
    tenantId: params.tenantId,
    type: "campaign_milestone",
    title: `Chiến dịch ${params.campaignName} đã đạt ${params.milestone}`,
    message: `Chúc mừng! Chiến dịch "${params.campaignName}" đã đạt ${params.milestone} mục tiêu${params.metric ? ` ${params.metric}` : ""}.`,
    link: `/campaigns`,
    metadata: { campaignId: params.campaignId, milestone: params.milestone },
  });
}

/**
 * Notify about urgent action
 */
export async function notifyUrgentAction(params: {
  tenantId: string;
  userId?: string;
  actionId: string;
  actionTitle: string;
  campaignName?: string;
}): Promise<string> {
  const message = params.campaignName
    ? `Hành động khẩn cấp cho chiến dịch "${params.campaignName}": ${params.actionTitle}`
    : `Hành động khẩn cấp: ${params.actionTitle}`;

  return createNotification({
    tenantId: params.tenantId,
    userId: params.userId,
    type: "action_urgent",
    title: "Hành động khẩn cấp",
    message,
    link: "/daily-operations",
    metadata: { actionId: params.actionId },
  });
}

/**
 * Notify about campaign ending soon
 */
export async function notifyCampaignEnding(params: {
  tenantId: string;
  campaignId: string;
  campaignName: string;
  daysLeft: number;
  endDate: Date;
}): Promise<string> {
  return notifyTenant({
    tenantId: params.tenantId,
    type: "campaign_ending",
    title: `Chiến dịch sắp kết thúc: ${params.campaignName}`,
    message: `Chiến dịch "${params.campaignName}" sẽ kết thúc sau ${params.daysLeft} ngày (${params.endDate.toLocaleDateString("vi-VN")}). Hãy kiểm tra tiến độ!`,
    link: `/campaigns`,
    metadata: { campaignId: params.campaignId, daysLeft: params.daysLeft },
  });
}

/**
 * Notify about budget warning
 */
export async function notifyBudgetWarning(params: {
  tenantId: string;
  campaignId: string;
  campaignName: string;
  spentPercent: number;
  budgetUsed?: number;
  budgetTotal?: number;
}): Promise<string> {
  const budgetInfo =
    params.budgetUsed && params.budgetTotal
      ? ` (Đã tiêu ${new Intl.NumberFormat("vi-VN").format(params.budgetUsed)} / ${new Intl.NumberFormat("vi-VN").format(params.budgetTotal)} đ)`
      : "";

  return notifyTenant({
    tenantId: params.tenantId,
    type: "budget_warning",
    title: `Cảnh báo ngân sách: ${params.campaignName}`,
    message: `Chiến dịch "${params.campaignName}" đã sử dụng ${params.spentPercent}% ngân sách${budgetInfo}.`,
    link: `/campaigns`,
    metadata: {
      campaignId: params.campaignId,
      spentPercent: params.spentPercent,
    },
  });
}

/**
 * Notify about low stock
 */
export async function notifyStockAlert(params: {
  tenantId: string;
  productId: string;
  productName: string;
  currentStock: number;
  stockWarning: number;
  storeId?: string;
  storeName?: string;
}): Promise<string> {
  const storeContext = params.storeName ? ` tại ${params.storeName}` : "";

  return notifyTenant({
    tenantId: params.tenantId,
    type: "stock_alert",
    title: `Cảnh báo tồn kho: ${params.productName}`,
    message: `Sản phẩm "${params.productName}"${storeContext} có tồn kho thấp (${params.currentStock} / ${params.stockWarning}).`,
    link: "/products",
    metadata: {
      productId: params.productId,
      currentStock: params.currentStock,
      stockWarning: params.stockWarning,
      storeId: params.storeId,
    },
  });
}

/**
 * Notify about products expiring soon
 */
export async function notifyExpiryAlert(params: {
  tenantId: string;
  productId: string;
  productName: string;
  daysToExpiry: number;
  expiryDate: Date;
  quantity?: number;
  lotNumber?: string;
}): Promise<string> {
  const lotInfo = params.lotNumber ? ` (Lô: ${params.lotNumber})` : "";
  const quantityInfo = params.quantity ? ` - Số lượng: ${params.quantity}` : "";

  return notifyTenant({
    tenantId: params.tenantId,
    type: "expiry_alert",
    title: `Cảnh báo hạn sử dụng: ${params.productName}`,
    message: `Sản phẩm "${params.productName}"${lotInfo} sẽ hết hạn sau ${params.daysToExpiry} ngày (${params.expiryDate.toLocaleDateString("vi-VN")}).${quantityInfo}`,
    link: "/report-expiring",
    metadata: {
      productId: params.productId,
      daysToExpiry: params.daysToExpiry,
      expiryDate: params.expiryDate.toISOString(),
    },
  });
}

/**
 * Send daily summary notification
 */
export async function notifyDailySummary(params: {
  tenantId: string;
  userId: string;
  date: Date;
  metrics: {
    revenue: number;
    orders: number;
    lowStockCount: number;
    expiringSoonCount: number;
  };
}): Promise<string> {
  const formattedDate = params.date.toLocaleDateString("vi-VN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return notifyUser({
    tenantId: params.tenantId,
    userId: params.userId,
    type: "daily_summary",
    title: `Tóm tắt hoạt động - ${formattedDate}`,
    message: `Doanh thu: ${new Intl.NumberFormat("vi-VN").format(params.metrics.revenue)} đ | Đơn hàng: ${params.metrics.orders} | Tồn kho thấp: ${params.metrics.lowStockCount} | Sắp hết hạn: ${params.metrics.expiringSoonCount}`,
    link: "/daily-report",
    metadata: { date: params.date.toISOString(), ...params.metrics },
  });
}

/**
 * Get notifications for a user
 */
export async function getUserNotifications(params: {
  tenantId: string;
  userId: string;
  limit?: number;
  includeRead?: boolean;
}): Promise<any[]> {
  const query = db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.tenantId, params.tenantId),
        sql`(${notifications.userId} = ${params.userId} OR ${notifications.userId} IS NULL)`
      )
    )
    .orderBy(desc(notifications.createdAt))
    .limit(params.limit || 50);

  if (!params.includeRead) {
    return await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.tenantId, params.tenantId),
          sql`(${notifications.userId} = ${params.userId} OR ${notifications.userId} IS NULL)`,
          eq(notifications.read, false)
        )
      )
      .orderBy(desc(notifications.createdAt))
      .limit(params.limit || 50);
  }

  return query;
}

/**
 * Get unread count for a user
 */
export async function getUnreadCount(params: {
  tenantId: string;
  userId: string;
}): Promise<number> {
  const result = await db
    .select({ count: sql<number>`COUNT(*)::int` })
    .from(notifications)
    .where(
      and(
        eq(notifications.tenantId, params.tenantId),
        sql`(${notifications.userId} = ${params.userId} OR ${notifications.userId} IS NULL)`,
        eq(notifications.read, false)
      )
    );

  return result[0]?.count || 0;
}

/**
 * Mark notification as read
 */
export async function markAsRead(notificationId: string): Promise<boolean> {
  const result = await db
    .update(notifications)
    .set({ read: true })
    .where(eq(notifications.id, notificationId))
    .returning();

  return result.length > 0;
}

/**
 * Mark all notifications as read for a user
 */
export async function markAllAsRead(params: {
  tenantId: string;
  userId: string;
}): Promise<number> {
  const result = await db
    .update(notifications)
    .set({ read: true })
    .where(
      and(
        eq(notifications.tenantId, params.tenantId),
        sql`(${notifications.userId} = ${params.userId} OR ${notifications.userId} IS NULL)`,
        eq(notifications.read, false)
      )
    )
    .returning();

  return result.length;
}

/**
 * Delete a notification
 */
export async function deleteNotification(notificationId: string): Promise<boolean> {
  const result = await db
    .delete(notifications)
    .where(eq(notifications.id, notificationId))
    .returning();

  return result.length > 0;
}
