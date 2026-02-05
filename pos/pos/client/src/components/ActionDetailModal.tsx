import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Package,
  TrendingUp,
  TrendingDown,
  Calendar,
  AlertTriangle,
  DollarSign,
  ShoppingCart,
  ArrowRight,
  Tag,
  Download,
  RefreshCw,
} from "lucide-react";
import type { ActionRecommendation } from "@/../../shared/schema";

interface ActionDetailModalProps {
  action: ActionRecommendation | null;
  open: boolean;
  onClose: () => void;
  onComplete?: () => void;
  onActionTriggered?: () => void;
}

interface ProductDetail {
  id: string;
  sku: string;
  name: string;
  currentStock: number;
  stockWarning: number;
  costPrice: number;
  sellPrice: number;
  expiryDate?: Date | null;
  category?: string;
  barcode?: string;
  unit?: string;
  // Sales data
  soldToday: number;
  sold7Days: number;
  sold30Days: number;
  sold7DaysAvg: number;
  // Score data
  score?: number;
  classification?: string;
  // Lot data
  lots?: {
    lotNumber: string;
    quantity: number;
    expiryDate: Date;
    daysToExpiry: number;
  }[];
}

export function ActionDetailModal({
  action,
  open,
  onClose,
  onComplete,
  onActionTriggered,
}: ActionDetailModalProps) {
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    if (open && action?.productId) {
      fetchProductDetail(action.productId);
    }
  }, [open, action?.productId]);

  const fetchProductDetail = async (productId: string) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/strategy/products/${productId}/detail`, {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setProduct(data.product);
      }
    } catch (error) {
      console.error("Failed to fetch product detail:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleComplete = async () => {
    setCompleting(true);
    try {
      const response = await fetch(`/api/strategy/actions/${action?.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: "completed" }),
      });

      if (response.ok) {
        onComplete?.();
        onClose();
      }
    } catch (error) {
      console.error("Failed to complete action:", error);
    } finally {
      setCompleting(false);
    }
  };

  const handleQuickAction = async (actionType: string) => {
    // Navigate to the relevant page with pre-filled data
    if (!product) return;

    switch (actionType) {
      case "import":
        // Navigate to import receipt with this product pre-selected
        window.location.href = `/import-receipt?productId=${product.id}`;
        break;
      case "promo":
        // Navigate to products edit page
        window.location.href = `/products?edit=${product.id}`;
        break;
      case "clearance":
        // Could trigger a bulk price update
        if (confirm(`Giảm giá 30% cho ${product.name} để xả hàng?`)) {
          await fetch(`/api/products/${product.id}/clearance`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ discountPercent: 30 }),
          });
          onActionTriggered?.();
          onClose();
        }
        break;
    }
  };

  if (!action) return null;

  const getScoreColor = (score?: number) => {
    if (!score) return "text-gray-600";
    if (score >= 8) return "text-green-600";
    if (score >= 6) return "text-yellow-600";
    if (score >= 4) return "text-orange-600";
    return "text-red-600";
  };

  const getStockStatus = (current: number, warning: number) => {
    if (current <= 0) return { label: "Hết hàng", color: "bg-red-100 text-red-700" };
    if (current <= warning * 0.3) return { label: "Cực thấp", color: "bg-red-100 text-red-700" };
    if (current <= warning) return { label: "Thấp", color: "bg-orange-100 text-orange-700" };
    if (current <= warning * 2) return { label: "Bình thường", color: "bg-yellow-100 text-yellow-700" };
    return { label: "Tốt", color: "bg-green-100 text-green-700" };
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>Chi tiết hành động</span>
            {action.storeContext?.storeName && (
              <Badge variant="outline" className="ml-2">
                {action.storeContext.storeName}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            Thông tin chi tiết và hành động đề xuất
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <RefreshCw className="w-6 h-6 animate-spin text-teal-600" />
          </div>
        ) : (
          <div className="space-y-4">
            {/* Action Summary */}
            <Card className="border-blue-200 bg-blue-50/30">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{action.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {action.description && (
                  <p className="text-sm text-slate-700">{action.description}</p>
                )}
                {action.suggestion && (
                  <div className="bg-white p-3 rounded-lg border border-blue-200">
                    <p className="text-xs font-medium text-slate-600 mb-1">Đề xuất:</p>
                    <p className="text-sm text-blue-800">{action.suggestion}</p>
                  </div>
                )}
                {action.expectedImpact && (
                  <div className="flex items-start gap-2 text-sm">
                    <TrendingUp className="w-4 h-4 text-green-600 mt-0.5" />
                    <div>
                      <span className="font-medium text-slate-700">Kết quả mong đợi: </span>
                      <span className="text-slate-600">{action.expectedImpact}</span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {product && (
              <>
                {/* Product Header */}
                <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg">
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-16 bg-white rounded-lg flex items-center justify-center border">
                        <Package className="w-8 h-8 text-slate-400" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-lg text-slate-800">{product.name}</h3>
                        <p className="text-sm text-slate-600">SKU: {product.sku}</p>
                        <div className="flex items-center gap-2 mt-1">
                          {product.category && (
                            <Badge variant="outline" className="text-xs">{product.category}</Badge>
                          )}
                          {product.barcode && (
                            <span className="text-xs text-slate-500">Barcode: {product.barcode}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="text-right ml-4">
                    <p className="text-xs text-slate-500">Giá bán</p>
                    <p className="text-xl font-bold text-slate-800">
                      {(product.sellPrice / 1000).toFixed(0)}K
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Vốn: {(product.costPrice / 1000).toFixed(0)}K
                    </p>
                  </div>
                </div>

                {/* Stock Status */}
                <div className="grid grid-cols-2 gap-4">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <Package className="w-4 h-4" />
                        Tồn kho
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-end justify-between mb-2">
                        <div>
                          <p className="text-2xl font-bold">{product.currentStock}</p>
                          <p className="text-xs text-slate-500">{product.unit || "cái"}</p>
                        </div>
                        <Badge className={getStockStatus(product.currentStock, product.stockWarning).color}>
                          {getStockStatus(product.currentStock, product.stockWarning).label}
                        </Badge>
                      </div>
                      <Progress
                        value={Math.min((product.currentStock / (product.stockWarning * 3)) * 100, 100)}
                        className="h-2"
                      />
                      <p className="text-xs text-slate-500 mt-1">
                        Cảnh báo: {product.stockWarning} {product.unit || "cái"}
                      </p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <ShoppingCart className="w-4 h-4" />
                        Bán chạy
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-600">Hôm nay</span>
                          <span className="font-medium">{product.soldToday}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-600">7 ngày</span>
                          <span className="font-medium">{product.sold7Days}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-600">Trung bình/ngày</span>
                          <span className="font-medium">{product.sold7DaysAvg.toFixed(1)}</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Expiring Lots */}
                {product.lots && product.lots.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <Calendar className="w-4 h-4" />
                        Lô hàng sắp hết hạn
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        {product.lots.map((lot) => (
                          <div
                            key={lot.lotNumber}
                            className={`flex items-center justify-between p-2 rounded ${
                              lot.daysToExpiry <= 7
                                ? "bg-red-50 border border-red-200"
                                : lot.daysToExpiry <= 30
                                ? "bg-orange-50 border border-orange-200"
                                : "bg-yellow-50 border border-yellow-200"
                            }`}
                          >
                            <div>
                              <p className="text-sm font-medium">Lô: {lot.lotNumber}</p>
                              <p className="text-xs text-slate-600">
                                Còn {lot.quantity} {product.unit || "cái"}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className={`text-sm font-semibold ${
                                lot.daysToExpiry <= 7 ? "text-red-700" :
                                lot.daysToExpiry <= 30 ? "text-orange-700" :
                                "text-yellow-700"
                              }`}>
                                {lot.daysToExpiry} ngày
                              </p>
                              <p className="text-xs text-slate-500">
                                {new Date(lot.expiryDate).toLocaleDateString("vi-VN")}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Product Score */}
                {product.score !== undefined && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium flex items-center gap-2">
                        <Tag className="w-4 h-4" />
                        Điểm số sản phẩm
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center gap-4">
                        <div className={`text-4xl font-bold ${getScoreColor(product.score)}`}>
                          {product.score.toFixed(1)}
                        </div>
                        <div className="flex-1">
                          <Badge
                            className={product.classification === "green" ? "bg-green-100 text-green-700" :
                                       product.classification === "yellow" ? "bg-yellow-100 text-yellow-700" :
                                       product.classification === "red" ? "bg-orange-100 text-orange-700" :
                                       "bg-red-100 text-red-700"}
                          >
                            {product.classification === "green" ? "Tuyển chọn" :
                             product.classification === "yellow" ? "Tiềm năng" :
                             product.classification === "red" ? "Cần cải thiện" : "Ngừng kinh doanh"}
                          </Badge>
                          <Progress value={product.score * 10} className="h-2 mt-2" />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Quick Actions */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">Hành động nhanh</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <Button
                        variant="outline"
                        className="flex items-center gap-2 h-auto py-3"
                        onClick={() => handleQuickAction("import")}
                      >
                        <Download className="w-4 h-4" />
                        <div className="text-left">
                          <p className="font-medium text-sm">Nhập hàng</p>
                          <p className="text-xs text-slate-500">Tạo phiếu nhập</p>
                        </div>
                        <ArrowRight className="w-4 h-4 ml-auto" />
                      </Button>

                      <Button
                        variant="outline"
                        className="flex items-center gap-2 h-auto py-3"
                        onClick={() => handleQuickAction("promo")}
                      >
                        <Tag className="w-4 h-4" />
                        <div className="text-left">
                          <p className="font-medium text-sm">Khuyến mãi</p>
                          <p className="text-xs text-slate-500">Tạo chương trình</p>
                        </div>
                        <ArrowRight className="w-4 h-4 ml-auto" />
                      </Button>

                      <Button
                        variant="outline"
                        className="flex items-center gap-2 h-auto py-3 border-orange-200 hover:bg-orange-50"
                        onClick={() => handleQuickAction("clearance")}
                      >
                        <DollarSign className="w-4 h-4 text-orange-600" />
                        <div className="text-left">
                          <p className="font-medium text-sm text-orange-700">Xả hàng</p>
                          <p className="text-xs text-orange-500">Giảm giá 30%</p>
                        </div>
                        <ArrowRight className="w-4 h-4 ml-auto text-orange-600" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}

            {/* Context Data */}
            {action.contextData && (
              <Card className="bg-slate-50">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Dữ liệu tham chiếu</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    {action.contextData.score !== undefined && (
                      <div>
                        <p className="text-slate-500">Điểm số</p>
                        <p className="font-medium">{action.contextData.score}</p>
                      </div>
                    )}
                    {action.contextData.stockLevel !== undefined && (
                      <div>
                        <p className="text-slate-500">Tồn kho</p>
                        <p className="font-medium">{action.contextData.stockLevel}</p>
                      </div>
                    )}
                    {action.contextData.daysToExpiry !== undefined && (
                      <div>
                        <p className="text-slate-500">Còn lại</p>
                        <p className="font-medium">{action.contextData.daysToExpiry} ngày</p>
                      </div>
                    )}
                    {action.contextData.dailySales !== undefined && (
                      <div>
                        <p className="text-slate-500">Bán/ngày</p>
                        <p className="font-medium">{action.contextData.dailySales.toFixed(1)}</p>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Footer Actions */}
            <div className="flex items-center justify-between pt-4 border-t">
              <Button variant="outline" onClick={onClose}>
                Đóng
              </Button>
              <Button
                onClick={handleComplete}
                disabled={completing}
                className="bg-green-600 hover:bg-green-700"
              >
                {completing ? "Đang xử lý..." : "Đã hoàn thành"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
