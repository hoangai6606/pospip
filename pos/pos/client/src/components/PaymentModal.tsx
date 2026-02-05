import { useState, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { CreditCard, Banknote, Smartphone, Printer } from "lucide-react";
import Receipt from "./Receipt";

interface CartItem {
  productId: string;
  productName: string;
  productSku: string;
  price: number;
  quantity: number;
  unit: string;
  discountedPrice?: number;
  discountType?: "percent" | "amount";
  discountValue?: number;
}

interface PaymentModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  cartItems: CartItem[];
  subtotal: number;
  total: number;
  onConfirmPayment: (orderData: OrderData) => void;
}

export interface OrderData {
  customerName: string;
  paymentMethod: "cash" | "card" | "mobile";
  items: CartItem[];
  subtotal: number;
  total: number;
  notes?: string;
  timestamp: Date;
}

const paymentMethods = [
  {
    id: "cash",
    name: "Tiền mặt",
    icon: Banknote,
  },
  {
    id: "card",
    name: "Thẻ tín dụng",
    icon: CreditCard,
  },
  {
    id: "mobile",
    name: "Ví điện tử",
    icon: Smartphone,
  },
];

export default function PaymentModal({
  isOpen,
  onOpenChange,
  cartItems,
  subtotal,
  total,
  onConfirmPayment,
}: PaymentModalProps) {
  const [customerName, setCustomerName] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "mobile">("cash");
  const [isProcessing, setIsProcessing] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [orderId, setOrderId] = useState("");
  const receiptRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const storeName = user?.store?.name || "CỪA HÀNG";

  const generateOrderId = () => {
    return `ORD${Date.now()}`;
  };

  const handleConfirm = async () => {
    setIsProcessing(true);
    
    // Simulate payment processing delay
    await new Promise((resolve) => setTimeout(resolve, 800));

    const newOrderId = generateOrderId();
    setOrderId(newOrderId);
    setShowReceipt(true);

    const orderData: OrderData = {
      customerName: customerName || "Khách hàng",
      paymentMethod,
      items: cartItems,
      subtotal,
      total,
      notes: notes || undefined,
      timestamp: new Date(),
    };

    onConfirmPayment(orderData);
  };

  const handlePrint = () => {
    if (receiptRef.current) {
      const printWindow = window.open("", "", "width=400,height=600");
      if (printWindow) {
        printWindow.document.write(receiptRef.current.innerHTML);
        printWindow.document.close();
        printWindow.print();
      }
    }
  };

  const handlePrintPreview = () => {
    const tempOrderId = `ORD${Date.now()}`;
    const formattedDate = new Date().toLocaleDateString("vi-VN");
    const formattedTime = new Date().toLocaleTimeString("vi-VN");
    
    // Generate HTML in 80mm format
    const itemsHtml = cartItems
      .map((item, idx) => {
        const unitPrice = item.discountedPrice ?? item.price;
        const lineTotal = unitPrice * item.quantity;
        const truncatedName = item.productName.substring(0, 20);
        return `
          <div style="font-size: 10px; border-bottom: 1px solid #ccc; padding-bottom: 4px; margin-bottom: 4px;">
            <div style="display: flex; gap: 2px; align-items: start; width: 100%;">
              <span style="font-weight: bold; flex-shrink: 0; width: 16px;">${idx + 1}.</span>
              <div style="flex: 1; min-width: 0;">
                <div style="font-weight: 600; color: #111; word-break: break-word; line-height: 1.2;">${truncatedName}</div>
                <div style="font-size: 10px; color: #777; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${item.productSku}</div>
              </div>
            </div>
            <div style="display: flex; justify-content: space-between; gap: 2px; font-size: 10px; margin-top: 4px;">
              <span>SL:<span style="font-weight: 600; margin-left: 4px;">${item.quantity}</span></span>
              <span style="text-align: right; flex-shrink: 0; font-weight: 600; font-size: 10px;">${unitPrice.toLocaleString("vi-VN")}đ</span>
            </div>
            <div style="display: flex; justify-content: space-between; gap: 2px; font-size: 10px; font-weight: bold;">
              <span>T:</span>
              <span style="text-align: right; font-size: 10px;">${lineTotal.toLocaleString("vi-VN")}đ</span>
            </div>
          </div>
        `;
      })
      .join("");

    const totalQuantity = cartItems.reduce((sum, item) => sum + item.quantity, 0);

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>In Hóa Đơn</title>
          <style>
            body { margin: 0; padding: 0; font-family: Arial, sans-serif; }
            @media print {
              body { margin: 0; padding: 0; }
              .receipt { width: 80mm !important; margin: 0 !important; padding: 0 !important; }
            }
          </style>
        </head>
        <body>
          <div class="receipt" style="width: 80mm; margin: 0 auto; background: white; padding: 8px; font-size: 12px; font-family: monospace; font-weight: bold;">
            <!-- Header -->
            <div style="text-align: center; margin-bottom: 8px;">
              <h1 style="font-size: 14px; font-weight: 900; margin: 0; line-height: 1.2;">${storeName}</h1>
              <p style="font-size: 11px; color: #666; margin: 2px 0; line-height: 1.2; font-weight: 700;">0357566911</p>
              <div style="font-size: 11px; color: #666; margin-top: 4px;">
                <div style="display: flex; justify-content: space-between; gap: 4px; word-break: break-word;">
                  <span style="flex-shrink: 0; font-weight: bold;">Mã:</span>
                  <span style="font-weight: bold; text-align: right; overflow: hidden; text-overflow: ellipsis; font-size: 11px;">${tempOrderId}</span>
                </div>
                <div style="display: flex; justify-content: space-between; gap: 4px;">
                  <span style="flex-shrink: 0; font-weight: bold;">Ngày:</span>
                  <span style="font-weight: bold; font-size: 11px;">${formattedDate}</span>
                </div>
                <div style="display: flex; justify-content: space-between; gap: 4px;">
                  <span style="flex-shrink: 0; font-weight: bold;">Giờ:</span>
                  <span style="font-weight: bold; font-size: 11px;">${formattedTime}</span>
                </div>
              </div>
            </div>

            <!-- Divider -->
            <div style="border-top: 1px solid #ccc; margin: 8px 0;"></div>

            <!-- Title -->
            <h2 style="text-align: center; font-weight: bold; font-size: 11px; margin: 0 0 8px 0;">HÓA ĐƠN BÁN HÀNG</h2>

            <!-- Customer & Payment -->
            <div style="font-size: 11px; margin-bottom: 8px;">
              <div style="display: flex; gap: 4px; word-break: break-word;">
                <span style="flex-shrink: 0; font-weight: bold;">KH:</span>
                <span style="word-break: break-word; flex: 1; font-size: 11px;">${(customerName || "Khách hàng").substring(0, 25)}</span>
              </div>
              <div style="display: flex; gap: 4px;">
                <span style="flex-shrink: 0; font-weight: bold;">PT:</span>
                <span style="font-size: 11px;">
                  ${paymentMethod === "cash" ? "Tiền mặt" : paymentMethod === "card" ? "Thẻ tín dụng" : "Ví điện tử"}
                </span>
              </div>
            </div>

            <!-- Divider -->
            <div style="border-top: 1px solid #ccc; margin: 8px 0;"></div>

            <!-- Items -->
            ${itemsHtml}

            <!-- Divider -->
            <div style="border-top: 1px solid #ccc; margin: 8px 0;"></div>

            <!-- Summary -->
            <div style="font-size: 11px; margin-bottom: 8px;">
              <div style="display: flex; justify-content: space-between; gap: 2px;">
                <span style="flex-shrink: 0; font-weight: bold;">T.SL:</span>
                <span style="font-weight: bold; text-align: right; font-size: 11px;">${totalQuantity}</span>
              </div>
              <div style="display: flex; justify-content: space-between; gap: 2px;">
                <span style="flex-shrink: 0; font-weight: bold;">T.TN:</span>
                <span style="font-weight: bold; text-align: right; font-size: 11px;">${subtotal.toLocaleString("vi-VN")}đ</span>
              </div>
            </div>

            <!-- Divider -->
            <div style="border-top: 2px solid #ccc; margin: 8px 0;"></div>

            <!-- Total -->
            <div style="display: flex; justify-content: space-between; gap: 2px; font-size: 11px; font-weight: bold; margin-bottom: 8px;">
              <span>TỔNG CỘNG</span>
              <span style="text-align: right; color: #0066ff; font-weight: bold; font-size: 11px;">${total.toLocaleString("vi-VN")}đ</span>
            </div>

            <!-- Footer -->
            <div style="text-align: center; font-size: 10px; color: #777; margin-top: 8px;">
              <p style="margin: 4px 0;">Cảm ơn quý khách!</p>
              <p style="margin: 0;">Ngày in: ${new Date().toLocaleString("vi-VN")}</p>
            </div>
          </div>
        </body>
      </html>
    `;

    const printWindow = window.open("", "", "width=320,height=600");
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.print();
    }
  };

  const handleFinish = () => {
    setShowReceipt(false);
    setCustomerName("");
    setNotes("");
    setPaymentMethod("cash");
    setIsProcessing(false);
    onOpenChange(false);
  };

  if (showReceipt) {
    return (
      <Dialog open={isOpen} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Hóa đơn</DialogTitle>
            <DialogDescription>
              Xem và in hóa đơn của bạn
            </DialogDescription>
          </DialogHeader>

          <div
            ref={receiptRef}
            className="bg-white p-4 border border-slate-200 rounded overflow-auto max-h-96"
          >
            <Receipt
              orderId={orderId}
              timestamp={new Date()}
              items={cartItems}
              subtotal={subtotal}
              total={total}
              customerName={customerName}
              notes={notes}
            />
          </div>

          <div className="flex gap-3 justify-end pt-4">
            <Button
              variant="outline"
              onClick={handleFinish}
              data-testid="button-close-receipt"
            >
              Đóng
            </Button>
            <Button
              onClick={handlePrint}
              className="bg-teal-500 hover:bg-teal-600"
              data-testid="button-print-receipt"
            >
              <Printer className="w-4 h-4 mr-2" />
              In hóa đơn
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Thanh toán đơn hàng</DialogTitle>
          <DialogDescription>
            Nhập thông tin thanh toán để hoàn tất giao dịch
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Order Summary */}
          <Card className="p-4 bg-slate-50 border-slate-200">
            <h3 className="font-semibold text-slate-900 mb-3">Chi tiết đơn hàng</h3>
            <div className="space-y-2 max-h-32 overflow-y-auto">
              {cartItems.map((item) => (
                <div key={item.productId} className="flex justify-between text-sm">
                  <span className="text-slate-600">
                    {item.productName} × {item.quantity}
                  </span>
                  <span className="font-medium text-slate-900">
                    {((item.discountedPrice ?? item.price) * item.quantity).toLocaleString('vi-VN')}đ
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-300 mt-3 pt-3">
              <div className="flex justify-between text-lg font-bold text-teal-600">
                <span>Tổng cộng:</span>
                <span>{total.toLocaleString('vi-VN')}đ</span>
              </div>
            </div>
          </Card>

          {/* Customer Name */}
          <div className="space-y-2">
            <Label htmlFor="customerName">Tên khách hàng (không bắt buộc)</Label>
            <Input
              id="customerName"
              placeholder="Nhập tên khách hàng..."
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              disabled={isProcessing}
              data-testid="input-customer-name"
            />
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label htmlFor="notes">Ghi chú (không bắt buộc)</Label>
            <Input
              id="notes"
              placeholder="Nhập ghi chú cho đơn hàng..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isProcessing}
              data-testid="input-notes"
            />
          </div>

          {/* Payment Method Selection */}
          <div className="space-y-3">
            <Label>Phương thức thanh toán</Label>
            <div className="grid grid-cols-3 gap-3">
              {paymentMethods.map((method) => {
                const Icon = method.icon;
                return (
                  <button
                    key={method.id}
                    onClick={() => setPaymentMethod(method.id as "cash" | "card" | "mobile")}
                    disabled={isProcessing}
                    className={`p-3 rounded-lg border-2 transition-all ${
                      paymentMethod === method.id
                        ? "border-teal-500 bg-blue-50"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                    data-testid={`button-payment-${method.id}`}
                  >
                    <Icon className="w-6 h-6 mx-auto mb-1 text-slate-600" />
                    <p className="text-xs font-medium text-slate-900">{method.name}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payment Details */}
          <Select value={paymentMethod} disabled={isProcessing}>
            <SelectTrigger className="hidden" />
          </Select>

          {paymentMethod === "card" && (
            <div className="space-y-2 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <p className="text-sm text-slate-600">
                <strong>Lưu ý:</strong> Vui lòng sử dụng máy quét thẻ hoặc thiết bị PosFep riêng để xử lý thanh toán thẻ.
              </p>
            </div>
          )}

          {paymentMethod === "mobile" && (
            <div className="space-y-2 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <p className="text-sm text-slate-600">
                <strong>Lưu ý:</strong> Vui lòng quét mã QR hoặc sử dụng ứng dụng ví điện tử của khách hàng.
              </p>
            </div>
          )}
        </div>


        {/* Action Buttons */}
        <div className="flex gap-3 justify-end pt-4">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isProcessing}
            data-testid="button-cancel-payment"
          >
            Hủy
          </Button>
          <Button
            variant="outline"
            onClick={handlePrintPreview}
            disabled={isProcessing}
            className="flex items-center gap-2"
            data-testid="button-print-preview"
          >
            <Printer className="w-4 h-4" />
            In tạm tính
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={isProcessing}
            className="bg-green-600 hover:bg-green-700"
            data-testid="button-confirm-payment"
          >
            {isProcessing ? "Đang xử lý..." : "Xác nhận thanh toán"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
