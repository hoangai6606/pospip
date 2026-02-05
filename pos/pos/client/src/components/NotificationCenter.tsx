/**
 * Notification Center Component
 * Dropdown panel displaying notifications
 */

import React, { useEffect } from "react";
import { useNavigate } from "wouter";
import {
  Target,
  AlertCircle,
  Clock,
  DollarSign,
  Package,
  AlertTriangle,
  Calendar,
  Check,
  Trash2,
  X,
  Bell,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { NOTIFICATION_TYPE_LABELS } from "@shared/schema";
import { useNotifications } from "@/contexts/NotificationContext";
import { cn } from "@/lib/utils";

const ICONS = {
  Target,
  AlertCircle,
  Clock,
  DollarSign,
  Package,
  AlertTriangle,
  Calendar,
};

interface NotificationCenterProps {
  onClose: () => void;
}

export function NotificationCenter({ onClose }: NotificationCenterProps) {
  const {
    notifications,
    unreadCount,
    loading,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  } = useNotifications();
  const navigate = useNavigate();

  // Fetch notifications when opened
  useEffect(() => {
    fetchNotifications(true);
  }, [fetchNotifications]);

  const handleNotificationClick = async (notification: any) => {
    if (!notification.read) {
      await markAsRead(notification.id);
    }
    if (notification.link) {
      navigate(notification.link);
      onClose();
    }
  };

  const handleMarkAllRead = async () => {
    await markAllAsRead();
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await deleteNotification(id);
  };

  const formatTime = (date: Date | string) => {
    const d = new Date(date);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Vừa xong";
    if (diffMins < 60) return `${diffMins} phút trước`;
    if (diffHours < 24) return `${diffHours} giờ trước`;
    if (diffDays < 7) return `${diffDays} ngày trước`;
    return d.toLocaleDateString("vi-VN");
  };

  return (
    <div className="absolute right-0 top-full mt-2 w-96 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 z-50">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold">Thông báo</h3>
          {unreadCount > 0 && (
            <span className="px-2 py-0.5 text-xs font-medium bg-red-100 text-red-600 rounded-full">
              {unreadCount} mới
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={handleMarkAllRead}
            >
              <Check className="w-3 h-3 mr-1" />
              Đã đọc tất cả
            </Button>
          )}
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Notification List */}
      <ScrollArea className="h-80">
        {loading ? (
          <div className="flex items-center justify-center h-40 text-gray-500">
            Đang tải...
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-gray-500">
            <Bell className="w-10 h-10 mb-2 opacity-50" />
            <p>Chưa có thông báo nào</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-gray-700">
            {notifications.map((notification) => {
              const typeConfig = NOTIFICATION_TYPE_LABELS[notification.type] || {
                icon: "Bell",
                color: "gray",
                label: "Thông báo",
              };
              const IconComponent = ICONS[typeConfig.icon as keyof typeof ICONS] || Bell;

              return (
                <div
                  key={notification.id}
                  onClick={() => handleNotificationClick(notification)}
                  className={cn(
                    "flex gap-3 p-4 hover:bg-gray-50 dark:hover:bg-gray-750 cursor-pointer transition-colors relative",
                    !notification.read && "bg-blue-50/50 dark:bg-blue-900/10"
                  )}
                >
                  {!notification.read && (
                    <div className="absolute left-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 bg-blue-500 rounded-full" />
                  )}

                  {/* Icon */}
                  <div
                    className={cn(
                      "flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center",
                      typeConfig.color === "red" && "bg-red-100 text-red-600 dark:bg-red-900/20 dark:text-red-400",
                      typeConfig.color === "orange" && "bg-orange-100 text-orange-600 dark:bg-orange-900/20 dark:text-orange-400",
                      typeConfig.color === "yellow" && "bg-yellow-100 text-yellow-600 dark:bg-yellow-900/20 dark:text-yellow-400",
                      typeConfig.color === "green" && "bg-green-100 text-green-600 dark:bg-green-900/20 dark:text-green-400",
                      typeConfig.color === "blue" && "bg-blue-100 text-teal-600 dark:bg-blue-900/20 dark:text-blue-400",
                      typeConfig.color === "purple" && "bg-purple-100 text-purple-600 dark:bg-purple-900/20 dark:text-purple-400",
                      typeConfig.color === "gray" && "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400"
                    )}
                  >
                    <IconComponent className="w-5 h-5" />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={cn(
                          "text-sm font-medium truncate",
                          !notification.read && "font-semibold"
                        )}
                      >
                        {notification.title}
                      </p>
                      <span className="text-xs text-gray-500 flex-shrink-0">
                        {formatTime(notification.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2 mt-0.5">
                      {notification.message}
                    </p>
                  </div>

                  {/* Delete button */}
                  <button
                    onClick={(e) => handleDelete(e, notification.id)}
                    className="flex-shrink-0 p-1 opacity-0 group-hover:opacity-100 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-gray-400" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </ScrollArea>

      {/* Footer */}
      {notifications.length > 0 && (
        <div className="px-4 py-2 border-t border-gray-200 dark:border-gray-700 text-center">
          <button
            onClick={() => {
              fetchNotifications(true);
            }}
            className="text-sm text-teal-600 hover:text-teal-700 dark:text-blue-400"
          >
            Xem tất cả thông báo
          </button>
        </div>
      )}
    </div>
  );
}
