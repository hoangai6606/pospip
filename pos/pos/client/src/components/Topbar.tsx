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
    <div className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 md:px-6 lg:px-8 shadow-sm border-l-4 border-l-teal-500 relative">
      {/* Subtle gradient accent line */}
      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-navy-600 via-teal-500 to-transparent opacity-20" />

      {/* Left - Mobile Menu Button + Page Title */}
      <div className="flex items-center gap-3">
        {/* Mobile: Hamburger menu button */}
        {onMenuClick && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onMenuClick}
            className="md:hidden p-2 hover:bg-slate-100"
            aria-label="Toggle menu"
          >
            <Menu className="w-5 h-5" />
          </Button>
        )}
        <h1 className="text-lg md:text-xl font-semibold text-navy-600" data-testid="text-page-title">
          {pageName}
        </h1>
      </div>

      {/* Right - User Info */}
      <div className="flex items-center gap-2 md:gap-4">
        <div className="hidden sm:flex items-center gap-2 px-3 md:px-4 py-2 rounded-lg bg-gradient-to-r from-navy-50 to-teal-50 border border-navy-100 shadow-sm hover:shadow-md transition-shadow duration-200">
          <User className="w-4 h-4 text-teal-600" />
          <span className="text-xs md:text-sm font-medium text-navy-700 truncate" data-testid="text-username">
            {user?.name || "Người dùng"}
          </span>
        </div>
        {/* Mobile: User icon only */}
        <div className="sm:hidden p-2 rounded-lg bg-gradient-to-r from-navy-50 to-teal-50 border border-navy-100">
          <User className="w-4 h-4 text-teal-600" />
        </div>
      </div>
    </div>
  );
}
