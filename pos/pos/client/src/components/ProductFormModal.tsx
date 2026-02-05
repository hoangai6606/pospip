import { useState, useEffect } from "react";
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

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  costPrice: number;
  sellPrice: number;
  stockWarning: number;
  currentStock: number;
  status: "active" | "inactive";
  expiryDate?: string | Date | null;
  expiryWarning?: number | null;
  supplier?: string | null;
  imageUrl?: string | null;
}

interface ProductFormData {
  sku: string;
  name: string;
  category: string;
  unit: string;
  costPrice: number;
  sellPrice: number;
  stockWarning: number;
  currentStock: number;
  status: "active" | "inactive";
  expiryDate?: string | null;
  expiryWarning?: number | null;
  supplier?: string | null;
  imageUrl?: string | null;
}

interface ProductFormModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  product?: Product;
  onSave: (formData: ProductFormData) => void;
  onValidationError: (message: string) => void;
}

export default function ProductFormModal({
  isOpen,
  onOpenChange,
  product,
  onSave,
  onValidationError,
}: ProductFormModalProps) {
  const [formData, setFormData] = useState<ProductFormData>({
    sku: "",
    name: "",
    category: "",
    unit: "",
    costPrice: 0,
    sellPrice: 0,
    stockWarning: 0,
    currentStock: 0,
    status: "active",
    expiryDate: "",
    expiryWarning: null,
    supplier: "",
    imageUrl: "",
  });

  useEffect(() => {
    if (product) {
      setFormData({
        sku: product.sku,
        name: product.name,
        category: product.category,
        unit: product.unit,
        costPrice: product.costPrice,
        sellPrice: product.sellPrice,
        stockWarning: product.stockWarning,
        currentStock: product.currentStock,
        status: product.status,
        expiryDate: product.expiryDate ? new Date(product.expiryDate).toISOString().split('T')[0] : "",
        expiryWarning: product.expiryWarning || null,
        supplier: product.supplier || "",
        imageUrl: product.imageUrl || "",
      });
    } else {
      setFormData({
        sku: "",
        name: "",
        category: "",
        unit: "",
        costPrice: 0,
        sellPrice: 0,
        stockWarning: 0,
        currentStock: 0,
        status: "active",
        expiryDate: "",
        expiryWarning: null,
        supplier: "",
        imageUrl: "",
      });
    }
  }, [product, isOpen]);

  const handleSave = () => {
    if (!formData.name || !formData.sku || !formData.category || !formData.unit) {
      onValidationError("Vui lòng điền đầy đủ thông tin sản phẩm (bao gồm tên, SKU, danh mục, đơn vị)");
      return;
    }
    
    if (formData.costPrice <= 0 || formData.sellPrice <= 0) {
      onValidationError("Giá vốn và giá bán lẻ phải lớn hơn 0");
      return;
    }

    onSave(formData);
    onOpenChange(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{product ? "Sửa sản phẩm" : "Thêm sản phẩm mới"}</DialogTitle>
          <DialogDescription>
            {product ? "Cập nhật thông tin sản phẩm" : "Nhập thông tin sản phẩm mới"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Mã SKU *</Label>
              <Input
                placeholder="SKU001"
                value={formData.sku}
                onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                data-testid="input-sku"
              />
            </div>
            <div className="space-y-2">
              <Label>Tên sản phẩm *</Label>
              <Input
                placeholder="Nước Cola 350ml"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                data-testid="input-name"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Danh mục *</Label>
              <Input
                placeholder="Nước uống"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                data-testid="input-category"
              />
            </div>
            <div className="space-y-2">
              <Label>Đơn vị tính *</Label>
              <Input
                placeholder="chai, lon, chiếc, gói..."
                value={formData.unit}
                onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                data-testid="input-unit"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Giá vốn (đ) *</Label>
              <Input
                type="number"
                placeholder="5000"
                value={formData.costPrice}
                onChange={(e) =>
                  setFormData({ ...formData, costPrice: Number(e.target.value) })
                }
                data-testid="input-cost-price"
              />
            </div>
            <div className="space-y-2">
              <Label>Giá bán lẻ (đ) *</Label>
              <Input
                type="number"
                placeholder="10000"
                value={formData.sellPrice}
                onChange={(e) =>
                  setFormData({ ...formData, sellPrice: Number(e.target.value) })
                }
                data-testid="input-sell-price"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Tồn kho thực tế</Label>
              <Input
                type="number"
                placeholder="100"
                value={formData.currentStock}
                onChange={(e) =>
                  setFormData({ ...formData, currentStock: Number(e.target.value) })
                }
                data-testid="input-current-stock"
              />
            </div>
            <div className="space-y-2">
              <Label>Ngưỡng cảnh báo tồn kho</Label>
              <Input
                type="number"
                placeholder="50"
                value={formData.stockWarning}
                onChange={(e) =>
                  setFormData({ ...formData, stockWarning: Number(e.target.value) })
                }
                data-testid="input-stock-warning"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Trạng thái</Label>
            <Select
              value={formData.status}
              onValueChange={(value) =>
                setFormData({ ...formData, status: value as "active" | "inactive" })
              }
            >
              <SelectTrigger data-testid="select-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Đang kinh doanh</SelectItem>
                <SelectItem value="inactive">Ngừng kinh doanh</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Hạn sử dụng</Label>
              <Input
                type="date"
                placeholder="2025-12-31"
                value={formData.expiryDate || ""}
                onChange={(e) =>
                  setFormData({ ...formData, expiryDate: e.target.value })
                }
                data-testid="input-expiry-date"
              />
            </div>
            <div className="space-y-2">
              <Label>Cảnh báo trước hạn (ngày)</Label>
              <Input
                type="number"
                placeholder="30"
                value={formData.expiryWarning || ""}
                onChange={(e) =>
                  setFormData({ ...formData, expiryWarning: e.target.value ? Number(e.target.value) : null })
                }
                data-testid="input-expiry-warning"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Nhà cung cấp</Label>
            <Input
              placeholder="Coca Cola Vietnam"
              value={formData.supplier || ""}
              onChange={(e) =>
                setFormData({ ...formData, supplier: e.target.value })
              }
              data-testid="input-supplier"
            />
          </div>

          <div className="space-y-2">
            <Label>URL hình ảnh</Label>
            <Input
              placeholder="https://example.com/product.jpg"
              value={formData.imageUrl || ""}
              onChange={(e) =>
                setFormData({ ...formData, imageUrl: e.target.value })
              }
              data-testid="input-image-url"
            />
            {formData.imageUrl && (
              <div className="mt-2">
                <img 
                  src={formData.imageUrl} 
                  alt="Preview" 
                  className="w-20 h-20 object-contain rounded border" 
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                  }}
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-3 justify-end pt-4">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            data-testid="button-cancel"
          >
            Hủy
          </Button>
          <Button onClick={handleSave} data-testid="button-save-product">
            {product ? "Cập nhật" : "Thêm"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
