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
import { Download, RefreshCw, ChevronLeft, AlertTriangle } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import * as XLSX from "xlsx";

interface LowStockProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  currentStock: number;
  stockWarning: number;
  unit: string;
  status: "out" | "critical" | "warning";
}

export default function ReportLowStock() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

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

  const products = productsResponse?.products || [];

  // Calculate low stock products
  const reportData = useMemo(() => {
    const lowStock = products
      .filter((p: any) => (p.currentStock || 0) <= (p.stockWarning || 10))
      .map((p: any) => {
        let status: "out" | "critical" | "warning" = "warning";
        if (p.currentStock === 0) status = "out";
        else if (p.currentStock <= 5) status = "critical";

        return {
          id: p.id,
          sku: p.sku || "",
          name: p.name,
          category: p.category || "",
          currentStock: p.currentStock || 0,
          stockWarning: p.stockWarning || 10,
          unit: p.unit || "",
          status,
        } as LowStockProduct;
      })
      .sort((a: LowStockProduct, b: LowStockProduct) => a.currentStock - b.currentStock);

    return lowStock;
  }, [products]);

  const getStatusBadge = (status: "out" | "critical" | "warning") => {
    switch (status) {
      case "out":
        return <Badge className="bg-red-600 text-white hover:bg-red-600">Hết hàng</Badge>;
      case "critical":
        return <Badge className="bg-red-100 text-red-800 hover:bg-red-100">Nguy cấp</Badge>;
      case "warning":
        return <Badge className="bg-yellow-100 text-yellow-800 hover:bg-yellow-100">Cảnh báo</Badge>;
    }
  };

  const getStatusText = (status: "out" | "critical" | "warning") => {
    switch (status) {
      case "out": return "Hết hàng";
      case "critical": return "Nguy cấp";
      case "warning": return "Cảnh báo";
    }
  };

  const handleExport = () => {
    const exportData = reportData.map((item, index) => ({
      STT: index + 1,
      SKU: item.sku,
      "Tên sản phẩm": item.name,
      "Danh mục": item.category,
      "Tồn kho hiện tại": item.currentStock,
      "Mức cảnh báo": item.stockWarning,
      "Trạng thái": getStatusText(item.status),
      "Đơn vị": item.unit,
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Tồn kho thấp");
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    XLSX.writeFile(workbook, `san-pham-thap-ton-${timestamp}.xlsx`);

    toast({
      title: "Xuất Excel thành công",
      description: `Đã xuất ${reportData.length} bản ghi`,
    });
  };

  const handleRefresh = () => {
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
              <h1 className="text-3xl font-bold text-slate-900">Sản phẩm sắp hết hàng</h1>
              <p className="text-slate-600 mt-2">Báo cáo tồn kho dưới mức cảnh báo</p>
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

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="bg-white border-slate-200">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <AlertTriangle className="w-12 h-12 text-orange-500" />
                <div>
                  <p className="text-sm text-slate-500">Tổng số sản phẩm</p>
                  <p className="text-3xl font-bold text-slate-900">{reportData.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-white border-slate-200">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <AlertTriangle className="w-12 h-12 text-red-500" />
                <div>
                  <p className="text-sm text-slate-500">Đã hết hàng</p>
                  <p className="text-3xl font-bold text-red-600">
                    {reportData.filter(p => p.status === "out").length}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-white border-slate-200">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <AlertTriangle className="w-12 h-12 text-yellow-500" />
                <div>
                  <p className="text-sm text-slate-500">Nguy cấp</p>
                  <p className="text-3xl font-bold text-yellow-600">
                    {reportData.filter(p => p.status === "critical").length}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Table */}
        <Card className="bg-white border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Chi tiết sản phẩm tồn kho thấp</CardTitle>
          </CardHeader>
          <CardContent>
            {reportData.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200 hover:bg-transparent">
                    <TableHead className="text-slate-600 w-16">STT</TableHead>
                    <TableHead className="text-slate-600">SKU</TableHead>
                    <TableHead className="text-slate-600">Tên sản phẩm</TableHead>
                    <TableHead className="text-slate-600">Danh mục</TableHead>
                    <TableHead className="text-slate-600 text-right">Tồn kho</TableHead>
                    <TableHead className="text-slate-600 text-right">Cảnh báo</TableHead>
                    <TableHead className="text-slate-600 text-center">Trạng thái</TableHead>
                    <TableHead className="text-slate-600">Đơn vị</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reportData.map((item, index) => (
                    <TableRow key={item.id} className="border-slate-200 hover:bg-slate-50">
                      <TableCell className="font-medium text-slate-900">{index + 1}</TableCell>
                      <TableCell className="text-slate-600 font-mono text-sm">{item.sku}</TableCell>
                      <TableCell className="font-medium text-slate-900">{item.name}</TableCell>
                      <TableCell className="text-slate-600">{item.category}</TableCell>
                      <TableCell className="text-right">
                        <Badge
                          variant="destructive"
                          className={
                            item.currentStock === 0
                              ? "bg-red-600 text-white hover:bg-red-600"
                              : "bg-red-100 text-red-800 hover:bg-red-100"
                          }
                        >
                          {item.currentStock}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-slate-600">{item.stockWarning}</TableCell>
                      <TableCell className="text-center">{getStatusBadge(item.status)}</TableCell>
                      <TableCell className="text-slate-600">{item.unit}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-12 text-slate-500">
                <AlertTriangle className="w-12 h-12 mx-auto mb-4 text-green-500" />
                <p>Tất cả sản phẩm đều đủ tồn kho</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
