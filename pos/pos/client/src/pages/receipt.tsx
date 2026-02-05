import { useLocation } from "wouter";
import { useOrders } from "@/contexts/OrderContext";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChevronLeft, Printer } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useEffect, useState, useRef } from "react";
import type { CartItem } from "@/components/Receipt";

const paymentMethodLabels: Record<string, string> = {
  cash: "Tiền mặt",
  card: "Thẻ tín dụng",
  transfer: "Chuyển khoản",
  debt: "Công nợ",
};

interface Order {
  orderId: string;
  customerName: string;
  paymentMethod: "cash" | "card" | "transfer" | "debt";
  items: CartItem[];
  subtotal: number;
  total: number;
  discountAmount?: number;
  orderDiscountType?: "percent" | "amount";
  orderDiscountValue?: number;
  paidAmount?: number;
  notes?: string;
  timestamp: Date;
}

export default function Receipt() {
  const [, navigate] = useLocation();
  const { orders } = useOrders();
  const { toast } = useToast();
  const { user } = useAuth();
  const storeName = user?.store?.name || "CỪA HÀNG";
  const [loading, setLoading] = useState(true);
  const [dbOrder, setDbOrder] = useState<Order | null>(null);

  // Get orderId from URL - format: /receipt/:orderId
  const pathname = window.location.pathname;
  const orderId = pathname.split("/").pop();
  const localOrder = orders.find((o) => o.orderId === orderId);
  const order = localOrder || dbOrder;

  // Fetch order from database if not found in local state
  useEffect(() => {
    const fetchOrderFromDB = async () => {
      if (!localOrder && orderId) {
        try {
          setLoading(true);
          const res = await apiRequest("GET", `/api/orders/${orderId}`);
          const data = await res.json();

          if (data.order) {
            const fetchedOrder: Order = {
              orderId: data.order.orderId,
              customerName: data.order.customerName,
              paymentMethod: data.order.paymentMethod,
              items: data.order.items || [],
              subtotal: data.order.subtotal,
              total: data.order.total,
              discountAmount: data.order.discountAmount,
              orderDiscountType: data.order.orderDiscountType || "percent",
              orderDiscountValue: data.order.orderDiscountValue || 0,
              paidAmount: data.order.paidAmount,
              notes: data.order.notes,
              timestamp: new Date(data.order.timestamp),
            };
            setDbOrder(fetchedOrder);
          }
        } catch (error) {
          console.error("Failed to fetch order from database:", error);
        } finally {
          setLoading(false);
        }
      } else {
        setLoading(false);
      }
    };

    fetchOrderFromDB();
  }, [orderId, localOrder]);

  // Track if we've already printed to prevent double-print
  const hasPrintedRef = useRef(false);

  // Auto-print when arriving from payment confirmation
  useEffect(() => {
    // Check if autoprint query parameter is present
    const urlParams = new URLSearchParams(window.location.search);
    const shouldAutoPrint = urlParams.get('autoprint') === 'true';

    if (shouldAutoPrint && order && !loading && !hasPrintedRef.current) {
      hasPrintedRef.current = true;

      // Small delay to ensure page is fully loaded
      const timer = setTimeout(() => {
        window.print();
      }, 300);

      // Handle after print - navigate back to POS
      const handleAfterPrint = () => {
        navigate('/pos');
      };

      window.addEventListener('afterprint', handleAfterPrint);

      return () => {
        clearTimeout(timer);
        window.removeEventListener('afterprint', handleAfterPrint);
      };
    }
  }, [order, loading, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 p-4 flex items-center justify-center">
        <Card className="p-8 text-center max-w-md">
          <p className="text-slate-600">Đang tải thông tin đơn hàng...</p>
        </Card>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-slate-100 p-4 flex items-center justify-center">
        <Card className="p-8 text-center max-w-md">
          <p className="text-slate-600 mb-4">Không tìm thấy đơn hàng</p>
          <Button onClick={() => navigate("/orders")}>Quay lại danh sách</Button>
        </Card>
      </div>
    );
  }

  const handlePrint = () => {
    window.print();
    // Removed toast notification to avoid obstructing print dialog
  };

  return (
    <div className="min-h-screen bg-slate-100 p-4 print:bg-white print:p-0">
      {/* Controls - Hide on Print */}
      <div className="flex gap-3 mb-6 print:hidden">
        <Button
          variant="outline"
          size="icon"
          onClick={() => navigate("/orders")}
          data-testid="button-back-receipt"
        >
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <Button
          onClick={handlePrint}
          className="flex items-center gap-2"
          data-testid="button-print"
        >
          <Printer className="w-4 h-4" />
          In hóa đơn
        </Button>
      </div>

      {/* Receipt Container - 80mm width */}
      <div className="mx-auto print:w-screen print:overflow-hidden" style={{ maxWidth: "80mm" }}>
        <div className="bg-white p-2 text-xs font-mono font-sans overflow-hidden print:rounded-none print:shadow-none print:p-0" style={{ fontWeight: 900, color: "#000" }}>
          {/* Header - Store Info */}
          <div className="text-center mb-1 space-y-0.5">
            <h1 style={{ fontWeight: 900, color: "#000" }}>{storeName}</h1>
            <p style={{ fontWeight: 900, color: "#000" }}>0357566911</p>
            <div className="text-xs mt-0.5 space-y-0.5">
              <div className="flex justify-between gap-1 break-words w-full">
                <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Mã:</span>
                <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{order.orderId}</span>
              </div>
              <div className="flex justify-between gap-1 w-full">
                <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Ngày:</span>
                <span style={{ fontWeight: 900, color: "#000" }}>{new Date(order.timestamp).toLocaleDateString("vi-VN")}</span>
              </div>
              <div className="flex justify-between gap-1 w-full">
                <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Giờ:</span>
                <span style={{ fontWeight: 900, color: "#000" }}>{new Date(order.timestamp).toLocaleTimeString("vi-VN")}</span>
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-black my-1"></div>

          {/* Title */}
          <h2 className="text-center mb-1" style={{ fontWeight: 900, color: "#000" }}>HÓA ĐƠN BÁN HÀNG</h2>

          {/* Customer & Payment */}
          <div className="text-xs space-y-0.5 mb-1">
            <div className="flex gap-1 break-words w-full">
              <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Khách hàng:</span>
              <span style={{ fontWeight: 900, color: "#000", wordBreak: "break-word", flex: 1 }}>{order.customerName}</span>
            </div>
            <div className="flex gap-1 w-full">
              <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Thanh toán:</span>
              <span style={{ fontWeight: 900, color: "#000" }}>{paymentMethodLabels[order.paymentMethod]}</span>
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-black my-1"></div>

          {/* Items List */}
          <div className="space-y-0.5 mb-1">
            {order.items.map((item, idx) => {
              const itemTotal = (item.price * item.quantity);
              return (
                <div key={item.productId} className="text-xs border-b border-black pb-0.5">
                  <div className="flex gap-0.5 items-start w-full">
                    <span style={{ fontWeight: 900, color: "#000", flexShrink: 0, width: "1rem" }}>{idx + 1}.</span>
                    <div className="flex-1 min-w-0 text-xs">
                      <div style={{ fontWeight: 900, color: "#000", wordBreak: "break-word", lineHeight: 1.2 }}>{item.productName}</div>
                      <div style={{ fontWeight: 900, color: "#000" }}>{item.productSku}</div>
                    </div>
                  </div>
                  <div className="flex justify-between gap-0.5 text-xs mt-0.5 w-full">
                    <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Số lượng:<span style={{ fontWeight: 900, color: "#000", marginLeft: "2px" }}>{item.quantity}</span></span>
                    <span style={{ fontWeight: 900, color: "#000", textAlign: "right", flexShrink: 0 }}>{item.price.toLocaleString("vi-VN")}đ</span>
                  </div>
                  <div className="flex justify-between gap-0.5 text-xs w-full">
                    <span style={{ fontWeight: 900, color: "#000" }}>Thành tiền:</span>
                    <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{itemTotal.toLocaleString("vi-VN")}đ</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Divider */}
          <div className="border-t border-black my-1"></div>

          {/* Summary */}
          <div className="space-y-0.5 text-xs mb-1">
            <div className="flex justify-between gap-0.5 w-full">
              <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Tổng SL:</span>
              <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{order.items.reduce((sum, item) => sum + item.quantity, 0)}</span>
            </div>
            <div className="flex justify-between gap-0.5 w-full">
              <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Tổng tiền:</span>
              <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{order.subtotal.toLocaleString("vi-VN")}đ</span>
            </div>
            {/* Chiết khấu tổng */}
            {order.orderDiscountValue && order.orderDiscountValue > 0 && (
              <div className="flex justify-between gap-0.5 w-full">
                <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Chiết khấu ({order.orderDiscountType === "percent" ? `${order.orderDiscountValue}%` : "Tiền"}):</span>
                <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>-{order.discountAmount?.toLocaleString("vi-VN")}đ</span>
              </div>
            )}
          </div>

          {/* Divider */}
          <div className="border-t-2 border-black my-1"></div>

          {/* Total */}
          <div className="flex justify-between gap-0.5 text-xs mb-1 w-full">
            <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>TỔNG CỘNG</span>
            <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{order.total.toLocaleString("vi-VN")}đ</span>
          </div>

          {/* Paid Amount */}
          {order.paidAmount !== undefined && order.paidAmount !== order.total && (
            <div className="flex justify-between gap-0.5 text-xs w-full">
              <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Số tiền trả:</span>
              <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{order.paidAmount.toLocaleString("vi-VN")}đ</span>
            </div>
          )}

          {/* Remaining Debt */}
          {order.paidAmount !== undefined && order.paidAmount < order.total && (
            <div className="flex justify-between gap-0.5 text-xs w-full">
              <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Còn nợ:</span>
              <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{(order.total - order.paidAmount).toLocaleString("vi-VN")}đ</span>
            </div>
          )}

          {/* Footer Note */}
          <div className="text-center text-xs my-1">
            <p style={{ fontWeight: 900, color: "#000" }}>Cảm ơn quý khách!</p>
            <p style={{ fontWeight: 900, color: "#000" }}>Ngày in: {new Date().toLocaleString("vi-VN")}</p>
          </div>
        </div>
      </div>

      {/* Print Styles */}
      <style>{`
        @media print {
          body {
            background: white;
            margin: 0;
            padding: 0;
          }
          .print\\:hidden {
            display: none !important;
          }
          .print\\:bg-white {
            background: white;
          }
          .print\\:p-0 {
            padding: 0;
          }
          .print\\:rounded-none {
            border-radius: 0;
          }
          .print\\:shadow-none {
            box-shadow: none;
          }
        }
      `}</style>
    </div>
  );
}
