import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from "recharts";
import {
  FileText,
  Download,
  TrendingUp,
  TrendingDown,
  Target,
  DollarSign,
  ShoppingCart,
  Calendar,
  Activity,
  CheckCircle2,
  Loader2,
  FileSpreadsheet,
} from "lucide-react";
import * as XLSX from "xlsx";

interface Campaign {
  id: string;
  name: string;
  type: string;
  status: string;
  startDate?: Date | null;
  endDate?: Date | null;
}

interface CampaignReportModalProps {
  open: boolean;
  onClose: () => void;
  campaign: Campaign | null;
}

interface PerformanceReport {
  reportType: string;
  generatedAt: string;
  campaign: any;
  summary: {
    totalDays: number;
    completedDays: number;
    progressPercent: number;
    targetRevenue: number;
    actualRevenue: number;
    revenueProgress: number;
    targetOrders: number;
    actualOrders: number;
    ordersProgress: number;
    avgDailyRevenue: number;
    avgDailyOrders: number;
    avgOrderValue: number;
  };
  dailyBreakdown: Array<{
    date: string;
    targetRevenue: number;
    actualRevenue: number;
    targetOrders: number;
    actualOrders: number;
    status: string;
    revenueProgress: number;
    ordersProgress: number;
  }>;
  orderStats: Array<{
    date: string;
    orderCount: number;
    revenue: number;
    avgOrderValue: number;
  }>;
}

interface RoiReport {
  reportType: string;
  generatedAt: string;
  campaign: any;
  performance: {
    current: { period: string; revenue: number; orders: number; avgOrderValue: number };
    prior: { period: string; revenue: number; orders: number; avgOrderValue: number };
    growth: { revenueGrowth: number; ordersGrowth: number; revenueIncrease: number; ordersIncrease: number };
  };
  roi: {
    estimatedCost: number;
    netRevenue: number;
    netProfit: number;
    roiPercent: number;
    costPerOrder: number;
  };
  actions: { total: number; completed: number; completionRate: number };
}

interface ActionReport {
  reportType: string;
  generatedAt: string;
  period: { startDate: string; days: number };
  summary: {
    totalActions: number;
    successRate: number;
    overallAvgEffectiveness: number;
    actionTypesCount: number;
  };
  byActionType: Array<{
    actionType: string;
    total: number;
    success: number;
    failure: number;
    partial: number;
    successRate: number;
    avgEffectiveness: number;
  }>;
  topPerformingActions: Array<{
    actionTaken: string;
    actionType: string;
    effectivenessScore: number;
    timestamp: string;
  }>;
  recommendations: string[];
}

const ACTION_TYPE_LABELS: Record<string, string> = {
  inventory: "Tồn kho",
  pricing: "Định giá",
  marketing: "Marketing",
  promotion: "Khuyến mãi",
  strategic: "Chiến lược",
};

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
};

export function CampaignReportModal({ open, onClose, campaign }: CampaignReportModalProps) {
  const [activeTab, setActiveTab] = useState("performance");
  const [loading, setLoading] = useState(false);
  const [performanceReport, setPerformanceReport] = useState<PerformanceReport | null>(null);
  const [roiReport, setRoiReport] = useState<RoiReport | null>(null);
  const [actionReport, setActionReport] = useState<ActionReport | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  useEffect(() => {
    if (open && campaign) {
      fetchReports();
    }
  }, [open, campaign]);

  const fetchReports = async () => {
    if (!campaign) return;
    setLoading(true);

    try {
      const [perfRes, roiRes, actionRes] = await Promise.all([
        fetch(`/api/strategy/reports/campaign-performance/${campaign.id}`, { credentials: "include" }),
        fetch(`/api/strategy/reports/roi-analysis/${campaign.id}`, { credentials: "include" }),
        fetch(`/api/strategy/reports/action-effectiveness?campaignId=${campaign.id}`, { credentials: "include" }),
      ]);

      if (perfRes.ok) setPerformanceReport(await perfRes.json());
      if (roiRes.ok) setRoiReport(await roiRes.json());
      if (actionRes.ok) setActionReport(await actionRes.json());
    } catch (error) {
      console.error("Failed to fetch reports:", error);
    } finally {
      setLoading(false);
    }
  };

  const exportToExcel = async () => {
    if (!campaign) return;
    setExportingExcel(true);

    try {
      const workbook = XLSX.utils.book_new();

      // Performance sheet
      if (performanceReport) {
        const perfData = [
          ["BÁO CÁO HIỆU QUẢ CHIẾN DỊCH", "", "", ""],
          ["Chiến dịch:", campaign.name, "", ""],
          ["Thời gian tạo:", new Date().toLocaleString("vi-VN"), "", ""],
          ["", "", "", ""],
          ["TỔNG QUAN", "", "", ""],
          ["Tổng ngày", "Hoàn thành", "Doanh thu mục tiêu", "Doanh thu thực"],
          [
            performanceReport.summary.totalDays,
            performanceReport.summary.completedDays,
            performanceReport.summary.targetRevenue,
            performanceReport.summary.actualRevenue,
          ],
          ["", "", "", ""],
          ["CHI TIẾT THEO NGÀY", "", "", ""],
          ["Ngày", "DT mục tiêu", "DT thực", "Tiến độ (%)"],
          ...performanceReport.dailyBreakdown.map((d) => [
            new Date(d.date).toLocaleDateString("vi-VN"),
            d.targetRevenue,
            d.actualRevenue,
            Math.round(d.revenueProgress),
          ]),
        ];
        const perfSheet = XLSX.utils.aoa_to_sheet(perfData);
        XLSX.utils.book_append_sheet(workbook, perfSheet, "Hiệu quả");
      }

      // ROI sheet
      if (roiReport) {
        const roiData = [
          ["PHÂN TÍCH ROI", "", "", ""],
          ["", "", "", ""],
          ["HIỆU SUẤT", "", "", ""],
          ["Kỳ hiện tại", "Doanh thu", roiReport.performance.current.revenue, ""],
          ["", "Đơn hàng", roiReport.performance.current.orders, ""],
          ["Kỳ trước", "Doanh thu", roiReport.performance.prior.revenue, ""],
          ["", "Đơn hàng", roiReport.performance.prior.orders, ""],
          ["", "", "", ""],
          ["TĂNG TRƯỞNG", "", "", ""],
          ["Tăng trưởng doanh thu", roiReport.performance.growth.revenueGrowth + "%", "", ""],
          ["Tăng trưởng đơn hàng", roiReport.performance.growth.ordersGrowth + "%", "", ""],
          ["", "", "", ""],
          ["ROI", "", "", ""],
          ["Chi phí ước tính", roiReport.roi.estimatedCost, "", ""],
          ["Doanh thu ròng", roiReport.roi.netRevenue, "", ""],
          ["Lợi nhuận ròng", roiReport.roi.netProfit, "", ""],
          ["ROI (%)", roiReport.roi.roiPercent, "", ""],
        ];
        const roiSheet = XLSX.utils.aoa_to_sheet(roiData);
        XLSX.utils.book_append_sheet(workbook, roiSheet, "Phân tích ROI");
      }

      // Actions sheet
      if (actionReport) {
        const actionData = [
          ["BÁO CÁO HIỆU QUẢ HÀNH ĐỘNG", "", "", ""],
          ["", "", "", ""],
          ["TỔNG QUAN", "", "", ""],
          ["Tổng số actions", actionReport.summary.totalActions, "", ""],
          ["Tỷ lệ thành công", actionReport.summary.successRate + "%", "", ""],
          ["Điểm hiệu quả TB", actionReport.summary.overallAvgEffectiveness, "", ""],
          ["", "", "", ""],
          ["THEO LOẠI ACTION", "", "", ""],
          ["Loại", "Tổng", "Thành công", "Tỷ lệ (%)"],
          ...actionReport.byActionType.map((a) => [
            ACTION_TYPE_LABELS[a.actionType] || a.actionType,
            a.total,
            a.success,
            a.successRate,
          ]),
          ["", "", "", ""],
          ["KHUYẾN NGHỊ", "", "", ""],
          ...actionReport.recommendations.map((r) => [r, "", "", ""]),
        ];
        const actionSheet = XLSX.utils.aoa_to_sheet(actionData);
        XLSX.utils.book_append_sheet(workbook, actionSheet, "Hành động");
      }

      // Download
      XLSX.writeFile(workbook, `Bao-cao-${campaign.name.replace(/\s+/g, "-")}-${new Date().toISOString().split("T")[0]}.xlsx`);
    } catch (error) {
      console.error("Failed to export Excel:", error);
    } finally {
      setExportingExcel(false);
    }
  };

  const exportToPdf = async () => {
    if (!campaign) return;
    setExportingPdf(true);

    try {
      // Dynamic import for jspdf
      const { default: jsPDF } = await import("jspdf");
      const { default: autoTable } = await import("jspdf-autotable");

      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      let yPos = 20;

      // Title
      doc.setFontSize(18);
      doc.text("BAO CAO CHIEN DICH", pageWidth / 2, yPos, { align: "center" });
      yPos += 10;

      doc.setFontSize(14);
      doc.text(campaign.name, pageWidth / 2, yPos, { align: "center" });
      yPos += 15;

      doc.setFontSize(10);
      doc.text(`Ngay tao: ${new Date().toLocaleString("vi-VN")}`, 14, yPos);
      yPos += 15;

      // Performance Summary
      if (performanceReport) {
        doc.setFontSize(12);
        doc.text("1. HIEU QUA CHIEN DICH", 14, yPos);
        yPos += 10;

        const perfTableData = [
          ["Chi tieu", "Gia tri"],
          ["Tong ngay", performanceReport.summary.totalDays.toString()],
          ["Ngay hoan thanh", performanceReport.summary.completedDays.toString()],
          ["Doanh thu muc tieu", formatCurrency(performanceReport.summary.targetRevenue)],
          ["Doanh thu thuc", formatCurrency(performanceReport.summary.actualRevenue)],
          ["Tien do (%)", performanceReport.summary.revenueProgress.toString() + "%"],
        ];

        autoTable(doc, {
          startY: yPos,
          head: [perfTableData[0]],
          body: perfTableData.slice(1),
          theme: "grid",
          headStyles: { fillColor: [59, 130, 246] },
        });

        yPos = (doc as any).lastAutoTable.finalY + 15;
      }

      // ROI Summary
      if (roiReport && yPos < 250) {
        doc.setFontSize(12);
        doc.text("2. PHAN TICH ROI", 14, yPos);
        yPos += 10;

        const roiTableData = [
          ["Chi tieu", "Gia tri"],
          ["Tang truong doanh thu", roiReport.performance.growth.revenueGrowth + "%"],
          ["Tang truong don hang", roiReport.performance.growth.ordersGrowth + "%"],
          ["Doanh thu rong", formatCurrency(roiReport.roi.netRevenue)],
          ["ROI", roiReport.roi.roiPercent + "%"],
        ];

        autoTable(doc, {
          startY: yPos,
          head: [roiTableData[0]],
          body: roiTableData.slice(1),
          theme: "grid",
          headStyles: { fillColor: [34, 197, 94] },
        });

        yPos = (doc as any).lastAutoTable.finalY + 15;
      }

      // Action Summary
      if (actionReport && yPos < 250) {
        doc.setFontSize(12);
        doc.text("3. HIEU QUA HANH DONG", 14, yPos);
        yPos += 10;

        const actionTableData = [
          ["Loai", "Tong", "Thanh cong", "Ty le (%)"],
          ...actionReport.byActionType.map((a) => [
            ACTION_TYPE_LABELS[a.actionType] || a.actionType,
            a.total.toString(),
            a.success.toString(),
            a.successRate.toString() + "%",
          ]),
        ];

        autoTable(doc, {
          startY: yPos,
          head: [actionTableData[0]],
          body: actionTableData.slice(1),
          theme: "grid",
          headStyles: { fillColor: [139, 92, 246] },
        });
      }

      // Save
      doc.save(`Bao-cao-${campaign.name.replace(/\s+/g, "-")}-${new Date().toISOString().split("T")[0]}.pdf`);
    } catch (error) {
      console.error("Failed to export PDF:", error);
    } finally {
      setExportingPdf(false);
    }
  };

  if (!campaign) return null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-teal-600" />
              Báo cáo chiến dịch: {campaign.name}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={exportToExcel}
                disabled={exportingExcel || loading}
              >
                {exportingExcel ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-4 h-4 mr-2" />
                )}
                Excel
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={exportToPdf}
                disabled={exportingPdf || loading}
              >
                {exportingPdf ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 mr-2" />
                )}
                PDF
              </Button>
            </div>
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
          </div>
        ) : (
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="performance" className="flex items-center gap-2">
                <Activity className="w-4 h-4" />
                Hiệu quả
              </TabsTrigger>
              <TabsTrigger value="roi" className="flex items-center gap-2">
                <DollarSign className="w-4 h-4" />
                ROI
              </TabsTrigger>
              <TabsTrigger value="actions" className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Hành động
              </TabsTrigger>
            </TabsList>

            {/* Performance Tab */}
            <TabsContent value="performance" className="space-y-4">
              {performanceReport ? (
                <>
                  {/* Summary Cards */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card>
                      <CardContent className="p-4">
                        <div className="flex items-center gap-2 text-slate-600 mb-1">
                          <Calendar className="w-4 h-4" />
                          <span className="text-sm">Tiến độ</span>
                        </div>
                        <p className="text-2xl font-bold">
                          {performanceReport.summary.progressPercent}%
                        </p>
                        <p className="text-xs text-slate-500">
                          {performanceReport.summary.completedDays}/{performanceReport.summary.totalDays} ngày
                        </p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4">
                        <div className="flex items-center gap-2 text-slate-600 mb-1">
                          <DollarSign className="w-4 h-4" />
                          <span className="text-sm">Doanh thu</span>
                        </div>
                        <p className="text-2xl font-bold text-green-600">
                          {formatCurrency(performanceReport.summary.actualRevenue)}
                        </p>
                        <p className="text-xs text-slate-500">
                          Mục tiêu: {formatCurrency(performanceReport.summary.targetRevenue)}
                        </p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4">
                        <div className="flex items-center gap-2 text-slate-600 mb-1">
                          <ShoppingCart className="w-4 h-4" />
                          <span className="text-sm">Đơn hàng</span>
                        </div>
                        <p className="text-2xl font-bold">
                          {performanceReport.summary.actualOrders}
                        </p>
                        <p className="text-xs text-slate-500">
                          Mục tiêu: {performanceReport.summary.targetOrders}
                        </p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4">
                        <div className="flex items-center gap-2 text-slate-600 mb-1">
                          <Target className="w-4 h-4" />
                          <span className="text-sm">Tiến độ DT</span>
                        </div>
                        <p className={`text-2xl font-bold ${
                          performanceReport.summary.revenueProgress >= 100 ? "text-green-600" :
                          performanceReport.summary.revenueProgress >= 70 ? "text-yellow-600" :
                          "text-red-600"
                        }`}>
                          {performanceReport.summary.revenueProgress}%
                        </p>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Chart */}
                  {performanceReport.dailyBreakdown.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-sm font-medium">Doanh thu theo ngày</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="h-[300px]">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={performanceReport.dailyBreakdown.slice(0, 14)}>
                              <CartesianGrid strokeDasharray="3 3" />
                              <XAxis 
                                dataKey="date" 
                                tickFormatter={(v) => new Date(v).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })}
                              />
                              <YAxis tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`} />
                              <Tooltip 
                                formatter={(v: number) => formatCurrency(v)}
                                labelFormatter={(l) => new Date(l).toLocaleDateString("vi-VN")}
                              />
                              <Legend />
                              <Bar dataKey="targetRevenue" name="Mục tiêu" fill="#94a3b8" />
                              <Bar dataKey="actualRevenue" name="Thực tế" fill="#3b82f6" />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  Không có dữ liệu hiệu quả
                </div>
              )}
            </TabsContent>

            {/* ROI Tab */}
            <TabsContent value="roi" className="space-y-4">
              {roiReport ? (
                <>
                  {/* Growth Cards */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card>
                      <CardContent className="p-4">
                        <div className="flex items-center gap-2 text-slate-600 mb-1">
                          {roiReport.performance.growth.revenueGrowth >= 0 ? (
                            <TrendingUp className="w-4 h-4 text-green-600" />
                          ) : (
                            <TrendingDown className="w-4 h-4 text-red-600" />
                          )}
                          <span className="text-sm">Tăng trưởng DT</span>
                        </div>
                        <p className={`text-2xl font-bold ${
                          roiReport.performance.growth.revenueGrowth >= 0 ? "text-green-600" : "text-red-600"
                        }`}>
                          {roiReport.performance.growth.revenueGrowth > 0 ? "+" : ""}
                          {roiReport.performance.growth.revenueGrowth}%
                        </p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4">
                        <div className="flex items-center gap-2 text-slate-600 mb-1">
                          {roiReport.performance.growth.ordersGrowth >= 0 ? (
                            <TrendingUp className="w-4 h-4 text-green-600" />
                          ) : (
                            <TrendingDown className="w-4 h-4 text-red-600" />
                          )}
                          <span className="text-sm">Tăng trưởng ĐH</span>
                        </div>
                        <p className={`text-2xl font-bold ${
                          roiReport.performance.growth.ordersGrowth >= 0 ? "text-green-600" : "text-red-600"
                        }`}>
                          {roiReport.performance.growth.ordersGrowth > 0 ? "+" : ""}
                          {roiReport.performance.growth.ordersGrowth}%
                        </p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4">
                        <div className="flex items-center gap-2 text-slate-600 mb-1">
                          <DollarSign className="w-4 h-4" />
                          <span className="text-sm">Doanh thu ròng</span>
                        </div>
                        <p className={`text-2xl font-bold ${
                          roiReport.roi.netRevenue >= 0 ? "text-green-600" : "text-red-600"
                        }`}>
                          {formatCurrency(roiReport.roi.netRevenue)}
                        </p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4">
                        <div className="flex items-center gap-2 text-slate-600 mb-1">
                          <Target className="w-4 h-4" />
                          <span className="text-sm">ROI</span>
                        </div>
                        <p className={`text-2xl font-bold ${
                          roiReport.roi.roiPercent >= 0 ? "text-green-600" : "text-red-600"
                        }`}>
                          {roiReport.roi.roiPercent}%
                        </p>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Comparison */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-sm font-medium flex items-center gap-2">
                          <Badge variant="outline" className="bg-blue-50">Kỳ hiện tại</Badge>
                          {roiReport.performance.current.period}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        <div className="flex justify-between">
                          <span className="text-slate-600">Doanh thu:</span>
                          <span className="font-bold">{formatCurrency(roiReport.performance.current.revenue)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">Đơn hàng:</span>
                          <span className="font-bold">{roiReport.performance.current.orders}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">Giá trị TB:</span>
                          <span className="font-bold">{formatCurrency(roiReport.performance.current.avgOrderValue)}</span>
                        </div>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-sm font-medium flex items-center gap-2">
                          <Badge variant="outline" className="bg-gray-50">Kỳ trước</Badge>
                          {roiReport.performance.prior.period}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        <div className="flex justify-between">
                          <span className="text-slate-600">Doanh thu:</span>
                          <span className="font-bold">{formatCurrency(roiReport.performance.prior.revenue)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">Đơn hàng:</span>
                          <span className="font-bold">{roiReport.performance.prior.orders}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600">Giá trị TB:</span>
                          <span className="font-bold">{formatCurrency(roiReport.performance.prior.avgOrderValue)}</span>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* Actions completion */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm font-medium">Hoàn thành actions</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center gap-4">
                        <div className="flex-1">
                          <div className="flex justify-between mb-1">
                            <span className="text-sm text-slate-600">Tiến độ</span>
                            <span className="text-sm font-bold">{roiReport.actions.completionRate}%</span>
                          </div>
                          <div className="w-full bg-slate-200 rounded-full h-2">
                            <div 
                              className="bg-teal-500 h-2 rounded-full"
                              style={{ width: `${roiReport.actions.completionRate}%` }}
                            />
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-bold">{roiReport.actions.completed}/{roiReport.actions.total}</p>
                          <p className="text-xs text-slate-500">actions hoàn thành</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  Không có dữ liệu ROI
                </div>
              )}
            </TabsContent>

            {/* Actions Tab */}
            <TabsContent value="actions" className="space-y-4">
              {actionReport ? (
                <>
                  {/* Summary */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Card>
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-teal-600">{actionReport.summary.totalActions}</p>
                        <p className="text-sm text-slate-600">Tổng actions</p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-green-600">{actionReport.summary.successRate}%</p>
                        <p className="text-sm text-slate-600">Tỷ lệ thành công</p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-purple-600">{actionReport.summary.overallAvgEffectiveness}</p>
                        <p className="text-sm text-slate-600">Điểm hiệu quả TB</p>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold">{actionReport.summary.actionTypesCount}</p>
                        <p className="text-sm text-slate-600">Loại action</p>
                      </CardContent>
                    </Card>
                  </div>

                  {/* By Action Type */}
                  {actionReport.byActionType.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-sm font-medium">Hiệu quả theo loại</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="h-[250px]">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart 
                              data={actionReport.byActionType} 
                              layout="vertical"
                              margin={{ left: 80 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" />
                              <XAxis type="number" domain={[0, 100]} />
                              <YAxis 
                                dataKey="actionType" 
                                type="category"
                                tickFormatter={(v) => ACTION_TYPE_LABELS[v] || v}
                              />
                              <Tooltip />
                              <Bar dataKey="successRate" name="Tỷ lệ thành công (%)" fill="#22c55e" />
                              <Bar dataKey="avgEffectiveness" name="Điểm hiệu quả" fill="#8b5cf6" />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Recommendations */}
                  {actionReport.recommendations.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-sm font-medium">Khuyến nghị</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ul className="space-y-2">
                          {actionReport.recommendations.map((rec, idx) => (
                            <li key={idx} className="text-sm p-2 bg-slate-50 rounded">
                              {rec}
                            </li>
                          ))}
                        </ul>
                      </CardContent>
                    </Card>
                  )}

                  {/* Top Performers */}
                  {actionReport.topPerformingActions.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-sm font-medium">Top actions hiệu quả</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-2">
                          {actionReport.topPerformingActions.slice(0, 5).map((action, idx) => (
                            <div key={idx} className="flex items-center justify-between p-2 bg-green-50 rounded">
                              <div>
                                <p className="font-medium text-sm">{action.actionTaken}</p>
                                <p className="text-xs text-slate-500">
                                  {ACTION_TYPE_LABELS[action.actionType] || action.actionType}
                                </p>
                              </div>
                              <Badge className="bg-green-600">
                                {action.effectivenessScore}/100
                              </Badge>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  Không có dữ liệu hành động
                </div>
              )}
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
