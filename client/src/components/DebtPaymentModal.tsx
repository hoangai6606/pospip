import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

interface DebtPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: {
    id: number;
    name: string;
    phone: string | null;
    totalDebt: number;
    totalPaid: number;
  } | null;
  onSuccess: () => void;
}

export default function DebtPaymentModal({
  isOpen,
  onClose,
  customer,
  onSuccess,
}: DebtPaymentModalProps) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const { toast } = useToast();

  const remainingDebt = customer ? (customer.totalDebt || 0) - (customer.totalPaid || 0) : 0;

  const handleSubmit = async () => {
    if (!amount || Number(amount) <= 0) return;

    setIsProcessing(true);
    try {
      const res = await fetch(`/api/customers/${customer?.id}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          amount: Number(amount),
          note: note || undefined,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Không thể xử lý thanh toán");
      }

      const data = await res.json();
      toast({
        title: "Thành công",
        description: data.message,
      });
      onSuccess();
      setAmount("");
      setNote("");
    } catch (error: any) {
      toast({
        title: "Lỗi",
        description: error.message || "Không thể xử lý thanh toán",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  if (!customer) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nhập tiền trả nợ</DialogTitle>
          <DialogDescription>
            Khách hàng: {customer.name} {customer.phone && `- ${customer.phone}`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Debt Info */}
          <div className="bg-slate-50 p-3 rounded-lg space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Tổng nợ:</span>
              <span className="font-medium">{customer.totalDebt.toLocaleString("vi-VN")}đ</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Đã trả:</span>
              <span className="font-medium text-green-600">{customer.totalPaid.toLocaleString("vi-VN")}đ</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Còn nợ:</span>
              <span className="font-medium text-orange-600">{remainingDebt.toLocaleString("vi-VN")}đ</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="debtPaymentAmount">Số tiền khách trả *</Label>
            <Input
              id="debtPaymentAmount"
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Nhập số tiền..."
              min={0}
              max={remainingDebt}
            />
            {Number(amount) > remainingDebt && (
              <p className="text-sm text-red-600">
                Số tiền vượt mức còn nợ
              </p>
            )}
            {Number(amount) > 0 && Number(amount) <= remainingDebt && (
              <p className="text-sm text-green-600">
                Sau khi trả: {(customer.totalPaid + Number(amount)).toLocaleString("vi-VN")}đ
                {Number(amount) < remainingDebt && (
                  <span> (Còn nợ: {(remainingDebt - Number(amount)).toLocaleString("vi-VN")}đ)</span>
                )}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="debtPaymentNote">Ghi chú</Label>
            <Input
              id="debtPaymentNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Nhập ghi chú (tùy chọn)..."
            />
          </div>

          <div className="flex gap-3 justify-end pt-4">
            <Button
              variant="outline"
              onClick={onClose}
              disabled={isProcessing}
            >
              Hủy
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={!amount || Number(amount) <= 0 || isProcessing || Number(amount) > remainingDebt}
            >
              {isProcessing ? "Đang xử lý..." : "Xác nhận"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
