import { useState, useMemo } from "react";
import { useLocation } from "wouter";
import MainLayout from "@/components/MainLayout";
import { useOrders, Order } from "@/contexts/OrderContext";
import BulkOrdersModal from "@/components/BulkOrdersModal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Search, Eye, Trash2, Banknote, CreditCard, Smartphone, ChevronLeft, Printer, RotateCcw, FileText, CheckCircle, Upload } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

const paymentMethodIcons: Record<string, React.ReactNode> = {
  cash: <Banknote className="w-4 h-4" />,
  card: <CreditCard className="w-4 h-4" />,
  transfer: <Smartphone className="w-4 h-4" />,
  debt: <FileText className="w-4 h-4" />,
};

const paymentMethodLabels: Record<string, string> = {
  cash: "Tiền mặt",
  card: "Thẻ tín dụng",
  transfer: "Chuyển khoản",
  debt: "Công nợ",
};

const sourceLabels: Record<string, string> = {
  POS: "Cửa hàng",
  Shopee: "Shopee",
  Website: "Website",
  Other: "Khác",
};

export default function Orders() {
  const [, navigate] = useLocation();
  const { orders, deleteOrder, returnOrder, isLoading, error } = useOrders();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  // Bulk Orders Modal state
  const [isBulkOrdersModalOpen, setIsBulkOrdersModalOpen] = useState(false);

  // Debt Settlement Modal state
  const [isDebtModalOpen, setIsDebtModalOpen] = useState(false);
  const [debtModalOrderId, setDebtModalOrderId] = useState<string | null>(null);
  const [debtPaymentAmount, setDebtPaymentAmount] = useState("");
  const [isProcessingDebt, setIsProcessingDebt] = useState(false);

  const closeDebtModal = () => {
    setIsDebtModalOpen(false);
    setDebtModalOrderId(null);
    setDebtPaymentAmount("");
  };

  const handleSettleDebt = async (orderId: string) => {
    setIsProcessingDebt(true);
    try {
      await apiRequest("POST", `/api/orders/${orderId}/settle-debt`, {
        paidAmount: Number(debtPaymentAmount),
        complete: false // partial payment
      });
      toast({
        title: "Thành công",
        description: "Đã cập nhật thanh toán công nợ",
      });
      closeDebtModal();
      // Orders will be refetched by OrderContext
    } catch (error: any) {
      toast({
        title: "Lỗi",
        description: error.message || "Không thể cập nhật công nợ",
        variant: "destructive",
      });
    } finally {
      setIsProcessingDebt(false);
    }
  };

  // Filter orders
  const filteredOrders = useMemo(() => {
    if (!orders || orders.length === 0) {
      return [];
    }
    return orders.filter((order) => {
      const matchesSearch =
        order.orderId.toLowerCase().includes(searchTerm.toLowerCase()) ||
        order.customerName.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesPayment =
        selectedPaymentMethod === "all" || order.paymentMethod === selectedPaymentMethod;

      // Date range filter
      let matchesDate = true;
      if (startDate || endDate) {
        const orderDate = new Date(order.timestamp);
        orderDate.setHours(0, 0, 0, 0); // Reset time to midnight

        if (startDate) {
          const start = new Date(startDate);
          start.setHours(0, 0, 0, 0);
          if (orderDate < start) matchesDate = false;
        }
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
          if (orderDate > end) matchesDate = false;
        }
      }

      return matchesSearch && matchesPayment && matchesDate;
    });
  }, [orders, searchTerm, selectedPaymentMethod, startDate, endDate]);

  // Get unique payment methods for filter
  const paymentMethods = useMemo(() => {
    if (!orders || orders.length === 0) {
      return [];
    }
    return Array.from(new Set(orders.map((o) => o.paymentMethod)));
  }, [orders]);

  const handleDeleteOrder = (orderId: string) => {
    deleteOrder(orderId);
    toast({
      title: "Thành công",
      description: "Đã xóa đơn hàng",
    });
  };

  const handleReturnOrder = async (orderId: string) => {
    try {
      console.log('[handleReturnOrder] Starting return for order:', orderId);
      await returnOrder(orderId);
      setSelectedOrderId(null); // Go back to list view
      toast({
        title: "Thành công",
        description: "Đã trả hàng về kho",
      });
      console.log('[handleReturnOrder] Return completed successfully');
    } catch (error: any) {
      console.error('[handleReturnOrder] Error:', error);
      toast({
        title: "Lỗi",
        description: error.message || "Không thể trả hàng",
        variant: "destructive",
      });
    }
  };

  const selectedOrder = selectedOrderId
    ? (orders || []).find((o) => o.orderId === selectedOrderId)
    : null;

  // Error state
  if (error) {
    return (
      <MainLayout>
        <div className="p-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-8 text-center max-w-lg mx-auto">
            <div className="text-red-600 mb-4">
              <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-red-900 mb-2">Không thể tải đơn hàng</h3>
            <p className="text-red-700 mb-4">
              {error.message || "Đã có lỗi xảy ra khi tải dữ liệu. Vui lòng thử lại."}
            </p>
            <div className="flex gap-3 justify-center">
              <Button
                onClick={() => window.location.reload()}
                className="bg-red-600 hover:bg-red-700"
              >
                Tải lại trang
              </Button>
              <Button
                variant="outline"
                onClick={() => navigate("/")}
              >
                Về trang chủ
              </Button>
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  // Loading state
  if (isLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600 mx-auto mb-4"></div>
            <p className="text-slate-600">Đang tải đơn hàng...</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  // Detail View
  if (selectedOrder) {
    return (
      <>
        <MainLayout>
          <div className="space-y-6">
            {/* Header with Back Button */}
            <div className="flex items-center gap-4">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setSelectedOrderId(null)}
                data-testid="button-back-orders"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <div className="flex-1">
                <h1 className="text-3xl font-bold text-slate-900">Chi tiết đơn hàng</h1>
                <p className="text-slate-600 mt-1">{selectedOrder.orderId}</p>
              </div>
              {/* Status Badge */}
              {selectedOrder.status === "cancelled" && (
                <Badge className="bg-red-100 text-red-700 px-3 py-1">Đã trả hàng</Badge>
              )}
            </div>

            {/* Order Information */}
            <div className="grid grid-cols-2 gap-6">
              {/* Left - Order Summary */}
              <Card className="border-slate-200">
                <CardHeader>
                  <CardTitle className="text-lg">Thông tin đơn hàng</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <p className="text-sm text-slate-600">Mã đơn hàng</p>
                    <p className="font-semibold text-slate-900">{selectedOrder.orderId}</p>
                  </div>
                  <div>
                    <p className="text-sm text-slate-600">Khách hàng</p>
                    <p className="font-semibold text-slate-900">{selectedOrder.customerName}</p>
                  </div>
                  <div>
                    <p className="text-sm text-slate-600">Thời gian</p>
                    <p className="font-semibold text-slate-900">
                      {new Date(selectedOrder.timestamp).toLocaleString("vi-VN")}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-slate-600">Phương thức thanh toán</p>
                    <div className="flex items-center gap-2 mt-1">
                      {paymentMethodIcons[selectedOrder.paymentMethod]}
                      <p className="font-semibold text-slate-900">
                        {paymentMethodLabels[selectedOrder.paymentMethod]}
                      </p>
                    </div>
                  </div>
                  <div>
                    <p className="text-sm text-slate-600">Kênh bán hàng</p>
                    <p className="font-semibold text-slate-900 mt-1">
                      {sourceLabels[selectedOrder.source || "POS"]}
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Right - Order Totals */}
              <Card className="border-slate-200">
                <CardHeader>
                  <CardTitle className="text-lg">Chi tiết thanh toán</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Tổng đơn hàng:</span>
                    <span className="font-semibold text-slate-900">
                      {selectedOrder.total.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                  <div className="border-t border-slate-200 pt-4 flex justify-between">
                    <span className="text-lg font-bold text-slate-900">Tổng cộng:</span>
                    <span className="text-xl font-bold text-teal-600">
                      {selectedOrder.total.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Order Items */}
            <Card className="border-slate-200">
              <CardHeader>
                <CardTitle className="text-lg">Sản phẩm đặt hàng</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-slate-200">
                        <TableHead className="text-slate-900 font-semibold">Mã SKU</TableHead>
                        <TableHead className="text-slate-900 font-semibold">Tên sản phẩm</TableHead>
                        <TableHead className="text-right text-slate-900 font-semibold">
                          Đơn giá gốc
                        </TableHead>
                        <TableHead className="text-right text-slate-900 font-semibold">
                          Đơn giá
                        </TableHead>
                        <TableHead className="text-center text-slate-900 font-semibold">
                          Số lượng
                        </TableHead>
                        <TableHead className="text-right text-slate-900 font-semibold">
                          Thành tiền
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedOrder.items.map((item) => (
                        <TableRow key={item.productId} className="border-slate-200">
                          <TableCell className="text-slate-600 font-medium">
                            {item.productSku}
                          </TableCell>
                          <TableCell className="text-slate-900 font-medium">
                            {item.productName}
                          </TableCell>
                          <TableCell className="text-right text-slate-500 font-medium">
                            {item.originalPrice
                              ? item.originalPrice.toLocaleString("vi-VN") + "đ"
                              : "-"}
                          </TableCell>
                          <TableCell className="text-right text-slate-900 font-medium">
                            {item.price.toLocaleString("vi-VN")}đ
                          </TableCell>
                          <TableCell className="text-center text-slate-900 font-medium">
                            {item.quantity} {item.unit}
                          </TableCell>
                          <TableCell className="text-right text-slate-900 font-bold">
                            {(item.price * item.quantity).toLocaleString("vi-VN")}đ
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            {/* Action Buttons */}
            <div className="flex gap-3 flex-wrap">
              <Button
                onClick={() => navigate(`/receipt/${selectedOrder.orderId}`)}
                className="flex items-center gap-2"
                data-testid="button-print-receipt"
              >
                <Printer className="w-4 h-4" />
                In hóa đơn
              </Button>
              {selectedOrder.status !== "cancelled" && (
                <Button
                  onClick={() => {
                    handleReturnOrder(selectedOrder.orderId);
                  }}
                  variant="outline"
                  className="text-orange-600 border-orange-200 hover:bg-orange-50"
                  data-testid="button-return-order"
                >
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Trả hàng
                </Button>
              )}
              <Button
                onClick={() => {
                  handleDeleteOrder(selectedOrder.orderId);
                  setSelectedOrderId(null);
                }}
                variant="outline"
                className="text-red-600 border-red-200 hover:bg-red-50"
                data-testid="button-delete-order"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Xóa đơn hàng
              </Button>
            </div>
          </div>
        </MainLayout>
      </>
    );
  }

  // List View
  return (
    <>
      <MainLayout>
        <div className="space-y-6">
          {/* Page Header */}
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-3xl font-bold text-slate-900">Quản lý Đơn hàng</h1>
              <p className="text-slate-600 mt-1">Xem danh sách tất cả các đơn hàng đã bán</p>
            </div>
            <Button
              onClick={() => setIsBulkOrdersModalOpen(true)}
              variant="outline"
              className="flex items-center gap-2"
            >
              <Upload className="w-4 h-4" />
              Bán hàng loạt
            </Button>
          </div>

          {/* Search and Filter */}
          <Card className="bg-white border-slate-200">
            <CardContent className="pt-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                {/* Search */}
                <div className="space-y-2">
                  <Label>Tìm kiếm</Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-3 w-5 h-5 text-slate-400" />
                    <Input
                      placeholder="Tìm theo mã đơn hoặc tên khách..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10"
                      data-testid="input-search-order"
                    />
                  </div>
                </div>

                {/* Filter by Payment Method */}
                <div className="space-y-2">
                  <Label>Phương thức thanh toán</Label>
                  <Select value={selectedPaymentMethod} onValueChange={setSelectedPaymentMethod}>
                    <SelectTrigger data-testid="select-payment-method">
                      <SelectValue placeholder="Tất cả phương thức" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tất cả phương thức</SelectItem>
                    {paymentMethods.map((method) => (
                      <SelectItem key={method} value={method}>
                        {paymentMethodLabels[method]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Date Range Filter */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Từ ngày</Label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Đến ngày</Label>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Orders Table */}
        <Card className="bg-white border-slate-200">
          <CardContent className="pt-6">
            {filteredOrders.length > 0 ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-200">
                      <TableHead className="text-slate-900 font-semibold">Mã đơn</TableHead>
                      <TableHead className="text-slate-900 font-semibold">Khách hàng</TableHead>
                      <TableHead className="text-slate-900 font-semibold">Thời gian</TableHead>
                      <TableHead className="text-slate-900 font-semibold">Kênh bán</TableHead>
                      <TableHead className="text-slate-900 font-semibold">
                        Phương thức
                      </TableHead>
                      <TableHead className="text-right text-slate-900 font-semibold">
                        Số lượng
                      </TableHead>
                      <TableHead className="text-right text-slate-900 font-semibold">
                        Tổng tiền
                      </TableHead>
                      <TableHead className="text-right text-slate-900 font-semibold">
                        Thao tác
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredOrders.map((order) => (
                      <TableRow key={order.orderId} className="border-slate-200 table-row-hover transition-colors duration-150">
                        <TableCell className="font-semibold text-teal-600">
                          {order.orderId}
                        </TableCell>
                        <TableCell className="text-slate-900 font-medium">
                          {order.customerName}
                        </TableCell>
                        <TableCell className="text-slate-600 text-sm">
                          {new Date(order.timestamp).toLocaleString("vi-VN")}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">
                            {sourceLabels[order.source || "POS"]}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="flex items-center gap-1 w-fit">
                            {paymentMethodIcons[order.paymentMethod]}
                            {paymentMethodLabels[order.paymentMethod]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right text-slate-900 font-medium">
                          {order.items.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm
                        </TableCell>
                        <TableCell className="text-right text-slate-900 font-bold text-teal-600">
                          {order.total.toLocaleString("vi-VN")}đ
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          <button
                            onClick={() => setSelectedOrderId(order.orderId)}
                            className="inline-flex items-center gap-1 text-teal-600 hover:text-teal-800 font-medium transition-colors"
                            data-testid={`button-view-${order.orderId}`}
                          >
                            <Eye className="w-4 h-4" />
                            Xem
                          </button>
                          <button
                            onClick={() => handleDeleteOrder(order.orderId)}
                            className="inline-flex items-center gap-1 text-red-600 hover:text-red-800 font-medium"
                            data-testid={`button-delete-${order.orderId}`}
                          >
                            <Trash2 className="w-4 h-4" />
                            Xóa
                          </button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-slate-500">
                <p>Không có đơn hàng nào</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Stats */}
        {filteredOrders.length > 0 && (
          <div className="grid grid-cols-3 gap-4">
            <Card className="bg-white border-slate-200">
              <CardContent className="pt-6">
                <p className="text-sm text-slate-600 mb-2">Tổng đơn hàng</p>
                <p className="text-3xl font-bold text-slate-900">{filteredOrders.length}</p>
              </CardContent>
            </Card>
            <Card className="bg-white border-slate-200 stat-card card-elevated">
              <CardContent className="pt-6">
                <p className="text-sm text-slate-600 mb-2">Tổng doanh thu</p>
                <p className="text-3xl font-bold text-teal-600">
                  {filteredOrders.reduce((sum, o) => sum + o.total, 0).toLocaleString("vi-VN")}đ
                </p>
              </CardContent>
            </Card>
            <Card className="bg-white border-slate-200">
              <CardContent className="pt-6">
                <p className="text-sm text-slate-600 mb-2">Doanh thu trung bình</p>
                <p className="text-3xl font-bold text-green-600">
                  {Math.round(filteredOrders.reduce((sum, o) => sum + o.total, 0) / filteredOrders.length).toLocaleString("vi-VN")}đ
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </MainLayout>

    {/* Debt Settlement Modal - Shared for both views */}
    <Dialog open={isDebtModalOpen} onOpenChange={closeDebtModal}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nhập tiền trả công nợ</DialogTitle>
          <DialogDescription>
            Nhập số tiền khách hàng đã trả cho đơn hàng này
          </DialogDescription>
        </DialogHeader>

        {debtModalOrderId && (() => {
          const order = (orders || []).find((o) => o.orderId === debtModalOrderId);
          if (!order) return null;
          const currentPaid = order.paidAmount || 0;
          const remainingDebt = order.total - currentPaid;

          return (
            <div className="space-y-4 py-4">
              {/* Order Info */}
              <div className="bg-slate-50 p-3 rounded-lg space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">Mã đơn hàng:</span>
                  <span className="font-medium">{order.orderId}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">Tổng đơn hàng:</span>
                  <span className="font-medium">{order.total.toLocaleString("vi-VN")}đ</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">Đã trả:</span>
                  <span className="font-medium text-green-600">{currentPaid.toLocaleString("vi-VN")}đ</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">Còn nợ:</span>
                  <span className="font-medium text-orange-600">{remainingDebt.toLocaleString("vi-VN")}đ</span>
                </div>
              </div>

              {/* Payment Amount Input */}
              <div className="space-y-2">
                <Label htmlFor="debtPaymentAmount">Số tiền khách trả thêm:</Label>
                <Input
                  id="debtPaymentAmount"
                  type="number"
                  value={debtPaymentAmount}
                  onChange={(e) => setDebtPaymentAmount(e.target.value)}
                  placeholder="Nhập số tiền..."
                  min={0}
                  max={remainingDebt}
                />
                {Number(debtPaymentAmount) > remainingDebt && (
                  <p className="text-sm text-orange-600">
                    ⚠️ Số tiền nhập vượt mức còn nợ
                  </p>
                )}
                {Number(debtPaymentAmount) <= remainingDebt && debtPaymentAmount && (
                  <p className="text-sm text-green-600">
                    ✓ Sau khi trả: {(currentPaid + Number(debtPaymentAmount)).toLocaleString("vi-VN")}đ
                    {Number(debtPaymentAmount) < remainingDebt && (
                      <span> (Còn nợ: {(remainingDebt - Number(debtPaymentAmount)).toLocaleString("vi-VN")}đ)</span>
                    )}
                  </p>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 justify-end pt-4">
                <Button
                  variant="outline"
                  onClick={closeDebtModal}
                  disabled={isProcessingDebt}
                >
                  Hủy
                </Button>
                <Button
                  onClick={() => {
                    if (debtModalOrderId) {
                      handleSettleDebt(debtModalOrderId);
                      closeDebtModal();
                    }
                  }}
                  disabled={!debtPaymentAmount || Number(debtPaymentAmount) <= 0 || isProcessingDebt}
                  className="btn-teal-gradient text-white shadow-lg hover:shadow-xl transition-all duration-200 button-press"
                >
                  {isProcessingDebt ? "Đang xử lý..." : "Xác nhận"}
                </Button>
              </div>
            </div>
          );
        })()}
      </DialogContent>
    </Dialog>

    {/* Bulk Orders Modal */}
    <BulkOrdersModal
      isOpen={isBulkOrdersModalOpen}
      onClose={() => setIsBulkOrdersModalOpen(false)}
    />
  </>
  );
}
