import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  FileText,
  LogOut,
  Users,
  Activity,
  TrendingUp,
  ClipboardCheck,
  Calendar,
  Download,
  DollarSign,
  Star,
  Lightbulb,
  Target,
  Building2,
  Shield,
  Trophy,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StoreSelector } from "@/components/StoreSelector";

interface MenuItem {
  href: string;
  label: string;
  icon: any;
  adminOnly?: boolean;
  multiStoreOnly?: boolean;
  superAdminOnly?: boolean;
}

const menuItems: MenuItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, adminOnly: false },
  { href: "/products", label: "Sản phẩm", icon: Package, adminOnly: false },
  { href: "/pos", label: "Bán hàng", icon: ShoppingCart, adminOnly: false },
  { href: "/orders", label: "Đơn hàng", icon: FileText, adminOnly: false },
  { href: "/debts", label: "Công nợ", icon: DollarSign, adminOnly: false },
  { href: "/import-receipt", label: "Nhập hàng", icon: Download, adminOnly: false },
  { href: "/stock-check", label: "Kiểm hàng", icon: ClipboardCheck, adminOnly: false },
  { href: "/reports", label: "Báo cáo hoạt động", icon: Activity, adminOnly: false },
  { href: "/business-report", label: "Báo cáo kinh doanh", icon: TrendingUp, adminOnly: false },
  { href: "/daily-report", label: "Báo cáo theo ngày", icon: Calendar, adminOnly: false },
  { href: "/product-scores", label: "Chiến lược bán hàng", icon: Star, adminOnly: false },
  { href: "/daily-operations", label: "Chiến lược kinh doanh", icon: Target, adminOnly: false },
  { href: "/campaigns", label: "Quản lý chiến dịch", icon: Trophy, adminOnly: false },
  { href: "/stores", label: "Quản lý cửa hàng", icon: Building2, adminOnly: true, multiStoreOnly: true },
  { href: "/accounts", label: "Tài khoản", icon: Users, adminOnly: true },
  { href: "/super-admin", label: "Quản trị viên", icon: Shield, superAdminOnly: true },
];

interface SidebarProps {
  mobile?: boolean;
  onClose?: () => void;
}

export default function Sidebar({ mobile = false, onClose }: SidebarProps) {
  const [location, setLocation] = useLocation();
  const { logout, isAdmin, tenantType, isSuperAdmin } = useAuth();

  const handleLogout = () => {
    logout();
    setLocation("/login");
  };

  const handleMenuClick = (href: string) => {
    setLocation(href);
    if (mobile && onClose) {
      onClose();
    }
  };

  // Filter menu items based on user role and tenant type
  const visibleMenuItems = menuItems.filter(item => {
    if (item.superAdminOnly && !isSuperAdmin) return false;
    if (item.adminOnly && !isAdmin && !isSuperAdmin) return false;
    if (item.multiStoreOnly && tenantType !== "multi_store") return false;
    return true;
  });

  return (
    <div className={cn(
      "w-72 bg-white text-gray-700 flex flex-col h-screen border-r border-gray-200",
      mobile && "w-full h-full"
    )}>
      {/* Mobile: Close button */}
      {mobile && (
        <div className="flex justify-end p-4 border-b border-gray-200">
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="text-gray-500 hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </Button>
        </div>
      )}

      {/* Logo - ẩn trên mobile */}
      {!mobile && (
        <div className="p-6 border-b border-gray-200">
          <div className="flex flex-col items-center">
            <img src="/logo.png" alt="PosPip Logo" className="h-20 object-contain" />
            <p className="mt-3 text-sm font-semibold text-gray-900">PosPip POS</p>
            <p className="text-xs text-gray-500 mt-0.5">Hệ thống bán hàng</p>
          </div>
        </div>
      )}

      {/* Store Selector - Only for multi-store tenants */}
      <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/50">
        <StoreSelector />
      </div>

      {/* Menu Items */}
      <nav className="flex-1 py-4 px-3 space-y-0.5 overflow-y-auto scrollbar-gray">
        {visibleMenuItems.map((item) => {
          const Icon = item.icon;
          const isActive = location === item.href;

          return (
            <button
              key={item.href}
              onClick={() => handleMenuClick(item.href)}
              data-testid={`link-${item.label.toLowerCase()}`}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 relative group",
                isActive
                  ? "bg-indigo-50 text-indigo-600 font-semibold"
                  : "text-gray-600 hover:bg-gray-50"
              )}
            >
              {/* Active indicator bar */}
              {isActive && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-indigo-500 rounded-r-full" />
              )}
              <Icon className={cn(
                "w-5 h-5 transition-colors duration-150",
                isActive ? "text-indigo-500" : "text-gray-400 group-hover:text-gray-600"
              )} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Logout Button */}
      <div className="p-4 border-t border-gray-200">
        <Button
          onClick={handleLogout}
          variant="ghost"
          className="w-full flex items-center justify-center gap-2 text-gray-600 hover:text-red-600 hover:bg-red-50 transition-all duration-150"
          data-testid="button-logout"
        >
          <LogOut className="w-4 h-4" />
          Đăng xuất
        </Button>
      </div>
    </div>
  );
}
