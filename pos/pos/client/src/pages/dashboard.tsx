import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import MainLayout from "@/components/MainLayout";
import StatCard from "@/components/StatCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { DollarSign, ShoppingCart, TrendingUp, AlertCircle, Calendar, Download, ExternalLink } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import * as XLSX from "xlsx";

export default function Dashboard() {
  const [, setLocation] = useLocation();

  // Fetch orders from API
  const { data: ordersResponse } = useQuery({
    queryKey: ["/api/orders"],
    queryFn: async () => {
      try {
        const res = await apiRequest("GET", "/api/orders");
        return await res.json();
      } catch (error) {
        return { orders: [] };
      }
    },
    staleTime: 30000, // Cache for 30 seconds
    refetchOnWindowFocus: false, // Don't refetch on window focus
  });

  // Fetch products from API
  const { data: productsResponse } = useQuery({
    queryKey: ["/api/products"],
    queryFn: async () => {
      try {
        const res = await apiRequest("GET", "/api/products");
        return await res.json();
      } catch (error) {
        return { products: [] };
      }
    },
    staleTime: 60000, // Cache for 60 seconds (products change less often)
    refetchOnWindowFocus: false, // Don't refetch on window focus
  });

  // Fetch expiring lots from API
  const { data: expiringLotsResponse } = useQuery({
    queryKey: ["/api/lots/expiring"],
    queryFn: async () => {
      try {
        const res = await apiRequest("GET", "/api/lots/expiring?days=30");
        return await res.json();
      } catch (error) {
        return { lots: [] };
      }
    },
    staleTime: 60000, // Cache for 60 seconds
    refetchOnWindowFocus: false, // Don't refetch on window focus
  });

  const orders = ordersResponse?.orders || [];
  const products = productsResponse?.products || [];
  const expiringLots = expiringLotsResponse?.lots || [];

  // Calculate KPI stats and chart data from real data
  const { stats, revenueChartData, topProducts, lowStockProducts, expiringProducts } = useMemo(() => {
    // Filter orders for last 7 days only
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(today.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const recentOrders = orders.filter((order: any) => {
      const orderDate = new Date(order.timestamp);
      return orderDate >= sevenDaysAgo && orderDate <= today;
    });

    // KPI stats - revenue is calculated from paid_amount (actual cash received) - only last 7 days
    const totalRevenue = recentOrders.reduce((sum, order) => sum + (order.paidAmount ?? order.total), 0);
    const totalOrders = recentOrders.length;
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

    // Revenue by actual date (last 7 days) - based on paid_amount
    // Helper function to get local date key (YYYY-MM-DD)
    const getLocalDateKey = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const dateMap: Record<string, { revenue: number; count: number; displayDate: string }> = {};

    // Initialize all 7 days with 0 values
    for (let i = 0; i < 7; i++) {
      const date = new Date(sevenDaysAgo);
      date.setDate(sevenDaysAgo.getDate() + i);
      const dateKey = getLocalDateKey(date);
      const displayDate = `${date.getDate()}/${date.getMonth() + 1}`;
      dateMap[dateKey] = { revenue: 0, count: 0, displayDate };
    }

    recentOrders.forEach((order: any) => {
      const date = new Date(order.timestamp);
      const dateKey = getLocalDateKey(date);
      if (dateMap[dateKey]) {
        dateMap[dateKey].revenue += order.paidAmount ?? order.total;
        dateMap[dateKey].count += 1;
      }
    });

    const revenueData = Object.keys(dateMap)
      .sort() // Sort by date
      .map((dateKey) => ({
        date: dateMap[dateKey].displayDate,
        revenue: dateMap[dateKey].revenue,
        orders: dateMap[dateKey].count,
      }));

    // Top products by quantity sold
    const productSalesMap: Record<string, { name: string; quantity: number; revenue: number }> = {};
    
    orders.forEach((order: any) => {
      order.items?.forEach((item: any) => {
        if (!productSalesMap[item.productId]) {
          productSalesMap[item.productId] = {
            name: item.productName,
            quantity: 0,
            revenue: 0,
          };
        }
        productSalesMap[item.productId].quantity += item.quantity || 1;
        productSalesMap[item.productId].revenue += item.price * (item.quantity || 1);
      });
    });

    const topProductsArray = Object.values(productSalesMap)
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5)
      .map(p => ({
        name: p.name,
        sales: p.quantity,
        revenue: p.revenue,
      }));

    // Low stock products (assume all imported products have stock = 0 initially)
    const lowStock = products.filter((p: any) => (p.currentStock || 0) <= (p.stockWarning || 10));

    // Expiring products - use lots from API instead of calculating from products
    const expiringToday = new Date();
    expiringToday.setHours(0, 0, 0, 0);
    const expiring = expiringLots.map((lot: any) => {
      const expiryDate = new Date(lot.expiryDate);
      const daysUntilExpiry = Math.ceil((expiryDate.getTime() - expiringToday.getTime()) / (1000 * 60 * 60 * 24));
      return {
        ...lot,
        productName: lot.productName || lot.name,
        productSku: lot.productSku || lot.sku,
        daysUntilExpiry,
        lotNumber: lot.lotNumber,
        quantity: lot.quantity,
      };
    }).sort((a: any, b: any) => a.daysUntilExpiry - b.daysUntilExpiry);

    return {
      stats: { totalRevenue, totalOrders, avgOrderValue },
      revenueChartData: revenueData,
      topProducts: topProductsArray.length > 0 ? topProductsArray : [
        { name: "Chưa có dữ liệu bán hàng", sales: 0, revenue: 0 },
      ],
      lowStockProducts: lowStock,
      expiringProducts: expiring,
    };
  }, [orders, products, expiringLots]);

  // Export functions
  const exportToExcel = (data: any[], fileName: string) => {
    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Sheet1");
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    XLSX.writeFile(workbook, `${fileName}-${timestamp}.xlsx`);
  };

  const exportTopProductsExcel = (data: any[]) => {
    const exportData = data.map((item, index) => ({
      STT: index + 1,
      "Tên sản phẩm": item.name,
      "Số lượng bán": item.sales,
      "Doanh thu": item.revenue,
    }));
    exportToExcel(exportData, "top-san-pham");
  };

  const exportLowStockExcel = (data: any[]) => {
    const exportData = data.map((product, index) => ({
      STT: index + 1,
      "Tên sản phẩm": product.name,
      "Tồn kho": product.currentStock,
      "Cảnh báo": product.stockWarning,
    }));
    exportToExcel(exportData, "san-pham-thap-ton");
  };

  const exportExpiringExcel = (data: any[]) => {
    const exportData = data.map((product, index) => ({
      STT: index + 1,
      "Tên sản phẩm": product.productName || product.name,
      "Số lô": product.lotNumber || "",
      "Số lượng": product.quantity || 0,
      "Hạn sử dụng": new Date(product.expiryDate).toLocaleDateString('vi-VN'),
      "Còn lại": product.daysUntilExpiry === 0 ? "Hết hạn" : `${product.daysUntilExpiry} ngày`,
    }));
    exportToExcel(exportData, "lo-hang-sap-het-han");
  };

  const COLORS = ["#1A4366", "#249794", "#3DB5AC", "#2A5A82", "#53C6B6"];

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="animate-fade-in">
          <h1 className="text-3xl font-bold text-navy-600">Dashboard</h1>
          <p className="text-slate-600 mt-2">Tổng quan hiệu suất kinh doanh của bạn</p>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <StatCard
            title="Tổng doanh thu (7 ngày)"
            value={`${(stats.totalRevenue / 1000).toFixed(0)}K`}
            icon={<DollarSign className="w-6 h-6" />}
            trend={{ value: 12, isPositive: true }}
            color="blue"
          />
          <StatCard
            title="Tổng số đơn hàng"
            value={stats.totalOrders}
            icon={<ShoppingCart className="w-6 h-6" />}
            trend={{ value: 5, isPositive: true }}
            color="green"
          />
          <StatCard
            title="Trung bình mỗi đơn"
            value={`${(stats.avgOrderValue / 1000).toFixed(1)}K`}
            icon={<TrendingUp className="w-6 h-6" />}
            trend={{ value: 8, isPositive: true }}
            color="purple"
          />
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Revenue Chart */}
          <div className="lg:col-span-2 animate-slide-up" style={{ animationDelay: '100ms' }}>
            <Card className="bg-white border-slate-200 stat-card card-elevated hover-lift">
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-navy-700">Doanh thu theo ngày</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={revenueChartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" stroke="#64748b" />
                    <YAxis stroke="#64748b" />
                    <Tooltip
                      formatter={(value) => `${value.toLocaleString('vi-VN')}đ`}
                      contentStyle={{
                        backgroundColor: "#1e293b",
                        border: "1px solid #475569",
                        borderRadius: "8px",
                        color: "#fff",
                      }}
                    />
                    <Legend />
                    <Bar dataKey="revenue" fill="#249794" name="Doanh thu (đ)" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Top Products Pie Chart */}
          <Card className="bg-white border-slate-200 stat-card card-elevated hover-lift animate-slide-up" style={{ animationDelay: '200ms' }}>
            <CardHeader>
              <CardTitle className="text-lg font-semibold text-navy-700">Top sản phẩm</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={topProducts}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => {
                      const truncatedName = name.length > 15 ? name.substring(0, 15) + '...' : name;
                      return `${truncatedName} ${(percent * 100).toFixed(0)}%`;
                    }}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="sales"
                  >
                    {COLORS.map((color, index) => (
                      <Cell key={`cell-${index}`} fill={color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => `${value} bán`}
                    contentStyle={{
                      backgroundColor: "#1e293b",
                      border: "1px solid #475569",
                      borderRadius: "8px",
                      color: "#fff",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        {/* Bottom Tables Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Top Products Table */}
          <Card className="bg-white border-slate-200 stat-card card-elevated hover-lift animate-slide-up" style={{ animationDelay: '300ms' }}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg font-semibold text-navy-700">Top sản phẩm bán chạy</CardTitle>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => exportTopProductsExcel(topProducts)}
                    className="h-8 text-xs border-teal-200 text-teal-700 hover:bg-teal-50 hover:border-teal-300 transition-all duration-200"
                  >
                    <Download className="w-3 h-3 mr-1" />
                    Xuất Excel
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setLocation("/report-top-products")}
                    className="h-8 text-xs text-teal-600 hover:text-teal-800 hover:bg-teal-50 transition-all duration-200"
                  >
                    Xem chi tiết
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200 hover:bg-transparent">
                    <TableHead className="text-slate-600">Sản phẩm</TableHead>
                    <TableHead className="text-slate-600 text-right">Bán</TableHead>
                    <TableHead className="text-slate-600 text-right">Doanh thu</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {topProducts.map((product, idx) => (
                    <TableRow key={idx} className="border-slate-200 table-row-hover transition-colors duration-150">
                      <TableCell className="font-medium text-navy-900">{product.name}</TableCell>
                      <TableCell className="text-right text-slate-600">{product.sales}</TableCell>
                      <TableCell className="text-right font-semibold text-teal-600">
                        {(product.revenue / 1000).toFixed(0)}K
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Low Stock Products Table */}
          <Card className="bg-white border-slate-200 stat-card card-elevated hover-lift animate-slide-up" style={{ animationDelay: '400ms' }}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg font-semibold text-navy-700">Sản phẩm sắp hết hàng</CardTitle>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => exportLowStockExcel(lowStockProducts)}
                    className="h-8 text-xs border-teal-200 text-teal-700 hover:bg-teal-50 hover:border-teal-300 transition-all duration-200"
                  >
                    <Download className="w-3 h-3 mr-1" />
                    Xuất Excel
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setLocation("/report-low-stock")}
                    className="h-8 text-xs text-teal-600 hover:text-teal-800 hover:bg-teal-50 transition-all duration-200"
                  >
                    Xem chi tiết
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200 hover:bg-transparent">
                    <TableHead className="text-slate-600">Sản phẩm</TableHead>
                    <TableHead className="text-slate-600 text-right">Tồn kho</TableHead>
                    <TableHead className="text-slate-600 text-right">Cảnh báo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lowStockProducts.length > 0 ? (
                    lowStockProducts.slice(0, 5).map((product) => (
                      <TableRow key={product.id} className="border-slate-200 table-row-hover transition-colors duration-150">
                        <TableCell className="font-medium text-navy-900 text-sm">{product.name}</TableCell>
                        <TableCell className="text-right">
                          <Badge
                            variant="destructive"
                            className="bg-red-100 text-red-700 hover:bg-red-100 transition-colors"
                          >
                            {product.currentStock}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right text-slate-600 text-sm">{product.stockWarning}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-6 text-slate-500">
                        <div className="flex flex-col items-center gap-2">
                          <AlertCircle className="w-5 h-5 text-teal-600" />
                          Đủ tồn kho
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Expiring Products Table */}
          <Card className="bg-white border-slate-200 stat-card card-elevated hover-lift animate-slide-up" style={{ animationDelay: '500ms' }}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg font-semibold flex items-center gap-2 text-navy-700">
                  <Calendar className="w-5 h-5 text-orange-500" />
                  Lô hàng sắp hết hạn
                </CardTitle>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => exportExpiringExcel(expiringProducts)}
                    className="h-8 text-xs border-teal-200 text-teal-700 hover:bg-teal-50 hover:border-teal-300 transition-all duration-200"
                  >
                    <Download className="w-3 h-3 mr-1" />
                    Xuất Excel
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setLocation("/report-expiring")}
                    className="h-8 text-xs text-teal-600 hover:text-teal-800 hover:bg-teal-50 transition-all duration-200"
                  >
                    Xem chi tiết
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200 hover:bg-transparent">
                    <TableHead className="text-slate-600">Sản phẩm</TableHead>
                    <TableHead className="text-slate-600">Số lô</TableHead>
                    <TableHead className="text-slate-600 text-right">SL</TableHead>
                    <TableHead className="text-slate-600 text-right">Ngày hết hạn</TableHead>
                    <TableHead className="text-slate-600 text-right">Còn lại</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expiringProducts.length > 0 ? (
                    expiringProducts.slice(0, 10).map((product) => {
                      const expiryDate = new Date(product.expiryDate);
                      const formattedDate = `${expiryDate.getDate()}/${expiryDate.getMonth() + 1}/${expiryDate.getFullYear()}`;
                      const isExpired = product.daysUntilExpiry === 0;
                      const isCritical = product.daysUntilExpiry <= 7;

                      return (
                        <TableRow key={product.id} className="border-slate-200 table-row-hover transition-colors duration-150">
                          <TableCell className="font-medium text-navy-900 text-sm">{product.productName || product.name}</TableCell>
                          <TableCell className="text-sm text-slate-600">{product.lotNumber || "—"}</TableCell>
                          <TableCell className="text-right text-sm text-slate-600">{product.quantity}</TableCell>
                          <TableCell className="text-right text-slate-600 text-sm">{formattedDate}</TableCell>
                          <TableCell className="text-right">
                            <Badge
                              className={
                                isExpired
                                  ? "bg-gray-700 text-white hover:bg-gray-700 transition-colors"
                                  : isCritical
                                  ? "bg-red-500 text-white hover:bg-red-500 transition-colors"
                                  : "bg-orange-100 text-orange-700 hover:bg-orange-100 transition-colors"
                              }
                            >
                              {isExpired ? "Hết hạn" : `${product.daysUntilExpiry} ngày`}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-6 text-slate-500">
                        <div className="flex flex-col items-center gap-2">
                          <Calendar className="w-5 h-5 text-teal-600" />
                          Không có lô hàng sắp hết hạn
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
}
