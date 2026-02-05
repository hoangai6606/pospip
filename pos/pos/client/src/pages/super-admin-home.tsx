import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Building2, Users, Package, BarChart3, ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";

interface Summary {
  totalTenants: number;
  activeTenants: number;
  suspendedTenants: number;
  singleStoreTenants: number;
  multiStoreTenants: number;
  totalStores: number;
  totalUsers: number;
}

interface CardItem {
  title: string;
  description: string;
  icon: typeof BarChart3;
  href: string;
  color: string;
  statKey?: keyof Summary;
}

const cards: CardItem[] = [
  {
    title: "Dashboard Tổng Quan",
    description: "Xem thống kê toàn hệ thống",
    icon: BarChart3,
    href: "/super-admin/dashboard",
    color: "bg-blue-500",
  },
  {
    title: "Quản lý Tenants",
    description: "Quản lý các khách hàng PosPip",
    icon: Building2,
    href: "/super-admin/tenants",
    color: "bg-purple-500",
  },
  {
    title: "Quản lý Users",
    description: "Quản lý tài khoản Super Admin",
    icon: Users,
    href: "/super-admin/users",
    color: "bg-green-500",
  },
  {
    title: "Quản lý Cửa hàng",
    description: "Xem danh sách tất cả cửa hàng",
    icon: Package,
    href: "/super-admin/stores",
    color: "bg-orange-500",
  },
];

export default function SuperAdminHome() {
  const [, setLocation] = useLocation();
  const { isSuperAdmin } = useAuth();
  const [summary, setSummary] = useState<Summary>({
    totalTenants: 0,
    activeTenants: 0,
    suspendedTenants: 0,
    singleStoreTenants: 0,
    multiStoreTenants: 0,
    totalStores: 0,
    totalUsers: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSuperAdmin) return;
    fetchSummary();
  }, [isSuperAdmin]);

  const fetchSummary = async () => {
    try {
      const res = await fetch("/api/super-admin/summary", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setSummary(data.summary);
      }
    } catch (error) {
      console.error("Error fetching summary:", error);
    } finally {
      setLoading(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <p className="text-red-600 font-semibold">Bạn không có quyền truy cập trang này</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome Section */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-xl p-6 text-white shadow-lg">
        <h1 className="text-2xl font-bold mb-2">Chào mừng đến với PosPip Super Admin</h1>
        <p className="text-blue-100">Quản trị hệ thống từ trung tâm điều khiển</p>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-teal-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm">Tổng Tenants</p>
              <p className="text-2xl font-bold text-gray-800">{loading ? "-" : summary.totalTenants}</p>
            </div>
            <Building2 className="w-8 h-8 text-teal-600 opacity-50" />
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-green-600">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm">Đang hoạt động</p>
              <p className="text-2xl font-bold text-gray-800">{loading ? "-" : summary.activeTenants}</p>
            </div>
            <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center">
              <span className="text-green-600 text-sm font-bold">✓</span>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-orange-600">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm">Tổng cửa hàng</p>
              <p className="text-2xl font-bold text-gray-800">{loading ? "-" : summary.totalStores}</p>
            </div>
            <Package className="w-8 h-8 text-orange-600 opacity-50" />
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-purple-600">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm">Tổng người dùng</p>
              <p className="text-2xl font-bold text-gray-800">{loading ? "-" : summary.totalUsers}</p>
            </div>
            <Users className="w-8 h-8 text-purple-600 opacity-50" />
          </div>
        </div>
      </div>

      {/* Navigation Cards */}
      <div>
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Truy cập nhanh</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <Card
                key={card.href}
                onClick={() => setLocation(card.href)}
                className="p-6 cursor-pointer hover:shadow-xl transition-all duration-200 group border-2 border-transparent hover:border-blue-200"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-4">
                    <div className={`${card.color} p-3 rounded-lg group-hover:scale-110 transition-transform`}>
                      <Icon className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-gray-800 group-hover:text-teal-600 transition-colors">
                        {card.title}
                      </h3>
                      <p className="text-gray-600 text-sm mt-1">{card.description}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-gray-400 group-hover:text-teal-600 group-hover:translate-x-1 transition-all" />
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
