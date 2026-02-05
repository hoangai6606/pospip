/**
 * Super Admin - Stores Management Page
 * Xem danh sách tất cả cửa hàng của tất cả tenants
 */

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Package, Building2, MapPin, Phone, CheckCircle, XCircle, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Store {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  isActive: boolean;
  tenantId: string;
  tenantName: string;
  createdAt: string;
}

export default function SuperAdminStores() {
  const { isSuperAdmin } = useAuth();
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  useEffect(() => {
    if (!isSuperAdmin) return;
    fetchStores();
  }, [isSuperAdmin]);

  const fetchStores = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/super-admin/stores", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setStores(data.stores || []);
      } else {
        // If endpoint doesn't exist, try fetching from tenants
        fetchStoresFromTenants();
      }
    } catch (error) {
      console.error("Error fetching stores:", error);
      fetchStoresFromTenants();
    } finally {
      setLoading(false);
    }
  };

  const fetchStoresFromTenants = async () => {
    try {
      const res = await fetch("/api/super-admin/tenants", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        const tenants = data.tenants || [];
        // Fetch details for each tenant to get stores
        const allStores: Store[] = [];
        for (const tenant of tenants) {
          try {
            const detailRes = await fetch(`/api/super-admin/tenants/${tenant.id}`, {
              credentials: "include"
            });
            if (detailRes.ok) {
              const detailData = await detailRes.json();
              const tenantStores = detailData.stores || [];
              tenantStores.forEach((store: any) => {
                allStores.push({
                  ...store,
                  tenantId: tenant.id,
                  tenantName: tenant.name,
                });
              });
            }
          } catch (e) {
            console.error("Error fetching tenant details:", e);
          }
        }
        setStores(allStores);
      }
    } catch (error) {
      console.error("Error fetching stores from tenants:", error);
    }
  };

  const filteredStores = stores.filter((store) => {
    const matchesSearch =
      store.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      store.tenantName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (store.address && store.address.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && store.isActive) ||
      (statusFilter === "inactive" && !store.isActive);

    return matchesSearch && matchesStatus;
  });

  const activeCount = stores.filter((s) => s.isActive).length;
  const inactiveCount = stores.filter((s) => !s.isActive).length;

  if (!isSuperAdmin) {
    return (
      <div className="flex items-center justify-center h-96">
        <p className="text-red-600 font-semibold">Bạn không có quyền truy cập trang này</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Quản lý Cửa Hàng</h1>
        <p className="text-gray-600 text-sm">Xem danh sách tất cả cửa hàng của tất cả tenants</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-teal-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm">Tổng cửa hàng</p>
              <p className="text-2xl font-bold">{stores.length}</p>
            </div>
            <Package className="w-8 h-8 text-teal-600 opacity-50" />
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-green-600">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm">Đang hoạt động</p>
              <p className="text-2xl font-bold">{activeCount}</p>
            </div>
            <CheckCircle className="w-8 h-8 text-green-600 opacity-50" />
          </div>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-gray-400">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm">Ngưng hoạt động</p>
              <p className="text-2xl font-bold">{inactiveCount}</p>
            </div>
            <XCircle className="w-8 h-8 text-gray-400 opacity-50" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder="Tìm kiếm theo tên cửa hàng, tenant, địa chỉ..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
          <SelectTrigger className="w-full md:w-48">
            <SelectValue placeholder="Trạng thái" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả</SelectItem>
            <SelectItem value="active">Đang hoạt động</SelectItem>
            <SelectItem value="inactive">Ngưng hoạt động</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Stores Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tên cửa hàng</TableHead>
              <TableHead>Tenant</TableHead>
              <TableHead>Địa chỉ</TableHead>
              <TableHead>Số điện thoại</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Ngày tạo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8">
                  Đang tải...
                </TableCell>
              </TableRow>
            ) : filteredStores.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                  {searchTerm || statusFilter !== "all" ? "Không tìm thấy cửa hàng nào" : "Chưa có cửa hàng nào"}
                </TableCell>
              </TableRow>
            ) : (
              filteredStores.map((store) => (
                <TableRow key={store.id} className="hover:bg-gray-50">
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4 text-gray-400" />
                      {store.name}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-gray-400" />
                      {store.tenantName}
                    </div>
                  </TableCell>
                  <TableCell>
                    {store.address ? (
                      <div className="flex items-center gap-1 text-sm">
                        <MapPin className="w-3 h-3 text-gray-400" />
                        <span className="truncate max-w-xs">{store.address}</span>
                      </div>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {store.phone ? (
                      <div className="flex items-center gap-1 text-sm">
                        <Phone className="w-3 h-3 text-gray-400" />
                        {store.phone}
                      </div>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {store.isActive ? (
                      <span className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-full bg-green-100 text-green-800">
                        <CheckCircle className="w-3 h-3" />
                        Hoạt động
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-600">
                        <XCircle className="w-3 h-3" />
                        Ngưng
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-gray-600">
                    {new Date(store.createdAt).toLocaleDateString("vi-VN")}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
