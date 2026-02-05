import { format } from "date-fns";

export interface CartItem {
  productId: string;
  productName: string;
  productSku: string;
  price: number;
  originalPrice?: number;
  quantity: number;
  unit: string;
  discountedPrice?: number;
  discountType?: "percent" | "amount";
  discountValue?: number;
  // Lot tracking fields
  lotId?: string;
  lotNumber?: string;
  lotExpiryDate?: string | null;
}

interface ReceiptProps {
  orderId: string;
  timestamp: Date;
  items: CartItem[];
  subtotal: number;
  total: number;
  discountAmount?: number;
  orderDiscountType?: "percent" | "amount";
  orderDiscountValue?: number;
  paidAmount?: number;
  paymentMethod?: "cash" | "card" | "transfer" | "debt";
  customerName?: string;
  notes?: string;
}

export default function Receipt({
  orderId,
  timestamp,
  items,
  subtotal,
  total,
  discountAmount,
  orderDiscountType,
  orderDiscountValue,
  paidAmount,
  paymentMethod,
  customerName,
  notes,
}: ReceiptProps) {
  const formattedDate = format(timestamp, "dd-MM-yyyy");
  const actualPaidAmount = paidAmount ?? total;
  const remainingDebt = total - actualPaidAmount;

  const getPaymentMethodLabel = (method?: string) => {
    switch (method) {
      case "cash": return "Tiền mặt";
      case "card": return "Thẻ tín dụng";
      case "transfer": return "Chuyển khoản";
      case "debt": return "Công nợ";
      default: return "";
    }
  };

  return (
    <div style={{ width: "55mm" }} className="mx-auto bg-white p-1 text-xs font-mono font-sans overflow-hidden">
      {/* Header - Store Info */}
      <div className="text-center mb-1 space-y-0">
        <h1 style={{ fontWeight: 900, color: "#000" }}>Japansuki</h1>
        <p style={{ fontWeight: 900, color: "#000" }}>0357566911</p>
        <div className="text-xs mt-0.5 space-y-0">
          <div className="flex justify-between gap-0.5 break-words w-full">
            <span style={{ fontWeight: 900, color: "#000" }}>Mã:</span>
            <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{orderId}</span>
          </div>
          <div className="flex justify-between gap-0.5 w-full">
            <span style={{ fontWeight: 900, color: "#000" }}>Ngày:</span>
            <span style={{ fontWeight: 900, color: "#000" }}>{formattedDate}</span>
          </div>
        </div>
      </div>

      {/* Divider */}
      <div className="border-t border-black my-0.5"></div>

      {/* Title */}
      <h2 className="text-center mb-1" style={{ fontWeight: 900, color: "#000" }}>HÓA ĐƠN</h2>

      {/* Items List */}
      <div className="space-y-0.5 mb-1">
        {items.map((item, idx) => {
          const unitPrice = item.discountedPrice ?? item.price;
          const originalPrice = item.originalPrice ?? unitPrice;
          const lineTotal = unitPrice * item.quantity;
          const hasDiscount = originalPrice > unitPrice;
          return (
            <div key={item.productId} className="text-xs border-b border-black pb-0.5">
              <div className="flex gap-0.5 items-start w-full">
                <span style={{ fontWeight: 900, color: "#000", flexShrink: 0, width: "1rem" }}>{idx + 1}.</span>
                <div className="flex-1 min-w-0 text-xs">
                  <div style={{ fontWeight: 900, color: "#000", wordBreak: "break-word", lineHeight: 1.2 }}>{item.productName}</div>
                  <div style={{ fontWeight: 900, color: "#000" }}>{item.productSku}</div>
                </div>
              </div>
              {hasDiscount && (
                <div className="flex justify-between gap-0.5 text-xs mt-0.5 w-full">
                  <span style={{ fontWeight: 900, color: "#6b7280", flexShrink: 0 }}>Đơn giá gốc:</span>
                  <span style={{ fontWeight: 900, color: "#6b7280", textAlign: "right", flexShrink: 0 }}>{originalPrice.toLocaleString("vi-VN")}đ</span>
                </div>
              )}
              <div className="flex justify-between gap-0.5 text-xs mt-0.5 w-full">
                <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Số lượng:<span style={{ fontWeight: 900, color: "#000", marginLeft: "2px" }}>{item.quantity}</span></span>
                <span style={{ fontWeight: 900, color: "#000", textAlign: "right", flexShrink: 0 }}>{unitPrice.toLocaleString("vi-VN")}đ</span>
              </div>
              <div className="flex justify-between gap-0.5 text-xs w-full">
                <span style={{ fontWeight: 900, color: "#000" }}>Thành tiền:</span>
                <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{lineTotal.toLocaleString("vi-VN")}đ</span>
              </div>
              {item.discountValue && (
                <div className="text-xs flex justify-end gap-0.5">
                  <span style={{ fontWeight: 900, color: "#000" }}>-{item.discountType === "percent" ? `${item.discountValue}%` : Math.round(item.discountValue).toLocaleString("vi-VN") + "đ"}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Divider */}
      <div className="border-t border-black my-0.5"></div>

      {/* Summary */}
      <div className="space-y-0.5 text-xs mb-1">
        <div className="flex justify-between gap-0.5 w-full">
          <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Tổng SL:</span>
          <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{items.reduce((sum, item) => sum + item.quantity, 0)}</span>
        </div>
        <div className="flex justify-between gap-0.5 w-full">
          <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Tổng tiền:</span>
          <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{subtotal.toLocaleString("vi-VN")}đ</span>
        </div>
        {/* Chiết khấu tổng */}
        {orderDiscountValue && orderDiscountValue > 0 && (
          <div className="flex justify-between gap-0.5 w-full">
            <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Chiết khấu ({orderDiscountType === "percent" ? `${orderDiscountValue}%` : "Tiền"}):</span>
            <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>-{discountAmount?.toLocaleString("vi-VN")}đ</span>
          </div>
        )}
      </div>

      {/* Divider */}
      <div className="border-t-2 border-black my-0.5"></div>

      {/* Total */}
      <div className="flex justify-between gap-0.5 text-xs mb-1 w-full">
        <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>TỔNG CỘNG</span>
        <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{total.toLocaleString("vi-VN")}đ</span>
      </div>

      {/* Payment Method */}
      {paymentMethod && (
        <div className="flex justify-between gap-0.5 text-xs w-full">
          <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Phương thức:</span>
          <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{getPaymentMethodLabel(paymentMethod)}</span>
        </div>
      )}

      {/* Paid Amount */}
      {paidAmount !== undefined && paidAmount !== total && (
        <div className="flex justify-between gap-0.5 text-xs w-full">
          <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Số tiền trả:</span>
          <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{actualPaidAmount.toLocaleString("vi-VN")}đ</span>
        </div>
      )}

      {/* Remaining Debt */}
      {remainingDebt > 0 && (
        <div className="flex justify-between gap-0.5 text-xs w-full">
          <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Còn nợ:</span>
          <span style={{ fontWeight: 900, color: "#000", textAlign: "right" }}>{remainingDebt.toLocaleString("vi-VN")}đ</span>
        </div>
      )}

      {/* Footer Note */}
      <div className="text-center text-xs my-0.5">
        <p style={{ fontWeight: 900, color: "#000" }}>.</p>
      </div>

      {/* Customer Info & Notes */}
      {(customerName || notes) && (
        <div className="mt-0.5 pt-0.5 border-t border-black text-xs space-y-0">
          {customerName && (
            <p className="flex gap-0.5 break-words w-full">
              <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Khách hàng:</span>
              <span style={{ fontWeight: 900, color: "#000", wordBreak: "break-word", flex: 1 }}>{customerName}</span>
            </p>
          )}
          {notes && (
            <p className="flex gap-0.5 break-words w-full">
              <span style={{ fontWeight: 900, color: "#000", flexShrink: 0 }}>Ghi chú:</span>
              <span style={{ fontWeight: 900, color: "#000", wordBreak: "break-word", flex: 1 }}>{notes}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
