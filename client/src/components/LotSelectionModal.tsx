import { useState } from "react";
import { apiRequest } from "@/lib/queryClient";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { AlertCircle } from "lucide-react";

interface ProductLot {
  id: string;
  lotNumber: string;
  expiryDate: string | null;
  quantity: number;
  costPrice: number;
}

interface ProductInfo {
  id: string;
  sku: string;
  name: string;
  sellPrice: number;
  unit: string;
  imageUrl?: string | null;
}

interface LotSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: ProductInfo | null;
  lots: ProductLot[];
  onConfirm: (lotId: string, lot: ProductLot) => void;
  quantity?: number;
}

export default function LotSelectionModal({
  isOpen,
  onClose,
  product,
  lots,
  onConfirm,
  quantity = 1,
}: LotSelectionModalProps) {
  const [selectedLotId, setSelectedLotId] = useState<string>("");

  // Auto-select earliest expiring lot (FEFO)
  useState(() => {
    if (lots.length > 0 && !selectedLotId) {
      // Sort by expiry date - null comes last
      const sortedLots = [...lots].sort((a, b) => {
        if (!a.expiryDate) return 1;
        if (!b.expiryDate) return -1;
        return new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime();
      });
      // Select first lot with enough quantity
      const firstValidLot = sortedLots.find(lot => lot.quantity >= quantity);
      if (firstValidLot) setSelectedLotId(firstValidLot.id);
    }
  });

  const selectedLot = lots.find(lot => lot.id === selectedLotId);

  const getExpiryColor = (expiryDate: string | null) => {
    if (!expiryDate) return "";
    const days = Math.ceil((new Date(expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (days < 0) return "bg-gray-200 text-gray-700";
    if (days <= 7) return "bg-red-100 text-red-800";
    if (days <= 30) return "bg-orange-100 text-orange-800";
    return "bg-green-100 text-green-800";
  };

  const getExpiryText = (expiryDate: string | null) => {
    if (!expiryDate) return "Không hạn";
    const days = Math.ceil((new Date(expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (days < 0) return `Đã hết hạn`;
    if (days === 0) return `Hết hạn hôm nay`;
    return `${days} ngày nữa`;
  };

  const handleConfirm = () => {
    if (!selectedLot) return;
    onConfirm(selectedLotId, selectedLot);
    setSelectedLotId("");
    onClose();
  };

  const sortedLots = [...lots].sort((a, b) => {
    if (!a.expiryDate) return 1;
    if (!b.expiryDate) return -1;
    return new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime();
  });

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Chọn lô hàng</DialogTitle>
        </DialogHeader>

        {product && (
          <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg mb-4">
            {product.imageUrl ? (
              <img src={product.imageUrl} alt={product.name} className="w-12 h-12 object-contain rounded" />
            ) : (
              <div className="w-12 h-12 bg-slate-200 rounded flex items-center justify-center text-slate-400 text-xs">—</div>
            )}
            <div>
              <div className="font-medium">{product.name}</div>
              <div className="text-sm text-slate-600">SKU: {product.sku}</div>
            </div>
          </div>
        )}

        <div className="mb-4 text-sm text-slate-600">
          Sản phẩm này có {lots.length} lô hàng. Chọn lô để bán.
        </div>

        {lots.length === 0 ? (
          <div className="flex items-center gap-2 text-amber-600 bg-amber-50 p-3 rounded-lg">
            <AlertCircle className="h-5 w-5" />
            <span>Sản phẩm chưa có lô hàng nào</span>
          </div>
        ) : (
          <RadioGroup value={selectedLotId} onValueChange={setSelectedLotId}>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {sortedLots.map((lot) => {
                const isDisabled = lot.quantity < quantity;
                return (
                  <div
                    key={lot.id}
                    className={`flex items-start gap-3 p-3 border rounded-lg transition-colors ${
                      isDisabled
                        ? "opacity-50 bg-slate-50"
                        : selectedLotId === lot.id
                        ? "border-blue-500 bg-blue-50"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <RadioGroupItem
                      value={lot.id}
                      id={lot.id}
                      disabled={isDisabled}
                      className="mt-1"
                    />
                    <Label
                      htmlFor={lot.id}
                      className={`flex-1 cursor-pointer ${isDisabled ? "cursor-not-allowed" : ""}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{lot.lotNumber}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-slate-600">{lot.quantity} {product?.unit}</span>
                          {lot.expiryDate && (
                            <Badge className={getExpiryColor(lot.expiryDate)}>
                              {getExpiryText(lot.expiryDate)}
                            </Badge>
                          )}
                        </div>
                      </div>
                      {lot.expiryDate && (
                        <div className="text-sm text-slate-600 mt-1">
                          Hạn: {new Date(lot.expiryDate).toLocaleDateString('vi-VN')}
                        </div>
                      )}
                      {isDisabled && (
                        <div className="text-sm text-red-600 mt-1">
                          Không đủ hàng (cần {quantity})
                        </div>
                      )}
                    </Label>
                  </div>
                );
              })}
            </div>
          </RadioGroup>
        )}

        <div className="flex justify-end gap-2 mt-4">
          <Button variant="outline" onClick={onClose}>
            Hủy
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!selectedLot || (lots.find(l => l.id === selectedLotId)?.quantity ?? 0) < quantity}
          >
            Xác nhận
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
