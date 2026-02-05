import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Trash2, Edit2, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface ProductLot {
  id: string;
  productId: string;
  lotNumber: string;
  expiryDate: string | null;
  quantity: number;
  costPrice: number;
  supplier: string | null;
  receivedDate: string;
  notes: string | null;
}

interface ProductInfo {
  id: string;
  sku: string;
  name: string;
}

interface LotManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: ProductInfo | null;
}

interface LotFormData {
  lotNumber: string;
  expiryDate: string;
  quantity: number;
  costPrice: number;
  supplier: string;
  notes: string;
}

export default function LotManagementModal({ isOpen, onClose, product }: LotManagementModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isAddingLot, setIsAddingLot] = useState(false);
  const [editingLot, setEditingLot] = useState<ProductLot | null>(null);
  const [lotForm, setLotForm] = useState<LotFormData>({
    lotNumber: "",
    expiryDate: "",
    quantity: 0,
    costPrice: 0,
    supplier: "",
    notes: "",
  });

  // Fetch lots for this product
  const { data: lotsData, isLoading } = useQuery({
    queryKey: ["/api/products", product?.id, "lots"],
    queryFn: async () => {
      if (!product) return [];
      const res = await apiRequest("GET", `/api/products/${product.id}/lots`);
      const json = await res.json();
      return json.lots || [];
    },
    enabled: isOpen && !!product,
  });

  const lots = lotsData || [];

  // Calculate total stock
  const totalStock = lots.reduce((sum: number, lot: ProductLot) => sum + lot.quantity, 0);

  // Create/Update lot mutation
  const upsertLotMutation = useMutation({
    mutationFn: async (data: LotFormData & { lotId?: string }) => {
      const payload = {
        productId: product!.id,
        lotNumber: data.lotNumber,
        expiryDate: data.expiryDate || null,
        quantity: data.quantity,
        costPrice: data.costPrice,
        supplier: data.supplier || null,
        notes: data.notes || null,
      };

      if (data.lotId) {
        // Update existing lot
        const res = await apiRequest("PATCH", `/api/lots/${data.lotId}`, {
          quantity: data.quantity,
          notes: data.notes,
          costPrice: data.costPrice,
        });
        return await res.json();
      } else {
        // Create new lot
        const res = await apiRequest("POST", "/api/lots", payload);
        return await res.json();
      }
    },
    onSuccess: (_, data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/products", product?.id, "lots"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      toast({
        title: "Thành công",
        description: data.lotId ? "Cập nhật lô hàng thành công" : "Thêm lô hàng thành công",
      });
      setIsAddingLot(false);
      setEditingLot(null);
      resetForm();
    },
    onError: (error: any) => {
      toast({
        title: "Lỗi",
        description: error.message || "Không thể lưu lô hàng",
        variant: "destructive",
      });
    },
  });

  // Delete lot mutation
  const deleteLotMutation = useMutation({
    mutationFn: async (lotId: string) => {
      await apiRequest("DELETE", `/api/lots/${lotId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/products", product?.id, "lots"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      toast({
        title: "Thành công",
        description: "Xóa lô hàng thành công",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Lỗi",
        description: error.message || "Không thể xóa lô hàng",
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setLotForm({
      lotNumber: "",
      expiryDate: "",
      quantity: 0,
      costPrice: 0,
      supplier: "",
      notes: "",
    });
  };

  const handleAddLot = () => {
    if (!lotForm.lotNumber || lotForm.quantity <= 0 || lotForm.costPrice <= 0) {
      toast({
        title: "Lỗi",
        description: "Vui lòng nhập đầy đủ thông tin",
        variant: "destructive",
      });
      return;
    }
    upsertLotMutation.mutate(lotForm);
  };

  const handleUpdateLot = () => {
    if (lotForm.quantity < 0 || lotForm.costPrice < 0) {
      toast({
        title: "Lỗi",
        description: "Số lượng và giá vốn phải lớn hơn hoặc bằng 0",
        variant: "destructive",
      });
      return;
    }
    upsertLotMutation.mutate({ ...lotForm, lotId: editingLot!.id });
  };

  const handleEditLot = (lot: ProductLot) => {
    setEditingLot(lot);
    setLotForm({
      lotNumber: lot.lotNumber,
      expiryDate: lot.expiryDate ? new Date(lot.expiryDate).toISOString().split('T')[0] : "",
      quantity: lot.quantity,
      costPrice: lot.costPrice,
      supplier: lot.supplier || "",
      notes: lot.notes || "",
    });
    setIsAddingLot(true);
  };

  const handleDeleteLot = (lot: ProductLot) => {
    if (lot.quantity > 0) {
      toast({
        title: "Không thể xóa",
        description: "Chỉ có thể xóa lô đã hết hàng (quantity = 0)",
        variant: "destructive",
      });
      return;
    }
    if (confirm(`Xóa lô "${lot.lotNumber}"?`)) {
      deleteLotMutation.mutate(lot.id);
    }
  };

  const getExpiryColor = (expiryDate: string | null) => {
    if (!expiryDate) return "";
    const days = Math.ceil((new Date(expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (days < 0) return "bg-gray-200 text-gray-700"; // Expired
    if (days <= 7) return "bg-red-100 text-red-800"; // Expires within 7 days
    if (days <= 30) return "bg-orange-100 text-orange-800"; // Expires within 30 days
    return "bg-green-100 text-green-800"; // Good
  };

  const getExpiryText = (expiryDate: string | null) => {
    if (!expiryDate) return "—";
    const days = Math.ceil((new Date(expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (days < 0) return `Đã hết hạn`;
    if (days === 0) return `Hết hạn hôm nay`;
    return `Còn ${days} ngày`;
  };

  const handleClose = () => {
    setIsAddingLot(false);
    setEditingLot(null);
    resetForm();
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Quản lý lô hàng</DialogTitle>
          <div className="text-sm text-slate-600">
            {product?.sku} - {product?.name}
          </div>
        </DialogHeader>

        {/* Summary */}
        <div className="flex items-center gap-4 p-4 bg-slate-50 rounded-lg">
          <div className="text-sm">
            <span className="text-slate-600">Tổng số lô:</span>
            <span className="ml-2 font-semibold">{lots.length}</span>
          </div>
          <div className="text-sm">
            <span className="text-slate-600">Tổng tồn kho:</span>
            <span className="ml-2 font-semibold">{totalStock}</span>
          </div>
        </div>

        {/* Lots Table */}
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead>Số lô</TableHead>
                <TableHead>Hạn sử dụng</TableHead>
                <TableHead className="text-right">Số lượng</TableHead>
                <TableHead className="text-right">Giá vốn</TableHead>
                <TableHead>Nhà cung cấp</TableHead>
                <TableHead className="text-right">Hành động</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-slate-500">
                    Đang tải...
                  </TableCell>
                </TableRow>
              ) : lots.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-slate-500">
                    Chưa có lô hàng nào
                  </TableCell>
                </TableRow>
              ) : (
                lots.map((lot: ProductLot) => (
                  <TableRow key={lot.id}>
                    <TableCell className="font-medium">{lot.lotNumber}</TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        {lot.expiryDate ? (
                          <>
                            <span className="text-sm">
                              {new Date(lot.expiryDate).toLocaleDateString('vi-VN')}
                            </span>
                            <Badge className={`w-fit ${getExpiryColor(lot.expiryDate)}`}>
                              {getExpiryText(lot.expiryDate)}
                            </Badge>
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-medium">{lot.quantity}</TableCell>
                    <TableCell className="text-right">{lot.costPrice.toLocaleString('vi-VN')}đ</TableCell>
                    <TableCell>{lot.supplier || "—"}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleEditLot(lot)}
                        className="h-8 w-8 p-0"
                      >
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteLot(lot)}
                        className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                        disabled={lot.quantity > 0}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Add/Edit Lot Form */}
        {isAddingLot ? (
          <div className="border rounded-lg p-4 bg-slate-50">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">
                {editingLot ? "Cập nhật lô hàng" : "Thêm lô hàng mới"}
              </h3>
              <Button variant="ghost" size="sm" onClick={() => {
                setIsAddingLot(false);
                setEditingLot(null);
                resetForm();
              }}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="lotNumber">Số lô *</Label>
                <Input
                  id="lotNumber"
                  value={lotForm.lotNumber}
                  onChange={(e) => setLotForm({ ...lotForm, lotNumber: e.target.value })}
                  disabled={!!editingLot}
                  placeholder="VD: LOT2024-001"
                />
              </div>
              <div>
                <Label htmlFor="expiryDate">Hạn sử dụng</Label>
                <Input
                  id="expiryDate"
                  type="date"
                  value={lotForm.expiryDate}
                  onChange={(e) => setLotForm({ ...lotForm, expiryDate: e.target.value })}
                  min={new Date().toISOString().split('T')[0]}
                />
              </div>
              <div>
                <Label htmlFor="quantity">Số lượng *</Label>
                <Input
                  id="quantity"
                  type="number"
                  min="0"
                  value={lotForm.quantity}
                  onChange={(e) => setLotForm({ ...lotForm, quantity: parseInt(e.target.value) || 0 })}
                />
              </div>
              <div>
                <Label htmlFor="costPrice">Giá vốn *</Label>
                <Input
                  id="costPrice"
                  type="number"
                  min="0"
                  value={lotForm.costPrice}
                  onChange={(e) => setLotForm({ ...lotForm, costPrice: parseInt(e.target.value) || 0 })}
                />
              </div>
              <div>
                <Label htmlFor="supplier">Nhà cung cấp</Label>
                <Input
                  id="supplier"
                  value={lotForm.supplier}
                  onChange={(e) => setLotForm({ ...lotForm, supplier: e.target.value })}
                  placeholder="Tên nhà cung cấp"
                />
              </div>
              <div>
                <Label htmlFor="notes">Ghi chú</Label>
                <Input
                  id="notes"
                  value={lotForm.notes}
                  onChange={(e) => setLotForm({ ...lotForm, notes: e.target.value })}
                  placeholder="Ghi chú về lô hàng"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-4">
              <Button
                variant="outline"
                onClick={() => {
                  setIsAddingLot(false);
                  setEditingLot(null);
                  resetForm();
                }}
              >
                Hủy
              </Button>
              <Button
                onClick={editingLot ? handleUpdateLot : handleAddLot}
                disabled={upsertLotMutation.isPending}
              >
                {editingLot ? "Cập nhật" : "Thêm lô hàng"}
              </Button>
            </div>
          </div>
        ) : (
          <Button onClick={() => setIsAddingLot(true)} className="w-full">
            <Plus className="h-4 w-4 mr-2" />
            Thêm lô hàng mới
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
