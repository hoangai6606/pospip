import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import MainLayout from "@/components/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import {
  Activity,
  Filter,
  RefreshCw,
  Package,
  ArrowUp,
  ArrowDown,
  Edit3,
  Trash2,
  FileText,
  Download,
  PlusCircle,
  ShoppingCart,
  XCircle,
  RotateCcw,
} from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

interface ActivityLog {
  id: string;
  userId: string;
  username: string;
  action: string;
  entityType: string;
  entityId?: string;
  entityName?: string;
  details: any;
  ipAddress?: string;
  createdAt: Date;
}

interface ActivityStats {
  today: {
    total: number;
    byAction: Array<{ action: string; count: number }>;
    topUsers: Array<{ username: string; count: number }>;
  };
}

const actionLabels: Record<string, { label: string; icon: any; color: string }> = {
  product_create: { label: "Thêm sản phẩm", icon: PlusCircle, color: "bg-green-100 text-green-700" },
  product_update: { label: "Cập nhật sản phẩm", icon: Edit3, color: "bg-blue-100 text-teal-700" },
  product_delete: { label: "Xóa sản phẩm", icon: Trash2, color: "bg-red-100 text-red-700" },
  product_import: { label: "Import sản phẩm", icon: Download, color: "bg-purple-100 text-purple-700" },
  product_export: { label: "Export sản phẩm", icon: FileText, color: "bg-indigo-100 text-indigo-700" },
  inventory_in: { label: "Nhập kho", icon: ArrowDown, color: "bg-teal-100 text-teal-700" },
  inventory_out: { label: "Xuất kho", icon: ArrowUp, color: "bg-orange-100 text-orange-700" },
  inventory_adjust: { label: "Điều chỉnh kho", icon: Edit3, color: "bg-yellow-100 text-yellow-700" },
  order_create: { label: "Tạo đơn hàng", icon: ShoppingCart, color: "bg-blue-100 text-teal-700" },
  order_delete: { label: "Hủy đơn hàng", icon: XCircle, color: "bg-red-100 text-red-700" },
  order_return: { label: "Trả hàng", icon: RotateCcw, color: "bg-orange-100 text-orange-700" },
};

const entityTypeLabels: Record<string, string> = {
  product: "Sản phẩm",
  inventory: "Tồn kho",
  order: "Đơn hàng",
};

export default function Reports() {
  const { toast } = useToast();
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [entityTypeFilter, setEntityTypeFilter] = useState<string>("all");
  const [userFilter, setUserFilter] = useState<string>("");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");

  // Fetch activity stats
  const { data: statsData, isLoading: statsLoading } = useQuery({
    queryKey: ["/api/activity-logs/stats"],
    queryFn: async () => {
      try {
        const res = await apiRequest("GET", "/api/activity-logs/stats");
        return await res.json() as ActivityStats;
      } catch (error) {
        return null;
      }
    },
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Fetch activity logs
  const { data: logsData, isLoading: logsLoading, refetch } = useQuery({
    queryKey: ["/api/activity-logs", actionFilter, entityTypeFilter, userFilter, startDate, endDate],
    queryFn: async () => {
      try {
        const params = new URLSearchParams();
        if (actionFilter !== "all") params.append("action", actionFilter);
        if (entityTypeFilter !== "all") params.append("entityType", entityTypeFilter);
        if (userFilter) params.append("userId", userFilter);
        if (startDate) params.append("startDate", startDate);
        if (endDate) params.append("endDate", endDate);
        params.append("limit", "100");

        const res = await apiRequest("GET", `/api/activity-logs?${params.toString()}`);
        return await res.json();
      } catch (error) {
        return { logs: [], total: 0 };
      }
    },
    refetchInterval: 30000,
  });

  const logs = logsData?.logs || [];
  const totalLogs = logsData?.total || 0;

  const stats = statsData?.today;
  const totalToday = stats?.total || 0;

  const formatDate = (date: Date | string) => {
    const d = new Date(date);
    return d.toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getActionInfo = (action: string) => {
    return actionLabels[action] || { label: action, icon: Activity, color: "bg-gray-100 text-gray-700" };
  };

  const clearFilters = () => {
    setActionFilter("all");
    setEntityTypeFilter("all");
    setUserFilter("");
    setStartDate("");
    setEndDate("");
  };

  const hasActiveFilters = actionFilter !== "all" || entityTypeFilter !== "all" || userFilter || startDate || endDate;

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Báo Cáo Hoạt Động</h1>
            <p className="text-slate-600 mt-2">Theo dõi các thao tác liên quan đến sản phẩm và tồn kho</p>
          </div>
          <Button
            onClick={() => refetch()}
            variant="outline"
            disabled={logsLoading}
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${logsLoading ? "animate-spin" : ""}`} />
            Làm mới
          </Button>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="bg-white border-slate-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Hôm nay</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <Activity className="w-8 h-8 text-teal-600" />
                <div>
                  <p className="text-2xl font-bold text-slate-900">{totalToday}</p>
                  <p className="text-xs text-slate-500">hoạt động</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Top Actions Today */}
          <Card className="bg-white border-slate-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Top hành động hôm nay</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1">
                {stats?.byAction.slice(0, 3).map((item) => {
                  const info = getActionInfo(item.action);
                  return (
                    <div key={item.action} className="flex items-center justify-between text-xs">
                      <span className="text-slate-600">{info.label}</span>
                      <Badge className={info.color}>{item.count}</Badge>
                    </div>
                  );
                })}
                {!stats || stats.byAction.length === 0 ? (
                  <p className="text-xs text-slate-500">Chưa có dữ liệu</p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          {/* Top Users Today */}
          <Card className="bg-white border-slate-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Top người dùng hôm nay</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1">
                {stats?.topUsers.slice(0, 3).map((user, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">{user.username}</span>
                    <Badge variant="secondary">{user.count}</Badge>
                  </div>
                ))}
                {!stats || stats.topUsers.length === 0 ? (
                  <p className="text-xs text-slate-500">Chưa có dữ liệu</p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          {/* Total Logs */}
          <Card className="bg-white border-slate-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Tổng số bản ghi</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <FileText className="w-8 h-8 text-purple-600" />
                <div>
                  <p className="text-2xl font-bold text-slate-900">{totalLogs}</p>
                  <p className="text-xs text-slate-500">trong cơ sở dữ liệu</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="bg-white border-slate-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Filter className="w-5 h-5" />
              Bộ lọc
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Loại hành động</label>
                <Select value={actionFilter} onValueChange={setActionFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Tất cả" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tất cả</SelectItem>
                    {Object.entries(actionLabels).map(([value, { label }]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Loại đối tượng</label>
                <Select value={entityTypeFilter} onValueChange={setEntityTypeFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Tất cả" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tất cả</SelectItem>
                    <SelectItem value="product">Sản phẩm</SelectItem>
                    <SelectItem value="inventory">Tồn kho</SelectItem>
                    <SelectItem value="order">Đơn hàng</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Người dùng</label>
                <Input
                  value={userFilter}
                  onChange={(e) => setUserFilter(e.target.value)}
                  placeholder="Nhập username..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Từ ngày</label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Đến ngày</label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>

            {hasActiveFilters && (
              <div className="mt-4">
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  Xóa bộ lọc
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Activity Logs Table */}
        <Card className="bg-white border-slate-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5" />
              Lịch sử hoạt động
            </CardTitle>
          </CardHeader>
          <CardContent>
            {logsLoading ? (
              <div className="text-center py-8">
                <RefreshCw className="w-8 h-8 mx-auto animate-spin text-slate-400" />
                <p className="text-slate-500 mt-2">Đang tải...</p>
              </div>
            ) : logs.length === 0 ? (
              <div className="text-center py-8">
                <FileText className="w-12 h-12 mx-auto text-slate-300" />
                <p className="text-slate-500 mt-2">Không có hoạt động nào</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Thời gian</TableHead>
                      <TableHead>Người dùng</TableHead>
                      <TableHead>Hành động</TableHead>
                      <TableHead>Đối tượng</TableHead>
                      <TableHead>Chi tiết</TableHead>
                      <TableHead>IP Address</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.map((log: ActivityLog) => {
                      const actionInfo = getActionInfo(log.action);
                      const ActionIcon = actionInfo.icon;

                      return (
                        <TableRow key={log.id}>
                          <TableCell className="text-sm text-slate-600 whitespace-nowrap">
                            {formatDate(log.createdAt)}
                          </TableCell>
                          <TableCell>
                            <span className="font-medium text-slate-900">{log.username}</span>
                          </TableCell>
                          <TableCell>
                            <Badge className={actionInfo.color}>
                              <ActionIcon className="w-3 h-3 mr-1" />
                              {actionInfo.label}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {log.entityName ? (
                              <div className="flex items-center gap-2">
                                {log.entityType === "order" ? (
                                  <ShoppingCart className="w-4 h-4 text-slate-400" />
                                ) : (
                                  <Package className="w-4 h-4 text-slate-400" />
                                )}
                                <span className="text-sm font-medium">{log.entityName}</span>
                              </div>
                            ) : (
                              <span className="text-sm text-slate-500">-</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="text-xs text-slate-600 max-w-xs truncate">
                              {log.details && Object.keys(log.details).length > 0 ? (
                                <span>
                                  {log.action === "order_create" || log.action === "order_delete" ? (
                                    <>
                                      {log.details.orderId && <span>Mã: {log.details.orderId}</span>}
                                      {log.details.customerName && <span>, KH: {log.details.customerName}</span>}
                                      {log.details.itemsCount !== undefined && <span>, {log.details.itemsCount} món</span>}
                                      {log.details.total && <span>, Tổng: {(log.details.total / 1000).toFixed(0)}K</span>}
                                      {log.details.paymentMethod && <span>, {log.details.paymentMethod === "cash" ? "Tiền mặt" : log.details.paymentMethod === "card" ? "Thẻ" : "Mobile"}</span>}
                                    </>
                                  ) : (
                                    <>
                                      {log.details.sku && <span>SKU: {log.details.sku}</span>}
                                      {log.details.category && <span>, Loại: {log.details.category}</span>}
                                      {log.details.type && <span>, {log.details.type}: {Math.abs(log.details.quantity)}</span>}
                                      {log.details.changes && <span>, Thay đổi</span>}
                                      {log.details.total && <span>, Tổng: {log.details.total}</span>}
                                    </>
                                  )}
                                </span>
                              ) : (
                                "-"
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-slate-500">
                            {log.ipAddress || "-"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
