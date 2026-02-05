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
      "w-64 bg-navy-600 text-white flex flex-col h-screen border-r border-teal-500/20 shadow-xl",
      mobile && "w-full h-full"
    )}>
      {/* Mobile: Close button */}
      {mobile && (
        <div className="flex justify-end p-4 border-b border-teal-500/20">
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="text-white hover:bg-navy-500"
          >
            <X className="w-5 h-5" />
          </Button>
        </div>
      )}

      {/* Logo - ẩn trên mobile */}
      {!mobile && (
        <div className="p-6 border-b border-teal-500/20 relative overflow-hidden">
          {/* Subtle gradient background */}
          <div className="absolute inset-0 bg-gradient-to-br from-navy-700 via-navy-600 to-navy-800 opacity-50" />
          <div className="relative flex flex-col items-center">
            <img src="/logo.png" alt="PosPip Logo" className="h-28 object-contain drop-shadow-lg" />
            <div className="mt-2 text-teal-300/70 text-xs font-medium tracking-wide">
              v1.1.0
            </div>
          </div>
        </div>
      )}

      {/* Store Selector - Only for multi-store tenants */}
      <div className="px-4 py-3 border-b border-teal-500/15 bg-navy-700/30">
        <StoreSelector />
      </div>

      {/* Menu Items */}
      <nav className="flex-1 py-5 px-3 space-y-1.5 overflow-y-auto scrollbar-navy">
        {visibleMenuItems.map((item) => {
          const Icon = item.icon;
          const isActive = location === item.href;

          return (
            <button
              key={item.href}
              onClick={() => handleMenuClick(item.href)}
              data-testid={`link-${item.label.toLowerCase()}`}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 relative group",
                isActive
                  ? "bg-teal-500 text-white shadow-lg nav-item-active"
                  : "text-slate-300 hover:bg-navy-500 hover:text-white"
              )}
            >
              <Icon className={cn(
                "w-5 h-5 transition-transform duration-200",
                isActive ? "scale-110" : "group-hover:scale-110"
              )} />
              <span className="relative">{item.label}</span>
              {/* Subtle hover glow */}
              {!isActive && (
                <div className="absolute inset-0 rounded-lg bg-teal-500/0 group-hover:bg-teal-500/5 transition-colors duration-200" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Logout Button */}
      <div className="p-4 border-t border-teal-500/20 bg-navy-700/20">
        <Button
          onClick={handleLogout}
          variant="outline"
          className="w-full flex items-center justify-center gap-2 text-red-300 border-red-400/30 hover:bg-red-950/50 hover:border-red-400/50 hover:text-red-200 transition-all duration-200"
          data-testid="button-logout"
        >
          <LogOut className="w-4 h-4" />
          Đăng xuất
        </Button>
      </div>
    </div>
  );
}
