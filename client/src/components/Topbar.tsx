import { useAuth } from "@/contexts/AuthContext";
import { useLocation } from "wouter";
import { User, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";

const pageNames: Record<string, string> = {
  "/": "Dashboard",
  "/products": "Quản lý Sản phẩm",
  "/inventory": "Quản lý Tồn kho",
  "/pos": "Bán hàng PosPip",
  "/orders": "Danh sách Đơn hàng",
  "/accounts": "Quản lý Tài khoản",
};

interface TopbarProps {
  onMenuClick?: () => void;
}

export default function Topbar({ onMenuClick }: TopbarProps) {
  const [location] = useLocation();
  const { user } = useAuth();

  const pageName = pageNames[location] || "Trang không tìm thấy";

  return (
    <div className="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-4 md:px-6 shadow-sm">
      {/* Left - Mobile Menu Button + Page Title */}
      <div className="flex items-center gap-3">
        {/* Mobile: Hamburger menu button */}
        {onMenuClick && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onMenuClick}
            className="md:hidden hover:bg-gray-100"
            aria-label="Toggle menu"
          >
            <Menu className="w-5 h-5" />
          </Button>
        )}
        <h1 className="text-base md:text-lg font-semibold text-gray-900" data-testid="text-page-title">
          {pageName}
        </h1>
      </div>

      {/* Right - User Info */}
      <div className="flex items-center gap-2 md:gap-4">
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-50 border border-gray-200">
          <User className="w-4 h-4 text-indigo-500" />
          <span className="text-sm font-medium text-gray-700 truncate" data-testid="text-username">
            {user?.name || "Người dùng"}
          </span>
        </div>
        {/* Mobile: User icon only */}
        <div className="sm:hidden p-2 rounded-lg bg-gray-50 border border-gray-200">
          <User className="w-4 h-4 text-indigo-500" />
        </div>
      </div>
    </div>
  );
}
