/**
 * Super Admin - Dashboard Page
 * Dashboard tổng quan với thống kê toàn hệ thống
 */

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Building2, Users, Package, CheckCircle, XCircle, AlertCircle, TrendingUp } from "lucide-react";

interface Summary {
  totalTenants: number;
  activeTenants: number;
  suspendedTenants: number;
  singleStoreTenants: number;
  multiStoreTenants: number;
  totalStores: number;
  totalUsers: number;
}

export default function SuperAdminDashboard() {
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
        <p className="text-red-600 font-semibold">Bạn không có quyền truy cập trang này</p>
      </div>
    );
  }

  const stats = [
    {
      title: "Tổng Tenants",
      value: summary.totalTenants,
      icon: Building2,
      color: "border-teal-500",
      bgColor: "bg-teal-500",
      desc: `Đang hoạt động: ${summary.activeTenants}`,
    },
    {
      title: "Tenants Đang Hoạt Động",
      value: summary.activeTenants,
      icon: CheckCircle,
      color: "border-green-600",
      bgColor: "bg-green-600",
      desc: `Tỷ lệ: ${summary.totalTenants > 0 ? Math.round(summary.activeTenants / summary.totalTenants * 100) : 0}%`,
    },
    {
      title: "Tenants Bị Ngưng",
      value: summary.suspendedTenants,
      icon: XCircle,
      color: "border-red-600",
      bgColor: "bg-red-600",
      desc: "Cần kích hoạt lại",
    },
    {
      title: "Tổng Cửa Hàng",
      value: summary.totalStores,
      icon: Package,
      color: "border-orange-600",
      bgColor: "bg-orange-600",
      desc: `Trung bình: ${summary.totalTenants > 0 ? Math.round(summary.totalStores / summary.totalTenants * 10) / 10 : 0}/tenant`,
    },
    {
      title: "Single-Store",
      value: summary.singleStoreTenants,
      icon: Building2,
      color: "border-purple-600",
      bgColor: "bg-purple-600",
      desc: "Gói cơ bản",
    },
    {
      title: "Multi-Store",
      value: summary.multiStoreTenants,
      icon: TrendingUp,
      color: "border-indigo-600",
      bgColor: "bg-indigo-600",
      desc: "Gói nâng cao",
    },
    {
      title: "Tổng Người Dùng",
      value: summary.totalUsers,
      icon: Users,
      color: "border-cyan-600",
      bgColor: "bg-cyan-600",
      desc: `Trung bình: ${summary.totalTenants > 0 ? Math.round(summary.totalUsers / summary.totalTenants * 10) / 10 : 0}/tenant`,
    },
    {
      title: "Người Dùng / Cửa Hàng",
      value: summary.totalStores > 0 ? (summary.totalUsers / summary.totalStores).toFixed(1) : "0",
      icon: Users,
      color: "border-teal-600",
      bgColor: "bg-teal-600",
      desc: "Trung bình",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Dashboard Tổng Quan</h1>
        <p className="text-gray-600 text-sm">Thống kê toàn hệ thống PosPip</p>
      </div>

      {/* Stats Grid */}
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="text-gray-500">Đang tải dữ liệu...</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((stat, index) => {
            const Icon = stat.icon;
            return (
              <div key={index} className="bg-white rounded-lg shadow p-5 border-l-4 ${stat.color}">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <p className="text-gray-600 text-sm mb-1">{stat.title}</p>
                    <p className="text-3xl font-bold text-gray-800">{stat.value}</p>
                    <p className="text-gray-500 text-xs mt-2">{stat.desc}</p>
                  </div>
                  <div className={`${stat.bgColor} p-2 rounded-lg`}>
                    <Icon className="w-5 h-5 text-white" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Actions */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-xl p-6 text-white">
        <h2 className="text-lg font-semibold mb-4">Thao tác nhanh</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <a
            href="/super-admin/tenants"
            className="bg-white/10 hover:bg-white/20 rounded-lg p-4 transition-colors"
          >
            <Building2 className="w-6 h-6 mb-2" />
            <p className="font-medium">Quản lý Tenants</p>
            <p className="text-sm text-blue-100">Tạo, sửa, xóa tenants</p>
          </a>
          <a
            href="/super-admin/users"
            className="bg-white/10 hover:bg-white/20 rounded-lg p-4 transition-colors"
          >
            <Users className="w-6 h-6 mb-2" />
            <p className="font-medium">Quản lý Users</p>
            <p className="text-sm text-blue-100">Tài khoản Super Admin</p>
          </a>
          <a
            href="/super-admin/stores"
            className="bg-white/10 hover:bg-white/20 rounded-lg p-4 transition-colors"
          >
            <Package className="w-6 h-6 mb-2" />
            <p className="font-medium">Quản lý Cửa hàng</p>
            <p className="text-sm text-blue-100">Xem tất cả cửa hàng</p>
          </a>
        </div>
      </div>
    </div>
  );
}
