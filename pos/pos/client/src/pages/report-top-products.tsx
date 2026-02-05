import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import MainLayout from "@/components/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { Download, RefreshCw, ChevronLeft, Trophy } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import * as XLSX from "xlsx";

interface TopProductItem {
  id: string;
  sku: string;
  name: string;
  quantity: number;
  revenue: number;
  currentStock: number;
}

export default function ReportTopProducts() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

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
    staleTime: 0,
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
    staleTime: 0,
  });

  const orders = ordersResponse?.orders || [];
  const products = productsResponse?.products || [];

  // Calculate top products data
  const reportData = useMemo(() => {
    const productSalesMap: Record<string, TopProductItem> = {};

    orders.forEach((order: any) => {
      order.items?.forEach((item: any) => {
        if (!productSalesMap[item.productId]) {
          const product = products.find((p: any) => p.id === item.productId);
          productSalesMap[item.productId] = {
            id: item.productId,
            sku: product?.sku || "",
            name: item.productName,
            quantity: 0,
            revenue: 0,
            currentStock: product?.currentStock || 0,
          };
        }
        productSalesMap[item.productId].quantity += item.quantity || 1;
        productSalesMap[item.productId].revenue += item.price * (item.quantity || 1);
      });
    });

    return Object.values(productSalesMap)
      .sort((a, b) => b.quantity - a.quantity);
  }, [orders, products]);

  const handleExport = () => {
    const exportData = reportData.map((item, index) => ({
      STT: index + 1,
      SKU: item.sku,
      "Tên sản phẩm": item.name,
      "Số lượng bán": item.quantity,
      "Doanh thu": item.revenue,
      "Tồn kho": item.currentStock,
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Top sản phẩm");
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    XLSX.writeFile(workbook, `top-san-pham-${timestamp}.xlsx`);

    toast({
      title: "Xuất Excel thành công",
      description: `Đã xuất ${reportData.length} bản ghi`,
    });
  };

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
    queryClient.invalidateQueries({ queryKey: ["/api/products"] });
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setLocation("/")}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <div>
              <h1 className="text-3xl font-bold text-slate-900">Top sản phẩm bán chạy</h1>
              <p className="text-slate-600 mt-2">Báo cáo sản phẩm bán chạy theo số lượng</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={handleRefresh}
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              Làm mới
            </Button>
            <Button
              onClick={handleExport}
              className="bg-green-600 hover:bg-green-700"
              disabled={reportData.length === 0}
            >
              <Download className="w-4 h-4 mr-2" />
              Xuất Excel
            </Button>
          </div>
        </div>

        {/* Summary Card */}
        <Card className="bg-white border-slate-200">
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <Trophy className="w-12 h-12 text-yellow-500" />
              <div>
                <p className="text-sm text-slate-500">Tổng số sản phẩm</p>
                <p className="text-3xl font-bold text-slate-900">{reportData.length}</p>
              </div>
              <div className="ml-8">
                <p className="text-sm text-slate-500">Tổng doanh thu</p>
                <p className="text-3xl font-bold text-green-600">
                  {reportData.reduce((sum, item) => sum + item.revenue, 0).toLocaleString('vi-VN')}đ
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card className="bg-white border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Chi tiết sản phẩm bán chạy</CardTitle>
          </CardHeader>
          <CardContent>
            {reportData.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200 hover:bg-transparent">
                    <TableHead className="text-slate-600 w-16">STT</TableHead>
                    <TableHead className="text-slate-600">SKU</TableHead>
                    <TableHead className="text-slate-600">Tên sản phẩm</TableHead>
                    <TableHead className="text-slate-600 text-right">Số lượng bán</TableHead>
                    <TableHead className="text-slate-600 text-right">Doanh thu</TableHead>
                    <TableHead className="text-slate-600 text-right">Tồn kho</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reportData.map((item, index) => (
                    <TableRow key={item.id} className="border-slate-200 hover:bg-slate-50">
                      <TableCell className="font-medium text-slate-900">{index + 1}</TableCell>
                      <TableCell className="text-slate-600 font-mono text-sm">{item.sku}</TableCell>
                      <TableCell className="font-medium text-slate-900">{item.name}</TableCell>
                      <TableCell className="text-right">
                        <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100">
                          {item.quantity}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-semibold text-slate-900">
                        {item.revenue.toLocaleString('vi-VN')}đ
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge
                          variant={item.currentStock <= 5 ? "destructive" : "outline"}
                          className={item.currentStock <= 5 ? "bg-red-100 text-red-800 hover:bg-red-100" : ""}
                        >
                          {item.currentStock}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-12 text-slate-500">
                <Trophy className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                <p>Chưa có dữ liệu bán hàng</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
