/**
 * Notification Routes
 * API endpoints for managing notifications
 */

import { Router } from "express";
import { db } from "../db/db";
import { notifications } from "../db/schema";
import { eq, and, desc, sql } from "drizzle-orm";
import {
  getUserNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
} from "../notification-service";

const router = Router();

/**
 * GET /api/notifications
 * Get notifications for the current user
 * Query params:
 * - includeRead: boolean (default: false) - include read notifications
 * - limit: number (default: 20)
 */
router.get("/", async (req, res) => {
  try {
    const session = (req as any).session;
    if (!session?.userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const user = session.user;
    if (!user?.tenantId) {
      return res.status(400).json({ message: "Invalid user" });
    }

    const includeRead = req.query.includeRead === "true";
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 20;

    const notifications = await getUserNotifications({
      tenantId: user.tenantId,
      userId: user.id,
      limit,
      includeRead,
    });

    res.json({ notifications });
  } catch (error) {
    console.error("Error fetching notifications:", error);
    res.status(500).json({ message: "Failed to fetch notifications" });
  }
});

/**
 * GET /api/notifications/unread-count
 * Get unread count for the current user
 */
router.get("/unread-count", async (req, res) => {
  try {
    const session = (req as any).session;
    if (!session?.userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const user = session.user;
    if (!user?.tenantId) {
      return res.status(400).json({ message: "Invalid user" });
    }

    const count = await getUnreadCount({
      tenantId: user.tenantId,
      userId: user.id,
    });

    res.json({ count });
  } catch (error) {
    console.error("Error fetching unread count:", error);
    res.status(500).json({ message: "Failed to fetch unread count" });
  }
});

/**
 * PATCH /api/notifications/:id/read
 * Mark a notification as read
 */
router.patch("/:id/read", async (req, res) => {
  try {
    const session = (req as any).session;
    if (!session?.userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { id } = req.params;
    const success = await markAsRead(id);

    if (!success) {
      return res.status(404).json({ message: "Notification not found" });
    }

    res.json({ success: true });
  } catch (error) {
    console.error("Error marking notification as read:", error);
    res.status(500).json({ message: "Failed to mark notification as read" });
  }
});

/**
 * POST /api/notifications/mark-all-read
 * Mark all notifications as read for the current user
 */
router.post("/mark-all-read", async (req, res) => {
  try {
    const session = (req as any).session;
    if (!session?.userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const user = session.user;
    if (!user?.tenantId) {
      return res.status(400).json({ message: "Invalid user" });
    }

    const count = await markAllAsRead({
      tenantId: user.tenantId,
      userId: user.id,
    });

    res.json({ success: true, marked: count });
  } catch (error) {
    console.error("Error marking all as read:", error);
    res.status(500).json({ message: "Failed to mark all as read" });
  }
});

/**
 * DELETE /api/notifications/:id
 * Delete a notification
 */
router.delete("/:id", async (req, res) => {
  try {
    const session = (req as any).session;
    if (!session?.userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { id } = req.params;
    const success = await deleteNotification(id);

    if (!success) {
      return res.status(404).json({ message: "Notification not found" });
    }

    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting notification:", error);
    res.status(500).json({ message: "Failed to delete notification" });
  }
});

export default router;
