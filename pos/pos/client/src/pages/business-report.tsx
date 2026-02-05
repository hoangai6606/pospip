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
  DollarSign,
  ShoppingCart,
  Package,
  TrendingUp,
  FileText,
  Download,
  Filter,
  RefreshCw,
  TrendingDown,
  Target,
} from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

interface SalesReportResponse {
  summary: {
    totalRevenue: number;
    totalCost: number;
    totalProfit: number;
    profitMargin: number;
    totalOrders: number;
    totalQuantity: number;
    totalDiscount: number;
    averageOrderValue: number;
  };
  byCategory: Array<{
    category: string;
    revenue: number;
    cost: number;
    profit: number;
    margin: number;
    quantity: number;
  }>;
  topProducts: Array<{
    productName: string;
    sku: string;
    category: string;
    quantity: number;
    revenue: number;
    cost: number;
    profit: number;
    margin: number;
  }>;
  dailyData: Array<{
    date: string;
    orders: number;
    revenue: number;
    cost: number;
    profit: number;
  }>;
}

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
};

const formatNumber = (num: number) => {
  return new Intl.NumberFormat("vi-VN").format(num);
};

const formatDate = (dateStr: string) => {
  const date = new Date(dateStr);
  return `${date.getDate()}/${date.getMonth() + 1}`;
};

export default function BusinessReport() {
  const { toast } = useToast();
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");

  const { data: reportData, isLoading, refetch } = useQuery({
    queryKey: ["/api/reports/sales", startDate, endDate, statusFilter, sourceFilter],
    queryFn: async () => {
      try {
        const params = new URLSearchParams();
        if (startDate) params.append("startDate", startDate);
        if (endDate) params.append("endDate", endDate);
        if (statusFilter !== "all") params.append("status", statusFilter);
        if (sourceFilter !== "all") params.append("source", sourceFilter);

        const res = await apiRequest("GET", `/api/reports/sales?${params.toString()}`);
        return await res.json() as SalesReportResponse;
      } catch (error) {
        return null;
      }
    },
    refetchInterval: 30000,
  });

  const summary = reportData?.summary || {
    totalRevenue: 0,
    totalCost: 0,
    totalProfit: 0,
    profitMargin: 0,
    totalOrders: 0,
    totalQuantity: 0,
    totalDiscount: 0,
    averageOrderValue: 0,
  };

  const topProducts = reportData?.topProducts || [];
  const dailyData = reportData?.dailyData || [];

  const clearFilters = () => {
    setStartDate("");
    setEndDate("");
    setStatusFilter("all");
    setSourceFilter("all");
  };

  const handleExport = async () => {
    try {
      const params = new URLSearchParams();
      if (startDate) params.append("startDate", startDate);
      if (endDate) params.append("endDate", endDate);
      if (statusFilter !== "all") params.append("status", statusFilter);
      if (sourceFilter !== "all") params.append("source", sourceFilter);

      const url = `/api/reports/sales/export?${params.toString()}`;
      window.open(url, "_blank");

      toast({
        title: "Xuất Excel thành công",
        description: "File báo cáo đang được tải xuống",
      });
    } catch (error) {
      toast({
        title: "Lỗi",
        description: "Không thể xuất file Excel",
        variant: "destructive",
      });
    }
  };

  const setThisMonth = () => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    setStartDate(firstDay.toISOString().split("T")[0]);
    setEndDate(lastDay.toISOString().split("T")[0]);
  };

  const hasActiveFilters = startDate || endDate || statusFilter !== "all" || sourceFilter !== "all";

  const isProfitPositive = summary.totalProfit >= 0;

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Báo Cáo Kinh Doanh</h1>
            <p className="text-slate-600 mt-2">Thống kê doanh thu, lợi nhuận và hoạt động bán hàng</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => refetch()} variant="outline" disabled={isLoading}>
              <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
              Làm mới
            </Button>
            <Button
              onClick={handleExport}
              className="bg-green-600 hover:bg-green-700"
              disabled={summary.totalOrders === 0}
            >
              <Download className="w-4 h-4 mr-2" />
              Xuất Excel
            </Button>
          </div>
        </div>

        {/* KPI Cards - Profit Focused */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Doanh thu */}
          <Card className="bg-white border-slate-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Tổng doanh thu</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <DollarSign className="w-8 h-8 text-teal-600" />
                <div>
                  <p className="text-2xl font-bold text-slate-900">{formatCurrency(summary.totalRevenue)}</p>
                  <p className="text-xs text-slate-500">tổng doanh thu</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Giá vốn */}
          <Card className="bg-white border-slate-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Giá vốn (COGS)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <Package className="w-8 h-8 text-orange-600" />
                <div>
                  <p className="text-2xl font-bold text-slate-900">{formatCurrency(summary.totalCost)}</p>
                  <p className="text-xs text-slate-500">tổng giá vốn</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Lợi nhuận */}
          <Card className={`bg-white border-slate-200 ${isProfitPositive ? "" : "border-red-200"}`}>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Lợi nhuận</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                {isProfitPositive ? (
                  <TrendingUp className="w-8 h-8 text-green-600" />
                ) : (
                  <TrendingDown className="w-8 h-8 text-red-600" />
                )}
                <div>
                  <p className={`text-2xl font-bold ${isProfitPositive ? "text-green-600" : "text-red-600"}`}>
                    {formatCurrency(summary.totalProfit)}
                  </p>
                  <p className="text-xs text-slate-500">
                    {isProfitPositive ? "lợi nhuận" : "lỗ"}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Tỷ suất Lợi nhuận */}
          <Card className="bg-white border-slate-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Tỷ suất Lợi nhuận</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <Target className="w-8 h-8 text-purple-600" />
                <div>
                  <p className={`text-2xl font-bold ${summary.profitMargin >= 0 ? "text-green-600" : "text-red-600"}`}>
                    {summary.profitMargin.toFixed(1)}%
                  </p>
                  <p className="text-xs text-slate-500">biên lợi nhuận</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Secondary KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="bg-white border-slate-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Đơn hàng</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <ShoppingCart className="w-8 h-8 text-cyan-600" />
                <div>
                  <p className="text-2xl font-bold text-slate-900">{formatNumber(summary.totalOrders)}</p>
                  <p className="text-xs text-slate-500">đơn hàng</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white border-slate-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Sản phẩm bán</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <Package className="w-8 h-8 text-indigo-600" />
                <div>
                  <p className="text-2xl font-bold text-slate-900">{formatNumber(summary.totalQuantity)}</p>
                  <p className="text-xs text-slate-500">sản phẩm</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white border-slate-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Giá trị TB/Đơn</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <FileText className="w-8 h-8 text-teal-600" />
                <div>
                  <p className="text-2xl font-bold text-slate-900">{formatCurrency(summary.averageOrderValue)}</p>
                  <p className="text-xs text-slate-500">trung bình</p>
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
                <label className="block text-sm font-medium text-slate-700 mb-1">Từ ngày</label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Đến ngày</label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Trạng thái</label>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Tất cả" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tất cả</SelectItem>
                    <SelectItem value="completed">Hoàn thành</SelectItem>
                    <SelectItem value="pending">Chờ xử lý</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nguồn đơn</label>
                <Select value={sourceFilter} onValueChange={setSourceFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Tất cả" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tất cả</SelectItem>
                    <SelectItem value="POS">POS</SelectItem>
                    <SelectItem value="Shopee">Shopee</SelectItem>
                    <SelectItem value="Website">Website</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end gap-2">
                <Button variant="outline" onClick={setThisMonth} className="flex-1">
                  Tháng này
                </Button>
                {hasActiveFilters && (
                  <Button variant="ghost" size="sm" onClick={clearFilters}>
                    Xóa
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Charts */}
        {dailyData.length > 0 && (
          <Card className="bg-white border-slate-200">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5" />
                Xu hướng Doanh thu & Lợi nhuận
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" tickFormatter={formatDate} />
                  <YAxis tickFormatter={(value) => `${(value / 1000).toFixed(0)}K`} />
                  <Tooltip
                    formatter={(value: number) => formatCurrency(value)}
                    labelFormatter={(label) => `Ngày ${label}`}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="revenue"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    name="Doanh thu"
                    dot={{ r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="cost"
                    stroke="#f97316"
                    strokeWidth={2}
                    name="Giá vốn"
                    dot={{ r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="profit"
                    stroke={summary.totalProfit >= 0 ? "#22c55e" : "#ef4444"}
                    strokeWidth={2}
                    name="Lợi nhuận"
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Top Products */}
        {topProducts.length > 0 && (
          <Card className="bg-white border-slate-200">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Target className="w-5 h-5" />
                  Top Sản phẩm Theo Doanh Thu
                </span>
                <Badge variant="secondary">{topProducts.length} sản phẩm</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tên sản phẩm</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead className="text-right">SL</TableHead>
                      <TableHead className="text-right">Doanh thu</TableHead>
                      <TableHead className="text-right">Giá vốn</TableHead>
                      <TableHead className="text-right">Lợi nhuận</TableHead>
                      <TableHead className="text-right">Biên LN</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topProducts.map((product, index) => (
                      <TableRow key={index}>
                        <TableCell className="font-medium">{product.productName}</TableCell>
                        <TableCell className="text-slate-500">{product.sku}</TableCell>
                        <TableCell className="text-right">{formatNumber(product.quantity)}</TableCell>
                        <TableCell className="text-right">{formatCurrency(product.revenue)}</TableCell>
                        <TableCell className="text-right text-orange-600">{formatCurrency(product.cost)}</TableCell>
                        <TableCell className={`text-right font-medium ${product.profit >= 0 ? "text-green-600" : "text-red-600"}`}>
                          {formatCurrency(product.profit)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant={product.margin >= 0 ? "default" : "destructive"}>
                            {product.margin.toFixed(1)}%
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </MainLayout>
  );
}
