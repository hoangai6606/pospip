import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CartItem } from "./Receipt";

interface PriceEditDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  item: CartItem | null;
  onConfirm: (item: CartItem) => void;
}

export default function PriceEditDialog({
  isOpen,
  onOpenChange,
  item,
  onConfirm,
}: PriceEditDialogProps) {
  const [discountPercent, setDiscountPercent] = useState("");
  const [discountAmount, setDiscountAmount] = useState("");
  const [directPrice, setDirectPrice] = useState("");

  if (!item) return null;

  const originalPrice = item.price;
  const currentPrice = item.discountedPrice || item.price;

  const handleConfirmPercent = () => {
    const percent = parseFloat(discountPercent);
    if (isNaN(percent) || percent < 0 || percent > 100) {
      alert("Vui lòng nhập % hợp lệ (0-100)");
      return;
    }
    const discounted = Math.round(originalPrice * (1 - percent / 100));
    onConfirm({
      ...item,
      discountedPrice: discounted,
      discountType: "percent",
      discountValue: percent,
    });
    resetForm();
    onOpenChange(false);
  };

  const handleConfirmAmount = () => {
    const amount = parseFloat(discountAmount);
    if (isNaN(amount) || amount < 0 || amount > originalPrice) {
      alert("Vui lòng nhập số tiền hợp lệ (0 - giá gốc)");
      return;
    }
    const discounted = Math.round(originalPrice - amount);
    onConfirm({
      ...item,
      discountedPrice: discounted,
      discountType: "amount",
      discountValue: amount,
    });
    resetForm();
    onOpenChange(false);
  };

  const handleConfirmDirect = () => {
    const price = parseFloat(directPrice);
    if (isNaN(price) || price < 0) {
      alert("Vui lòng nhập giá hợp lệ");
      return;
    }
    const percent = ((originalPrice - price) / originalPrice) * 100;
    onConfirm({
      ...item,
      discountedPrice: price,
      discountType: "percent",
      discountValue: Math.round(percent * 10) / 10,
    });
    resetForm();
    onOpenChange(false);
  };

  const handleReset = () => {
    onConfirm({
      ...item,
      discountedPrice: undefined,
      discountType: undefined,
      discountValue: undefined,
    });
    resetForm();
    onOpenChange(false);
  };

  const resetForm = () => {
    setDiscountPercent("");
    setDiscountAmount("");
    setDirectPrice("");
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Chỉnh sửa giá bán</DialogTitle>
          <DialogDescription>
            <div className="mt-2 space-y-1 text-sm">
              <p>
                <strong>{item.productName}</strong>
              </p>
              <p className="text-slate-600">Giá gốc: {originalPrice.toLocaleString("vi-VN")}đ</p>
              <p className="text-teal-600">
                Giá hiện tại: {currentPrice.toLocaleString("vi-VN")}đ
              </p>
            </div>
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="percent" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="percent">Giảm %</TabsTrigger>
            <TabsTrigger value="amount">Giảm tiền</TabsTrigger>
            <TabsTrigger value="direct">Giá mới</TabsTrigger>
          </TabsList>

          <TabsContent value="percent" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="discount-percent">Giảm giá (%)</Label>
              <Input
                id="discount-percent"
                type="number"
                placeholder="Nhập % giảm (0-100)"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                min="0"
                max="100"
                step="0.1"
              />
              {discountPercent && !isNaN(parseFloat(discountPercent)) && (
                <p className="text-sm text-slate-600">
                  Giá mới: {Math.round(originalPrice * (1 - parseFloat(discountPercent) / 100)).toLocaleString("vi-VN")}đ
                </p>
              )}
            </div>
            <Button onClick={handleConfirmPercent} className="w-full" data-testid="button-confirm-discount-percent">
              Xác nhận
            </Button>
          </TabsContent>

          <TabsContent value="amount" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="discount-amount">Giảm tiền (đ)</Label>
              <Input
                id="discount-amount"
                type="number"
                placeholder="Nhập số tiền giảm"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                min="0"
                step="1000"
              />
              {discountAmount && !isNaN(parseFloat(discountAmount)) && (
                <p className="text-sm text-slate-600">
                  Giá mới:{" "}
                  {Math.round(originalPrice - parseFloat(discountAmount)).toLocaleString("vi-VN")}đ
                </p>
              )}
            </div>
            <Button onClick={handleConfirmAmount} className="w-full" data-testid="button-confirm-discount-amount">
              Xác nhận
            </Button>
          </TabsContent>

          <TabsContent value="direct" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="direct-price">Giá mới (đ)</Label>
              <Input
                id="direct-price"
                type="number"
                placeholder="Nhập giá bán mới"
                value={directPrice}
                onChange={(e) => setDirectPrice(e.target.value)}
                min="0"
                step="1000"
              />
              {directPrice && !isNaN(parseFloat(directPrice)) && (
                <p className="text-sm text-slate-600">
                  Giảm:{" "}
                  {Math.round(((originalPrice - parseFloat(directPrice)) / originalPrice) * 100 * 10) / 10}%
                </p>
              )}
            </div>
            <Button onClick={handleConfirmDirect} className="w-full" data-testid="button-confirm-direct-price">
              Xác nhận
            </Button>
          </TabsContent>
        </Tabs>

        <div className="flex gap-2 pt-4">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="flex-1"
            data-testid="button-cancel-price-edit"
          >
            Hủy
          </Button>
          {item.discountedPrice && (
            <Button
              variant="outline"
              onClick={handleReset}
              className="flex-1 text-slate-600"
              data-testid="button-reset-price"
            >
              Đặt lại
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
