import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import MainLayout from "@/components/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  DollarSign,
  ShoppingCart,
  Package,
  TrendingUp,
  RefreshCw,
  Calendar,
  CreditCard,
  Wallet,
  ArrowUpDown,
  FileText,
  Receipt,
  RotateCcw,
} from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

interface DailyReportResponse {
  reportDate: string;
  summary: {
    totalRevenue: number;
    totalCost: number;
    profit: number;
  };
  paymentMethods: {
    cash: number;
    transfer: number;
    card: number;
    wallet: number;
    points: number;
    voucher: number;
    debt: number;
    debtPaid: number;
  };
  salesSummary: {
    pendingOrders: number;
    pendingValue: number;
    pendingQuantity: number;
  };
  invoices: {
    count: number;
    value: number;
    quantity: number;
  };
  returns: {
    count: number;
    value: number;
    quantity: number;
  };
  sourceBreakdown: {
    POS: number;
    Shopee: number;
    Website: number;
    Other: number;
  };
  orderCount: {
    completed: number;
    pending: number;
    cancelled: number;
  };
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(amount) + " đ";
}

function formatNumber(num: number): string {
  return new Intl.NumberFormat("vi-VN").format(num);
}

export default function DailyReportPage() {
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const { toast } = useToast();

  const { data, refetch, isLoading, error } = useQuery<DailyReportResponse>({
    queryKey: ["daily-report", selectedDate],
    queryFn: async () => {
      const res = await apiRequest("GET", `/api/reports/daily?date=${selectedDate}`);
      return res.json();
    },
  });

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedDate(e.target.value);
  };

  const handleRefresh = () => {
    refetch();
    toast({
      title: "Đã làm mới",
      description: "Dữ liệu báo cáo đã được cập nhật",
    });
  };

  const report = data;

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">
              Báo Cáo Theo Ngày
            </h1>
            <p className="text-slate-500 mt-1">
              Báo cáo tổng hợp doanh thu theo ngày
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="date-select">Ngày báo cáo:</Label>
              <Input
                id="date-select"
                type="date"
                value={selectedDate}
                onChange={handleDateChange}
                className="w-48"
              />
            </div>
            <Button onClick={handleRefresh} variant="outline" size="icon">
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-500 mx-auto" />
            <p className="text-slate-500 mt-4">Đang tải dữ liệu...</p>
          </div>
        ) : error ? (
          <Card className="border-red-200 bg-red-50">
            <CardContent className="py-6">
              <p className="text-red-600">Lỗi tải dữ liệu: {(error as Error).message}</p>
            </CardContent>
          </Card>
        ) : report ? (
          <>
            {/* Tổng kết thu chi */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <DollarSign className="h-5 w-5 text-green-600" />
                  Tổng Kết Thu Chi
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-1">
                    <p className="text-sm text-slate-500">Tổng thu</p>
                    <p className="text-2xl font-bold text-green-600">
                      {formatCurrency(report.summary.totalRevenue)}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-slate-500">Tổng chi</p>
                    <p className="text-2xl font-bold text-red-600">
                      {formatCurrency(report.summary.totalCost)}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-slate-500">Lợi nhuận (Thu - Chi)</p>
                    <p className="text-2xl font-bold text-teal-600">
                      {formatCurrency(report.summary.profit)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Phương thức thanh toán */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-teal-600" />
                  Phương Thức Thanh Toán
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                  <PaymentMethodItem
                    label="Tiền mặt"
                    amount={report.paymentMethods.cash}
                    icon={<Wallet className="h-4 w-4" />}
                  />
                  <PaymentMethodItem
                    label="Chuyển khoản"
                    amount={report.paymentMethods.transfer}
                    icon={<ArrowUpDown className="h-4 w-4" />}
                  />
                  <PaymentMethodItem
                    label="Thẻ"
                    amount={report.paymentMethods.card}
                    icon={<CreditCard className="h-4 w-4" />}
                  />
                  <PaymentMethodItem
                    label="Ví"
                    amount={report.paymentMethods.wallet}
                    icon={<Wallet className="h-4 w-4" />}
                  />
                  <PaymentMethodItem
                    label="Công nợ"
                    amount={report.paymentMethods.debt}
                    icon={<ShoppingCart className="h-4 w-4" />}
                  />
                  <PaymentMethodItem
                    label="Đã trả công nợ"
                    amount={report.paymentMethods.debtPaid}
                    icon={<TrendingUp className="h-4 w-4" />}
                  />
                </div>
              </CardContent>
            </Card>

            {/* Tổng kết bán hàng & Hóa đơn */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Đặt hàng */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ShoppingCart className="h-5 w-5 text-orange-600" />
                    Tổng Kết Bán Hàng (Đặt hàng)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center py-2 border-b">
                      <span className="text-slate-600">Đặt hàng</span>
                      <span className="font-semibold">
                        {formatNumber(report.salesSummary.pendingOrders)} đơn
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b">
                      <span className="text-slate-600">Giá trị</span>
                      <span className="font-semibold text-teal-600">
                        {formatCurrency(report.salesSummary.pendingValue)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-2">
                      <span className="text-slate-600">SL sản phẩm</span>
                      <span className="font-semibold">
                        {formatNumber(report.salesSummary.pendingQuantity)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Hóa đơn */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Receipt className="h-5 w-5 text-green-600" />
                    Hóa Đơn
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center py-2 border-b">
                      <span className="text-slate-600">Số lượng hóa đơn</span>
                      <span className="font-semibold">
                        {formatNumber(report.invoices.count)} hóa đơn
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b">
                      <span className="text-slate-600">Giá trị</span>
                      <span className="font-semibold text-green-600">
                        {formatCurrency(report.invoices.value)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-2">
                      <span className="text-slate-600">SL sản phẩm</span>
                      <span className="font-semibold">
                        {formatNumber(report.invoices.quantity)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Phiếu trả */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <RotateCcw className="h-5 w-5 text-red-600" />
                  Phiếu Trả Hàng
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-1">
                    <p className="text-sm text-slate-500">Số phiếu trả</p>
                    <p className="text-xl font-bold">
                      {formatNumber(report.returns.count)} phiếu
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-slate-500">Giá trị trả</p>
                    <p className="text-xl font-bold text-red-600">
                      {formatCurrency(report.returns.value)}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-slate-500">SL sản phẩm trả</p>
                    <p className="text-xl font-bold">
                      {formatNumber(report.returns.quantity)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Phân bổ theo kênh bán hàng */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-purple-600" />
                  Phân Bổ Theo Kênh Bán Hàng
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="text-center p-4 bg-blue-50 rounded-lg">
                    <p className="text-sm text-slate-500 mb-1">POS</p>
                    <p className="text-2xl font-bold text-teal-600">
                      {formatNumber(report.sourceBreakdown.POS)}
                    </p>
                  </div>
                  <div className="text-center p-4 bg-orange-50 rounded-lg">
                    <p className="text-sm text-slate-500 mb-1">Shopee</p>
                    <p className="text-2xl font-bold text-orange-600">
                      {formatNumber(report.sourceBreakdown.Shopee)}
                    </p>
                  </div>
                  <div className="text-center p-4 bg-green-50 rounded-lg">
                    <p className="text-sm text-slate-500 mb-1">Website</p>
                    <p className="text-2xl font-bold text-green-600">
                      {formatNumber(report.sourceBreakdown.Website)}
                    </p>
                  </div>
                  <div className="text-center p-4 bg-purple-50 rounded-lg">
                    <p className="text-sm text-slate-500 mb-1">Khác</p>
                    <p className="text-2xl font-bold text-purple-600">
                      {formatNumber(report.sourceBreakdown.Other)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Thống kê trạng thái đơn hàng */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Package className="h-5 w-5 text-indigo-600" />
                  Thống Kết Trạng Thái Đơn Hàng
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="flex items-center gap-4 p-4 bg-green-50 rounded-lg">
                    <div className="bg-green-500 text-white p-3 rounded-full">
                      <ShoppingCart className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm text-slate-500">Hoàn thành</p>
                      <p className="text-xl font-bold text-green-600">
                        {formatNumber(report.orderCount.completed)} đơn
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 p-4 bg-orange-50 rounded-lg">
                    <div className="bg-orange-500 text-white p-3 rounded-full">
                      <Calendar className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm text-slate-500">Chờ xử lý</p>
                      <p className="text-xl font-bold text-orange-600">
                        {formatNumber(report.orderCount.pending)} đơn
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 p-4 bg-red-50 rounded-lg">
                    <div className="bg-red-500 text-white p-3 rounded-full">
                      <RotateCcw className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm text-slate-500">Đã hủy</p>
                      <p className="text-xl font-bold text-red-600">
                        {formatNumber(report.orderCount.cancelled)} đơn
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </MainLayout>
  );
}

function PaymentMethodItem({
  label,
  amount,
  icon,
}: {
  label: string;
  amount: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="text-center p-3 bg-slate-50 rounded-lg">
      <div className="flex justify-center mb-2 text-slate-400">{icon}</div>
      <p className="text-xs text-slate-500 mb-1">{label}</p>
      <p className={`text-lg font-bold ${amount > 0 ? "text-green-600" : "text-slate-400"}`}>
        {formatCurrency(amount)}
      </p>
    </div>
  );
}
