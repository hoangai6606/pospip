/**
 * Notification Bell Component
 * Bell icon with badge showing unread count
 */

import React from "react";
import { Bell } from "lucide-react";
import { cn } from "@/lib/utils";

interface NotificationBellProps {
  unreadCount: number;
  isOpen?: boolean;
  onClick?: () => void;
}

export function NotificationBell({ unreadCount, isOpen, onClick }: NotificationBellProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "relative p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors",
        isOpen && "bg-gray-100 dark:bg-gray-800"
      )}
      aria-label="Notifications"
    >
      <Bell className="w-5 h-5 text-gray-600 dark:text-gray-300" />

      {/* Badge */}
      {unreadCount > 0 && (
        <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-5 h-5 px-1 bg-red-500 text-white text-xs font-bold rounded-full">
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}
    </button>
  );
}
