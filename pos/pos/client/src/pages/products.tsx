import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import MainLayout from "@/components/MainLayout";
import ProductFormModal from "@/components/ProductFormModal";
import LotManagementModal from "@/components/LotManagementModal";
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
import { useToast } from "@/hooks/use-toast";
import { Plus, Edit2, Trash2, Search, Upload, Download, ChevronLeft, ChevronRight, Package } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import * as XLSX from "xlsx";

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  barcode?: string | null;
  costPrice: number;
  sellPrice: number;
  stockWarning: number;
  currentStock: number;
  expiryDate?: string | Date | null;
  expiryWarning?: number | null;
  supplier?: string | null;
  lotNumber?: string | null;
  imageUrl?: string | null;
  status: "active" | "inactive";
  createdAt?: Date;
}

interface ProductFormData {
  sku: string;
  name: string;
  category: string;
  unit: string;
  costPrice: number;
  sellPrice: number;
  stockWarning: number;
  status: "active" | "inactive";
}

export default function Products() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedSupplier, setSelectedSupplier] = useState<string>("all");
  const [selectedLotNumber, setSelectedLotNumber] = useState<string>("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isLotModalOpen, setIsLotModalOpen] = useState(false);
  const [selectedProductForLots, setSelectedProductForLots] = useState<Product | null>(null);
  const [page, setPage] = useState(1);
  const [limit] = useState(50);

  // Fetch filter options (categories, suppliers, lot numbers)
  const { data: filterOptions } = useQuery({
    queryKey: ["/api/products/filters"],
    queryFn: async () => {
      try {
        const res = await apiRequest("GET", "/api/products/filters");
        return await res.json();
      } catch (error) {
        return { categories: [], suppliers: [], lotNumbers: [] };
      }
    },
  });

  // Debounce search - wait 500ms after user stops typing
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1); // Reset to first page on search
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [selectedCategory, selectedSupplier, selectedLotNumber]);

  // Fetch products with server-side pagination and filters
  const { data: productsResponse, isLoading } = useQuery({
    queryKey: ["/api/products", page, limit, debouncedSearch, selectedCategory, selectedSupplier, selectedLotNumber],
    queryFn: async () => {
      try {
        const params = new URLSearchParams({
          page: page.toString(),
          limit: limit.toString(),
          ...(debouncedSearch && { search: debouncedSearch }),
          ...(selectedCategory !== "all" && { category: selectedCategory }),
          ...(selectedSupplier !== "all" && { supplier: selectedSupplier }),
          ...(selectedLotNumber !== "all" && { lotNumber: selectedLotNumber }),
        });
        const res = await apiRequest("GET", `/api/products?${params}`);
        return await res.json();
      } catch (error) {
        return { products: [], totalCount: 0, totalPages: 0 };
      }
    },
  });

  const products = productsResponse?.products || [];
  const totalCount = productsResponse?.totalCount || 0;
  const totalPages = productsResponse?.totalPages || 1;

  // Create product mutation
  const createMutation = useMutation({
    mutationFn: async (formData: ProductFormData) => {
      const res = await apiRequest("POST", "/api/products", formData);
      return await res.json();
    },
    onSuccess: (_, formData) => {
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      toast({
        title: "Thành công",
        description: `Thêm sản phẩm "${formData.name}" thành công`,
      });
      setIsModalOpen(false);
    },
    onError: (error: any) => {
      toast({
        title: "Lỗi",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Update product mutation
  const updateMutation = useMutation({
    mutationFn: async (formData: ProductFormData) => {
      if (!editingProduct) throw new Error("No product selected");
      const res = await apiRequest("PATCH", `/api/products/${editingProduct.id}`, formData);
      return await res.json();
    },
    onSuccess: (_, formData) => {
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      toast({
        title: "Thành công",
        description: `Cập nhật sản phẩm "${formData.name}" thành công`,
      });
      setIsModalOpen(false);
      setEditingProduct(null);
    },
    onError: (error: any) => {
      toast({
        title: "Lỗi",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Delete product mutation
  const deleteMutation = useMutation({
    mutationFn: async (productId: string) => {
      const res = await apiRequest("DELETE", `/api/products/${productId}`);
      return await res.json();
    },
    onSuccess: (_, productId) => {
      const product = products.find(p => p.id === productId);
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      toast({
        title: "Thành công",
        description: `Đã xóa sản phẩm "${product?.name}"`,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Lỗi",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Handle opening modal for add/edit
  const handleOpenModal = (product?: Product) => {
    if (product) {
      setEditingProduct(product);
    } else {
      setEditingProduct(null);
    }
    setIsModalOpen(true);
  };

  // Handle saving product
  const handleSaveProduct = (formData: ProductFormData) => {
    if (editingProduct) {
      updateMutation.mutate(formData);
    } else {
      createMutation.mutate(formData);
    }
  };

  const handleValidationError = (message: string) => {
    toast({
      title: "Lỗi",
      description: message,
      variant: "destructive",
    });
  };

  // Handle deleting product
  const handleDeleteProduct = (productId: string) => {
    deleteMutation.mutate(productId);
  };

  const profit = (costPrice: number, sellPrice: number) => {
    return sellPrice - costPrice;
  };

  const profitMargin = (costPrice: number, sellPrice: number) => {
    return costPrice > 0 ? ((profit(costPrice, sellPrice) / costPrice) * 100).toFixed(1) : 0;
  };

  // Export products to Excel
  const handleExportToExcel = async () => {
    try {
      // Fetch ALL products without pagination for export
      const res = await apiRequest("GET", "/api/products?limit=999999&page=1");
      const allProductsResponse = await res.json();
      const allProducts = allProductsResponse?.products || [];

      // Prepare data for export using all products
      const exportData = allProducts.map((product: any) => ({
        SKU: product.sku,
        "Tên sản phẩm": product.name,
        "Danh mục": product.category,
        "Đơn vị": product.unit,
        "Barcode": product.barcode || "",
        "Giá vốn": product.costPrice,
        "Giá bán": product.sellPrice,
        "Tồn kho hiện tại": product.currentStock,
        "Cảnh báo tồn kho": product.stockWarning,
        "Hạn sử dụng": product.expiryDate ? new Date(product.expiryDate).toISOString().split('T')[0] : "",
        "Cảnh báo hạn (ngày)": product.expiryWarning || "",
        "Nhà cung cấp": product.supplier || "",
        "Lô hàng": product.lotNumber || "",
        "Trạng thái": product.status === "active" ? "Kinh doanh" : "Ngừng",
      }));

      // Create worksheet
      const worksheet = XLSX.utils.json_to_sheet(exportData);

      // Set column widths
      const colWidths = [
        { wch: 15 }, // SKU
        { wch: 40 }, // Tên sản phẩm
        { wch: 20 }, // Danh mục
        { wch: 10 }, // Đơn vị
        { wch: 15 }, // Barcode
        { wch: 12 }, // Giá vốn
        { wch: 12 }, // Giá bán
        { wch: 15 }, // Tồn kho hiện tại
        { wch: 15 }, // Cảnh báo tồn kho
        { wch: 15 }, // Hạn sử dụng
        { wch: 18 }, // Cảnh báo hạn
        { wch: 20 }, // Nhà cung cấp
        { wch: 15 }, // Lô hàng
        { wch: 12 }, // Trạng thái
      ];
      worksheet["!cols"] = colWidths;

      // Create workbook
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Sản phẩm");

      // Generate file name with timestamp
      const now = new Date();
      const timestamp = now.toISOString().slice(0, 10).replace(/-/g, "");
      const fileName = `san-pham-${timestamp}.xlsx`;

      // Download file
      XLSX.writeFile(workbook, fileName);

      // Log export activity to backend
      let logSuccess = false;
      try {
        await apiRequest("POST", "/api/products/export", { count: allProducts.length });
        logSuccess = true;
      } catch (logError) {
        console.warn("Failed to log export activity:", logError);
      }

      // Show appropriate toast
      if (logSuccess) {
        toast({
          title: "Xuất file thành công",
          description: `Đã xuất ${allProducts.length} sản phẩm ra file Excel`,
        });
      } else {
        toast({
          title: "Xuất file thành công (có cảnh báo)",
          description: "File đã xuất nhưng không ghi được vào báo cáo. Kiểm tra xem server đã restart chưa.",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Lỗi xuất file",
        description: "Không thể xuất file Excel. Vui lòng thử lại.",
        variant: "destructive",
      });
    }
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Quản lý Sản phẩm</h1>
            <p className="text-slate-600 mt-2">Quản lý toàn bộ danh sách sản phẩm trong kho</p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              onClick={handleExportToExcel}
              className="flex items-center gap-2"
              variant="outline"
              data-testid="button-export-excel"
            >
              <Download className="w-4 h-4" />
              Xuất Excel
            </Button>
            <Button
              onClick={() => handleOpenModal()}
              className="flex items-center gap-2"
              data-testid="button-add-product"
            >
              <Plus className="w-4 h-4" />
              Thêm sản phẩm
            </Button>
          </div>
        </div>

        {/* Search and Filter */}
        <Card className="bg-white border-slate-200">
          <CardContent className="pt-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Row 1: Search + Category */}
              <div className="relative">
                <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                <Input
                  placeholder="Tìm theo tên hoặc SKU..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                  data-testid="input-search"
                />
              </div>
              <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                <SelectTrigger data-testid="select-category">
                  <SelectValue placeholder="Tất cả danh mục" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả danh mục</SelectItem>
                  {filterOptions?.categories?.filter((c: string) => c.trim()).map((category: string) => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {/* Row 2: Supplier + Lot Number */}
              <Select value={selectedSupplier} onValueChange={setSelectedSupplier}>
                <SelectTrigger data-testid="select-supplier">
                  <SelectValue placeholder="Tất cả nhà cung cấp" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả nhà cung cấp</SelectItem>
                  {filterOptions?.suppliers?.filter((s: string) => s.trim()).map((supplier: string) => (
                    <SelectItem key={supplier} value={supplier}>
                      {supplier}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={selectedLotNumber} onValueChange={setSelectedLotNumber}>
                <SelectTrigger data-testid="select-lot">
                  <SelectValue placeholder="Tất cả lô hàng" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả lô hàng</SelectItem>
                  {filterOptions?.lotNumbers?.filter((l: string) => l.trim()).map((lotNumber: string) => (
                    <SelectItem key={lotNumber} value={lotNumber}>
                      {lotNumber}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-sm text-slate-600 mt-3">
              Hiển thị {products.length} / {totalCount} sản phẩm
            </p>
          </CardContent>
        </Card>

        {/* Products Table */}
        <Card className="bg-white border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Danh sách sản phẩm</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-200 hover:bg-transparent">
                    <TableHead className="text-slate-600 w-[60px]">Ảnh</TableHead>
                    <TableHead className="text-slate-600">SKU</TableHead>
                    <TableHead className="text-slate-600">Tên sản phẩm</TableHead>
                    <TableHead className="text-slate-600">Danh mục</TableHead>
                    <TableHead className="text-slate-600">Đơn vị</TableHead>
                    <TableHead className="text-slate-600 text-right">Giá vốn</TableHead>
                    <TableHead className="text-slate-600 text-right">Giá bán</TableHead>
                    <TableHead className="text-slate-600 text-right">Lợi nhuận</TableHead>
                    <TableHead className="text-slate-600 text-right">Tồn kho</TableHead>
                    <TableHead className="text-slate-600 text-right">C.báo tồn</TableHead>
                    <TableHead className="text-slate-600">Hạn SD</TableHead>
                    <TableHead className="text-slate-600">C.báo hạn</TableHead>
                    <TableHead className="text-slate-600 min-w-[120px]">Nhà cung cấp</TableHead>
                    <TableHead className="text-slate-600">Lô hàng</TableHead>
                    <TableHead className="text-slate-600 text-right">Hành động</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.length > 0 ? (
                    products.map((product) => (
                      <TableRow key={product.id} className="border-slate-200 hover:bg-slate-50">
                        <TableCell className="p-1">
                          {product.imageUrl ? (
                            <img 
                              src={product.imageUrl} 
                              alt={product.name}
                              className="w-12 h-12 object-contain rounded bg-slate-50"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className="w-12 h-12 bg-slate-100 rounded flex items-center justify-center text-slate-400 text-xs">
                              —
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="font-medium text-slate-900">
                          {product.sku}
                        </TableCell>
                        <TableCell className="text-slate-900">{product.name}</TableCell>
                        <TableCell className="text-slate-600">{product.category}</TableCell>
                        <TableCell className="text-slate-600">{product.unit}</TableCell>
                        <TableCell className="text-right text-slate-900">
                          {product.costPrice.toLocaleString('vi-VN')}đ
                        </TableCell>
                        <TableCell className="text-right text-slate-900">
                          {product.sellPrice.toLocaleString('vi-VN')}đ
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          <span className="text-green-600">
                            {profit(product.costPrice, product.sellPrice).toLocaleString('vi-VN')}đ ({profitMargin(product.costPrice, product.sellPrice)}%)
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge
                            className={
                              product.currentStock <= product.stockWarning
                                ? "bg-red-100 text-red-800"
                                : "bg-green-100 text-green-800"
                            }
                          >
                            {product.currentStock}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right text-slate-600 text-sm">
                          {product.stockWarning}
                        </TableCell>
                        <TableCell className="text-slate-600 text-xs">
                          {product.expiryDate ? new Date(product.expiryDate).toLocaleDateString('vi-VN') : "-"}
                        </TableCell>
                        <TableCell className="text-slate-600 text-sm">
                          {product.expiryWarning ? `${product.expiryWarning} ngày` : "-"}
                        </TableCell>
                        <TableCell className="text-slate-600 text-xs max-w-[150px] truncate" title={product.supplier || ""}>
                          {product.supplier || "-"}
                        </TableCell>
                        <TableCell className="text-slate-600 text-xs font-mono">
                          {product.lotNumber || "-"}
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          <button
                            onClick={() => handleOpenModal(product)}
                            className="inline-flex items-center gap-1 text-teal-600 hover:text-teal-800 font-medium transition-colors"
                            data-testid={`button-edit-${product.id}`}
                          >
                            <Edit2 className="w-4 h-4" />
                            Sửa
                          </button>
                          <button
                            onClick={() => {
                              setSelectedProductForLots(product);
                              setIsLotModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 text-purple-600 hover:text-purple-800 font-medium transition-colors"
                          >
                            <Package className="w-4 h-4" />
                            Lô
                          </button>
                          <button
                            onClick={() => handleDeleteProduct(product.id)}
                            className="inline-flex items-center gap-1 text-red-600 hover:text-red-800 font-medium transition-colors"
                            data-testid={`button-delete-${product.id}`}
                          >
                            <Trash2 className="w-4 h-4" />
                            Xóa
                          </button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={16} className="text-center py-6 text-slate-500">
                        Không tìm thấy sản phẩm phù hợp
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            
            {/* Pagination Controls */}
            <div className="flex items-center justify-between mt-4 px-2">
              <div className="text-sm text-slate-500">
                Hiển thị {Math.min((page - 1) * limit + 1, totalCount)} - {Math.min(page * limit, totalCount)} trong tổng số {totalCount} sản phẩm
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="flex items-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Trước
                </Button>
                
                {/* Page numbers */}
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum;
                    if (totalPages <= 5) {
                      pageNum = i + 1;
                    } else if (page <= 3) {
                      pageNum = i + 1;
                    } else if (page >= totalPages - 2) {
                      pageNum = totalPages - 4 + i;
                    } else {
                      pageNum = page - 2 + i;
                    }
                    return (
                      <Button
                        key={pageNum}
                        variant={page === pageNum ? "default" : "outline"}
                        size="sm"
                        onClick={() => setPage(pageNum)}
                        className="w-8 h-8 p-0"
                      >
                        {pageNum}
                      </Button>
                    );
                  })}
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="flex items-center gap-1"
                >
                  Sau
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Product Form Modal */}
        <ProductFormModal
          isOpen={isModalOpen}
          onOpenChange={setIsModalOpen}
          product={editingProduct || undefined}
          onSave={handleSaveProduct}
          onValidationError={handleValidationError}
        />

        {/* Lot Management Modal */}
        <LotManagementModal
          isOpen={isLotModalOpen}
          onClose={() => {
            setIsLotModalOpen(false);
            setSelectedProductForLots(null);
          }}
          product={selectedProductForLots}
        />
      </div>
    </MainLayout>
  );
}
