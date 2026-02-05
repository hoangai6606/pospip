import { useAuth } from "@/contexts/AuthContext";
import { LogOut, Shield, Home } from "lucide-react";
import { useLocation } from "wouter";
import { cn } from "@/lib/utils";

interface Props {
  children: React.ReactNode;
}

export function SuperAdminLayout({ children }: Props) {
  const { user, logout } = useAuth();
  const [location, setLocation] = useLocation();

  const handleLogout = () => {
    logout();
    setLocation("/login");
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow-sm border-b sticky top-0 z-50">
        <div className="flex items-center justify-between px-6 py-3">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setLocation("/super-admin")}
              className="flex items-center gap-3 hover:bg-gray-50 p-2 rounded-md transition-colors"
            >
              <Shield className="w-8 h-8 text-teal-600" />
              <div>
                <h1 className="text-lg font-bold text-gray-800">PosPip Super Admin</h1>
                <p className="text-xs text-gray-500">Quản trị hệ thống</p>
              </div>
            </button>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setLocation("/super-admin")}
              className={cn(
                "flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors",
                location === "/super-admin"
                  ? "bg-blue-50 text-teal-600"
                  : "text-gray-600 hover:bg-gray-100"
              )}
            >
              <Home className="w-4 h-4" />
              Trang chủ
            </button>
            <div className="text-sm text-gray-600 border-l pl-4">
              <span className="font-medium">{user?.name || user?.username}</span>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-md transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Đăng xuất
            </button>
          </div>
        </div>
      </header>
      {/* Main content */}
      <main className="p-6">{children}</main>
    </div>
  );
}
