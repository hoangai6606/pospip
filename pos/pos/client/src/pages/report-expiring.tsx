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
import { Download, RefreshCw, ChevronLeft, Calendar } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import * as XLSX from "xlsx";

interface ExpiringProduct {
  id: string;
  sku: string;
  name: string;
  expiryDate: Date | string;
  daysUntilExpiry: number;
  currentStock: number;
  lotNumber: string | null;
  status: "expired" | "critical" | "warning";
}

export default function ReportExpiring() {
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

  // Calculate expiring products
  const reportData = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const expiring = products
      .filter((p: any) => {
        if (!p.expiryDate) return false;
        const expiryDate = new Date(p.expiryDate);
        const warningDays = p.expiryWarning || 30;
        const daysUntilExpiry = Math.ceil((expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        return daysUntilExpiry >= 0 && daysUntilExpiry <= warningDays;
      })
      .map((p: any) => {
        const expiryDate = new Date(p.expiryDate);
        const daysUntilExpiry = Math.ceil((expiryDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

        let status: "expired" | "critical" | "warning" = "warning";
        if (daysUntilExpiry === 0) status = "expired";
        else if (daysUntilExpiry <= 7) status = "critical";

        return {
          id: p.id,
          sku: p.sku || "",
          name: p.name,
          expiryDate: p.expiryDate,
          daysUntilExpiry,
          currentStock: p.currentStock || 0,
          lotNumber: p.lotNumber || null,
          status,
        } as ExpiringProduct;
      })
      .sort((a: ExpiringProduct, b: ExpiringProduct) => a.daysUntilExpiry - b.daysUntilExpiry);

    return expiring;
  }, [products]);

  const getStatusBadge = (status: "expired" | "critical" | "warning", days: number) => {
    switch (status) {
      case "expired":
        return <Badge className="bg-gray-800 text-white hover:bg-gray-800">Hết hạn</Badge>;
      case "critical":
        return <Badge className="bg-red-500 text-white hover:bg-red-500">Nguy cấp</Badge>;
      case "warning":
        return <Badge className="bg-orange-100 text-orange-800 hover:bg-orange-100">Cảnh báo</Badge>;
    }
  };

  const getStatusText = (status: "expired" | "critical" | "warning") => {
    switch (status) {
      case "expired": return "Hết hạn";
      case "critical": return "Nguy cấp";
      case "warning": return "Cảnh báo";
    }
  };

  const formatDate = (date: Date | string) => {
    const d = new Date(date);
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  };

  const handleExport = () => {
    const exportData = reportData.map((item, index) => ({
      STT: index + 1,
      SKU: item.sku,
      "Tên sản phẩm": item.name,
      "Hạn sử dụng": formatDate(item.expiryDate),
      "Còn lại": item.daysUntilExpiry === 0 ? "Hết hạn" : `${item.daysUntilExpiry} ngày`,
      "Trạng thái": getStatusText(item.status),
      "Tồn kho": item.currentStock,
      "Số lô": item.lotNumber || "",
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Sắp hết hạn");
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    XLSX.writeFile(workbook, `san-pham-sap-het-han-${timestamp}.xlsx`);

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
              <h1 className="text-3xl font-bold text-slate-900">Sản phẩm sắp hết hạn</h1>
              <p className="text-slate-600 mt-2">Báo cáo sản phẩm trong khoảng cảnh báo hạn sử dụng</p>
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
                <Calendar className="w-12 h-12 text-orange-500" />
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
                <Calendar className="w-12 h-12 text-gray-700" />
                <div>
                  <p className="text-sm text-slate-500">Đã hết hạn</p>
                  <p className="text-3xl font-bold text-gray-800">
                    {reportData.filter(p => p.status === "expired").length}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-white border-slate-200">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <Calendar className="w-12 h-12 text-red-500" />
                <div>
                  <p className="text-sm text-slate-500">Nguy cấp (&le;7 ngày)</p>
                  <p className="text-3xl font-bold text-red-600">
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
            <CardTitle className="text-lg font-semibold">Chi tiết sản phẩm sắp hết hạn</CardTitle>
          </CardHeader>
          <CardContent>
            {reportData.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200 hover:bg-transparent">
                    <TableHead className="text-slate-600 w-16">STT</TableHead>
                    <TableHead className="text-slate-600">SKU</TableHead>
                    <TableHead className="text-slate-600">Tên sản phẩm</TableHead>
                    <TableHead className="text-slate-600">Hạn sử dụng</TableHead>
                    <TableHead className="text-slate-600 text-right">Còn lại</TableHead>
                    <TableHead className="text-slate-600 text-center">Trạng thái</TableHead>
                    <TableHead className="text-slate-600 text-right">Tồn kho</TableHead>
                    <TableHead className="text-slate-600">Số lô</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reportData.map((item, index) => (
                    <TableRow key={item.id} className="border-slate-200 hover:bg-slate-50">
                      <TableCell className="font-medium text-slate-900">{index + 1}</TableCell>
                      <TableCell className="text-slate-600 font-mono text-sm">{item.sku}</TableCell>
                      <TableCell className="font-medium text-slate-900">{item.name}</TableCell>
                      <TableCell className="text-slate-600">{formatDate(item.expiryDate)}</TableCell>
                      <TableCell className="text-right">
                        {item.daysUntilExpiry === 0 ? (
                          <Badge className="bg-gray-800 text-white hover:bg-gray-800">Hết hạn</Badge>
                        ) : (
                          <span className="text-slate-900">{item.daysUntilExpiry} ngày</span>
                        )}
                      </TableCell>
                      <TableCell className="text-center">{getStatusBadge(item.status, item.daysUntilExpiry)}</TableCell>
                      <TableCell className="text-right text-slate-600">{item.currentStock}</TableCell>
                      <TableCell className="text-slate-600">{item.lotNumber || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-12 text-slate-500">
                <Calendar className="w-12 h-12 mx-auto mb-4 text-green-500" />
                <p>Không có sản phẩm sắp hết hạn</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
