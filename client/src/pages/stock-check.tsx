import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useLocation } from "wouter";
import MainLayout from "@/components/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Search,
  Plus,
  Eye,
  Trash2,
  FileSpreadsheet,
  ChevronLeft,
  ClipboardCheck,
  Minus,
  CheckCircle,
  ScanLine,
} from "lucide-react";

interface StockCheckItem {
  id: string;
  stockCheckId: string;
  productId: string;
  sku: string;
  productName: string;
  expectedQuantity: number;
  actualQuantity: number;
}

interface StockCheck {
  id: string;
  name: string;
  status: "draft" | "completed";
  notes: string | null;
  createdById: string | null;
  createdByName: string | null;
  createdAt: string;
  completedAt: string | null;
  itemCount?: number;
  totalExpected?: number;
  totalActual?: number;
  items?: StockCheckItem[];
}

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  costPrice: number;
  sellPrice: number;
  currentStock: number;
  status: string;
}

export default function StockCheck() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  
  // State
  const [stockChecks, setStockChecks] = useState<StockCheck[]>([]);
  const [loading, setLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(true);
  const [selectedStockCheck, setSelectedStockCheck] = useState<StockCheck | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  
  // Create form
  const [newName, setNewName] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  
  // Search and scan
  const [searchTerm, setSearchTerm] = useState("");
  const [scanInput, setScanInput] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const scanInputRef = useRef<HTMLInputElement>(null);
  // Barcode scan buffer cho global scan
  const [scanBuffer, setScanBuffer] = useState("");
  const scanTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Local state for quantities being edited (optimistic updates)
  const [localQuantities, setLocalQuantities] = useState<Record<string, number>>({});
  // Track items currently being saved to server
  const [savingItems, setSavingItems] = useState<Set<string>>(new Set());
  // Ref to track pending debounced saves
  const debounceRefs = useRef<Record<string, NodeJS.Timeout>>({});

  // Fetch stock checks
  const fetchStockChecks = async () => {
    try {
      const response = await fetch("/api/stock-checks", { credentials: "include" });
      if (response.ok) {
        const data = await response.json();
        setStockChecks(data.stockChecks || []);
      }
    } catch (error) {
      console.error("Failed to fetch stock checks:", error);
    } finally {
      setLoading(false);
    }
  };

  // Fetch products - load all products with pagination to support SKU scanning
  const fetchProducts = async () => {
    setProductsLoading(true);
    try {
      let allProducts: Product[] = [];
      let page = 1;
      const limit = 100;
      let hasMore = true;

      while (hasMore) {
        const response = await fetch(`/api/products?page=${page}&limit=${limit}`, {
          credentials: "include"
        });
        if (response.ok) {
          const data = await response.json();
          allProducts = [...allProducts, ...(data.products || [])];
          hasMore = page < data.totalPages;
          page++;
        } else {
          hasMore = false;
        }
      }
      setProducts(allProducts);
    } catch (error) {
      console.error("Failed to fetch products:", error);
    } finally {
      setProductsLoading(false);
    }
  };

  // Fetch single stock check with items
  const fetchStockCheckDetails = async (id: string) => {
    try {
      const response = await fetch(`/api/stock-checks/${id}`, { credentials: "include" });
      if (response.ok) {
        const data = await response.json();
        setSelectedStockCheck(data.stockCheck);
      }
    } catch (error) {
      console.error("Failed to fetch stock check details:", error);
    }
  };

  useEffect(() => {
    fetchStockChecks();
    fetchProducts();
  }, []);

  // Search products
  useEffect(() => {
    if (searchTerm.trim().length > 0) {
      const filtered = products.filter(
        (p) =>
          p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.sku.toLowerCase().includes(searchTerm.toLowerCase())
      );
      setFilteredProducts(filtered.slice(0, 10));
      setShowProductDropdown(true);
    } else {
      setFilteredProducts([]);
      setShowProductDropdown(false);
    }
  }, [searchTerm, products]);

  // Auto-focus scan input when opening detail view (after products are loaded)
  useEffect(() => {
    if (selectedStockCheck && selectedStockCheck.status === "draft" && !productsLoading) {
      // Small delay to ensure DOM is rendered
      const timeoutId = setTimeout(() => {
        scanInputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timeoutId);
    }
  }, [selectedStockCheck, productsLoading]);

  // Global barcode scan listener - quét ở đâu cũng được
  useEffect(() => {
    // Chỉ kích hoạt khi đang ở trang detail, status = draft, và products đã load xong
    if (!selectedStockCheck || selectedStockCheck.status !== "draft" || productsLoading) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;

      // Bỏ qua nếu đang ở các ô input quan trọng (ngoại trừ ô scan)
      const isImportantInput =
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA") &&
        target.id !== "stock-check-scan-input";

      if (isImportantInput) return;

      // Xử lý Enter hoàn thành scan
      if (e.key === "Enter") {
        // Ngăn mặc định - không submit form
        e.preventDefault();
        if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);
        const sku = scanBuffer.trim();
        if (sku) {
          const product = products.find(
            (p) => p.sku.toLowerCase() === sku.toLowerCase()
          );
          if (product) {
            handleAddProduct(product, true); // true = increment actual quantity
          } else {
            toast({ title: "Không tìm thấy mã sku tương ứng", description: `Mã SKU: "${sku}"`, variant: "destructive" });
          }
          setScanBuffer("");
        }
      }
      // Nhập ký tự barcode từ máy quét
      else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        setScanBuffer((prev) => {
          const newBuffer = prev + e.key;
          if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);
          // Tăng timeout lên 300ms để đảm bảo máy quét chậm vẫn hoạt động
          scanTimeoutRef.current = setTimeout(() => setScanBuffer(""), 300);
          return newBuffer.length > 50 ? "" : newBuffer;
        });
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStockCheck, productsLoading, products, scanBuffer]);

  // Handle create stock check
  const handleCreateStockCheck = async () => {
    if (!newName.trim()) {
      toast({ title: "Lỗi", description: "Vui lòng nhập tên phiếu kiểm hàng", variant: "destructive" });
      return;
    }

    setIsCreating(true);
    try {
      const response = await fetch("/api/stock-checks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name: newName, notes: newNotes }),
      });

      if (response.ok) {
        const data = await response.json();
        toast({ title: "Thành công", description: "Tạo phiếu kiểm hàng thành công" });
        setCreateDialogOpen(false);
        setNewName("");
        setNewNotes("");
        fetchStockChecks();
        // Open the newly created stock check
        fetchStockCheckDetails(data.stockCheck.id);
      } else {
        const error = await response.json();
        toast({ title: "Lỗi", description: error.message, variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Lỗi", description: "Không thể tạo phiếu kiểm hàng", variant: "destructive" });
    } finally {
      setIsCreating(false);
    }
  };

  // Handle delete stock check
  const handleDeleteStockCheck = async (id: string) => {
    if (!confirm("Bạn có chắc muốn xóa phiếu kiểm hàng này?")) return;

    try {
      const response = await fetch(`/api/stock-checks/${id}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (response.ok) {
        toast({ title: "Thành công", description: "Đã xóa phiếu kiểm hàng" });
        fetchStockChecks();
        if (selectedStockCheck?.id === id) {
          setSelectedStockCheck(null);
        }
      }
    } catch (error) {
      toast({ title: "Lỗi", description: "Không thể xóa phiếu kiểm hàng", variant: "destructive" });
    }
  };

  // Handle add product to stock check
  const handleAddProduct = async (product: Product, incrementActual = false) => {
    if (!selectedStockCheck) return;

    try {
      const response = await fetch(`/api/stock-checks/${selectedStockCheck.id}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          productId: product.id,
          sku: product.sku,
          productName: product.name,
          expectedQuantity: product.currentStock,
          incrementActual,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.isNew) {
          toast({ title: "Thành công", description: `Đã thêm ${product.name}` });
        } else {
          toast({ title: "Cập nhật", description: `${product.name}: ${data.item.actualQuantity}` });
        }
        fetchStockCheckDetails(selectedStockCheck.id);
      }
    } catch (error) {
      toast({ title: "Lỗi", description: "Không thể thêm sản phẩm", variant: "destructive" });
    }

    setSearchTerm("");
    setShowProductDropdown(false);
  };

  // Handle scan input (barcode/SKU)
  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanInput.trim() || !selectedStockCheck) return;

    const product = products.find(
      (p) => p.sku.toLowerCase() === scanInput.toLowerCase()
    );

    if (product) {
      handleAddProduct(product, true);
      setScanInput("");
      scanInputRef.current?.focus();
    } else {
      toast({ title: "Không tìm thấy mã sku tương ứng", description: `Mã SKU: "${scanInput}"`, variant: "destructive" });
      setScanInput("");
    }
  };

  // Save quantity to server (called after debounce or on blur/enter)
  const saveToServer = useCallback(async (item: StockCheckItem, newQuantity: number) => {
    if (!selectedStockCheck || newQuantity < 0) return;

    // Mark item as saving
    setSavingItems(prev => new Set(prev).add(item.id));

    try {
      const response = await fetch(`/api/stock-checks/${selectedStockCheck.id}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          productId: item.productId,
          sku: item.sku,
          productName: item.productName,
          expectedQuantity: item.expectedQuantity,
          actualQuantity: newQuantity,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        // Update the item in the stock check locally without full reload
        setSelectedStockCheck(prev => {
          if (!prev || !prev.items) return prev;
          return {
            ...prev,
            items: prev.items.map(i =>
              i.id === item.id ? { ...i, actualQuantity: newQuantity } : i
            ),
          };
        });
        // Clear local quantity since it's now in sync with server
        setLocalQuantities(prev => {
          const updated = { ...prev };
          delete updated[item.id];
          return updated;
        });
      } else {
        toast({ title: "Lỗi", description: "Không thể cập nhật số lượng", variant: "destructive" });
        // Revert local change on error
        setLocalQuantities(prev => {
          const updated = { ...prev };
          delete updated[item.id];
          return updated;
        });
      }
    } catch (error) {
      toast({ title: "Lỗi", description: "Không thể cập nhật số lượng", variant: "destructive" });
      // Revert local change on error
      setLocalQuantities(prev => {
        const updated = { ...prev };
        delete updated[item.id];
        return updated;
      });
    } finally {
      // Remove from saving set
      setSavingItems(prev => {
        const updated = new Set(prev);
        updated.delete(item.id);
        return updated;
      });
    }
  }, [selectedStockCheck, toast]);

  // Debounced save function - queues a save after delay
  const debouncedSave = useCallback((item: StockCheckItem, newQuantity: number, delay = 800) => {
    // Clear any existing timeout for this item
    if (debounceRefs.current[item.id]) {
      clearTimeout(debounceRefs.current[item.id]);
    }
    // Set new timeout
    debounceRefs.current[item.id] = setTimeout(() => {
      saveToServer(item, newQuantity);
      delete debounceRefs.current[item.id];
    }, delay);
  }, [saveToServer]);

  // Immediate save (for Enter key or button clicks)
  const immediateSave = useCallback((item: StockCheckItem, newQuantity: number) => {
    // Clear any pending debounce
    if (debounceRefs.current[item.id]) {
      clearTimeout(debounceRefs.current[item.id]);
      delete debounceRefs.current[item.id];
    }
    saveToServer(item, newQuantity);
  }, [saveToServer]);

  // Handle increment/decrement with optimistic update
  const adjustQuantity = useCallback((item: StockCheckItem, delta: number) => {
    const currentQty = localQuantities[item.id] ?? item.actualQuantity;
    const newQty = currentQty + delta;
    if (newQty < 0) return;

    // Optimistic update - update local state immediately
    setLocalQuantities(prev => ({ ...prev, [item.id]: newQty }));
    // Debounced save to server
    debouncedSave(item, newQty);
  }, [localQuantities, debouncedSave]);

  // Handle input change - update local state only (no API call)
  const handleQuantityChange = useCallback((itemId: string, value: string) => {
    const numValue = parseInt(value) || 0;
    setLocalQuantities(prev => ({ ...prev, [itemId]: numValue }));
  }, []);

  // Handle input blur - save to server
  const handleQuantityBlur = useCallback((item: StockCheckItem) => {
    const newQty = localQuantities[item.id] ?? item.actualQuantity;
    immediateSave(item, newQty);
  }, [localQuantities, immediateSave]);

  // Handle Enter key - save immediately
  const handleQuantityKeyDown = useCallback((e: React.KeyboardEvent, item: StockCheckItem) => {
    if (e.key === 'Enter') {
      (e.currentTarget as HTMLElement).blur(); // Trigger blur which will save
    }
  }, []);

  // Get display quantity (local or server value)
  const getDisplayQuantity = useCallback((item: StockCheckItem) => {
    return localQuantities[item.id] ?? item.actualQuantity;
  }, [localQuantities]);

  // Clean up debounce timeouts on unmount
  useEffect(() => {
    return () => {
      Object.values(debounceRefs.current).forEach(timeout => clearTimeout(timeout));
    };
  }, []);

  // Handle remove item
  const handleRemoveItem = async (itemId: string) => {
    if (!selectedStockCheck) return;

    try {
      const response = await fetch(`/api/stock-checks/${selectedStockCheck.id}/items/${itemId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (response.ok) {
        toast({ title: "Thành công", description: "Đã xóa sản phẩm" });
        fetchStockCheckDetails(selectedStockCheck.id);
      }
    } catch (error) {
      toast({ title: "Lỗi", description: "Không thể xóa sản phẩm", variant: "destructive" });
    }
  };

  // Handle complete stock check
  const handleCompleteStockCheck = async () => {
    if (!selectedStockCheck) return;

    if (!confirm("Hoàn thành phiếu kiểm hàng sẽ cập nhật tồn kho theo số lượng thực tế. Bạn có chắc chắn?")) return;

    try {
      const response = await fetch(`/api/stock-checks/${selectedStockCheck.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: "completed" }),
      });

      if (response.ok) {
        const data = await response.json();
        toast({ title: "Thành công", description: data.message || "Phiếu kiểm hàng đã hoàn thành" });
        fetchStockCheckDetails(selectedStockCheck.id);
        fetchStockChecks();
        // Refresh products to show updated stock
        fetchProducts();
      }
    } catch (error) {
      toast({ title: "Lỗi", description: "Không thể hoàn thành phiếu", variant: "destructive" });
    }
  };

  // Handle export Excel
  const handleExportExcel = async (id: string) => {
    try {
      const response = await fetch(`/api/stock-checks/${id}/export`, {
        credentials: "include",
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `kiem-hang-${id}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        toast({ title: "Thành công", description: "Đã xuất file Excel" });
      }
    } catch (error) {
      toast({ title: "Lỗi", description: "Không thể xuất Excel", variant: "destructive" });
    }
  };

  // Detail View
  if (selectedStockCheck) {
    return (
      <MainLayout>
        <div className="space-y-6">
          {/* Header */}
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="icon"
              onClick={() => {
                setSelectedStockCheck(null);
                fetchStockChecks();
              }}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <div className="flex-1">
              <h1 className="text-3xl font-bold text-slate-900">{selectedStockCheck.name}</h1>
              <p className="text-slate-600 mt-1">Mã phiếu: {selectedStockCheck.id}</p>
            </div>
            <Badge className={selectedStockCheck.status === "completed" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}>
              {selectedStockCheck.status === "completed" ? "Hoàn thành" : "Đang kiểm"}
            </Badge>
          </div>

          {/* Scan and Search Section */}
          {selectedStockCheck.status === "draft" && (
            <Card className="border-slate-200">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <ScanLine className="w-5 h-5" />
                  Quét/Tìm sản phẩm
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {productsLoading && (
                  <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 px-3 py-2 rounded">
                    <div className="w-4 h-4 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
                    <span>Đang tải danh sách sản phẩm ({products.length})...</span>
                  </div>
                )}
                {!productsLoading && (
                  <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 px-3 py-2 rounded">
                    <ScanLine className="w-4 h-4" />
                    <span>Máy quét mã vạch đã sẵn sàng - chỉ cần quét, không cần focus vào ô nhập</span>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4">
                  {/* Scan Input */}
                  <div className="space-y-2">
                    <Label>Nhập mã SKU (máy quét tự động)</Label>
                    <form onSubmit={handleScanSubmit}>
                      <Input
                        id="stock-check-scan-input"
                        ref={scanInputRef}
                        placeholder="Nhập mã SKU hoặc dùng máy quét..."
                        value={scanInput}
                        onChange={(e) => setScanInput(e.target.value)}
                        disabled={productsLoading}
                        className="font-mono"
                        autoFocus
                      />
                    </form>
                    <p className="text-xs text-slate-500">Máy quét: tự động thêm • Nhập thủ công: nhấn Enter</p>
                  </div>

                  {/* Search Input */}
                  <div className="space-y-2 relative">
                    <Label>Tìm kiếm sản phẩm</Label>
                    <div className="relative">
                      <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                      <Input
                        placeholder="Tìm theo tên hoặc SKU..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        disabled={productsLoading}
                        className="pl-10"
                      />
                    </div>
                    {/* Product dropdown */}
                    {showProductDropdown && filteredProducts.length > 0 && (
                      <div className="absolute top-full left-0 right-0 z-50 bg-white border border-slate-200 rounded-md shadow-lg max-h-60 overflow-auto">
                        {filteredProducts.map((product) => (
                          <button
                            key={product.id}
                            className="w-full px-4 py-2 text-left hover:bg-slate-100 flex justify-between items-center"
                            onClick={() => handleAddProduct(product, true)}
                          >
                            <div>
                              <p className="font-medium text-slate-900">{product.name}</p>
                              <p className="text-sm text-slate-500">{product.sku}</p>
                            </div>
                            <span className="text-sm text-slate-600">Tồn: {product.currentStock}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Items Table */}
          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle className="text-lg">Danh sách sản phẩm kiểm</CardTitle>
            </CardHeader>
            <CardContent>
              {selectedStockCheck.items && selectedStockCheck.items.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>SKU</TableHead>
                      <TableHead>Tên sản phẩm</TableHead>
                      <TableHead className="text-center">Số lượng tồn</TableHead>
                      <TableHead className="text-center">Tồn thực tế</TableHead>
                      <TableHead className="text-center">Chênh lệch</TableHead>
                      {selectedStockCheck.status === "draft" && <TableHead className="text-right">Thao tác</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedStockCheck.items.map((item) => {
                      const displayQty = getDisplayQuantity(item);
                      const diff = displayQty - item.expectedQuantity;
                      const isSaving = savingItems.has(item.id);
                      return (
                        <TableRow key={item.id}>
                          <TableCell className="font-mono text-slate-600">{item.sku}</TableCell>
                          <TableCell className="font-medium">{item.productName}</TableCell>
                          <TableCell className="text-center">{item.expectedQuantity}</TableCell>
                          <TableCell className="text-center">
                            {selectedStockCheck.status === "draft" ? (
                              <div className="flex items-center justify-center gap-2">
                                <Button
                                  size="icon"
                                  variant="outline"
                                  className="h-8 w-8"
                                  onClick={() => adjustQuantity(item, -1)}
                                  disabled={displayQty <= 0 || isSaving}
                                >
                                  <Minus className="w-4 h-4" />
                                </Button>
                                <div className="relative">
                                  <Input
                                    type="number"
                                    value={displayQty}
                                    onChange={(e) => handleQuantityChange(item.id, e.target.value)}
                                    onBlur={() => handleQuantityBlur(item)}
                                    onKeyDown={(e) => handleQuantityKeyDown(e, item)}
                                    className="w-20 text-center"
                                    disabled={isSaving}
                                  />
                                  {isSaving && (
                                    <div className="absolute inset-0 flex items-center justify-center bg-white/50">
                                      <div className="w-4 h-4 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
                                    </div>
                                  )}
                                </div>
                                <Button
                                  size="icon"
                                  variant="outline"
                                  className="h-8 w-8"
                                  onClick={() => adjustQuantity(item, 1)}
                                  disabled={isSaving}
                                >
                                  <Plus className="w-4 h-4" />
                                </Button>
                              </div>
                            ) : (
                              item.actualQuantity
                            )}
                          </TableCell>
                          <TableCell className={`text-center font-bold ${diff > 0 ? "text-green-600" : diff < 0 ? "text-red-600" : "text-slate-600"}`}>
                            {diff > 0 ? `+${diff}` : diff}
                          </TableCell>
                          {selectedStockCheck.status === "draft" && (
                            <TableCell className="text-right">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="text-red-600 hover:text-red-800"
                                onClick={() => handleRemoveItem(item.id)}
                                disabled={isSaving}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              ) : (
                <div className="text-center py-12 text-slate-500">
                  <ClipboardCheck className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                  <p>Chưa có sản phẩm nào được kiểm</p>
                  <p className="text-sm mt-2">Quét mã SKU hoặc tìm kiếm sản phẩm để bắt đầu</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Action Buttons */}
          <div className="flex gap-3">
            <Button onClick={() => handleExportExcel(selectedStockCheck.id)} variant="outline">
              <FileSpreadsheet className="w-4 h-4 mr-2" />
              Xuất Excel
            </Button>
            {selectedStockCheck.status === "draft" && (
              <Button onClick={handleCompleteStockCheck} className="bg-green-600 hover:bg-green-700">
                <CheckCircle className="w-4 h-4 mr-2" />
                Hoàn thành kiểm hàng
              </Button>
            )}
            <Button
              variant="outline"
              className="text-red-600 border-red-200 hover:bg-red-50"
              onClick={() => handleDeleteStockCheck(selectedStockCheck.id)}
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Xóa phiếu
            </Button>
          </div>
        </div>
      </MainLayout>
    );
  }

  // List View
  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Kiểm hàng</h1>
            <p className="text-slate-600 mt-1">Quản lý phiếu kiểm kê hàng hóa</p>
          </div>
          <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-teal-500 hover:bg-teal-600">
                <Plus className="w-4 h-4 mr-2" />
                Tạo phiếu mới
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Tạo phiếu kiểm hàng mới</DialogTitle>
                <DialogDescription>
                  Nhập thông tin cho phiếu kiểm hàng mới
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Tên phiếu kiểm hàng *</Label>
                  <Input
                    id="name"
                    placeholder="VD: Kiểm hàng tháng 12/2025"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="notes">Ghi chú</Label>
                  <Textarea
                    id="notes"
                    placeholder="Ghi chú thêm..."
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>
                  Hủy
                </Button>
                <Button onClick={handleCreateStockCheck} disabled={isCreating}>
                  {isCreating ? "Đang tạo..." : "Tạo phiếu"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {/* Stock Checks Table */}
        <Card className="border-slate-200">
          <CardContent className="pt-6">
            {loading ? (
              <div className="text-center py-12 text-slate-500">Đang tải...</div>
            ) : stockChecks.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã phiếu</TableHead>
                    <TableHead>Tên phiếu</TableHead>
                    <TableHead>Ngày tạo</TableHead>
                    <TableHead className="text-center">Số SP</TableHead>
                    <TableHead className="text-center">Trạng thái</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stockChecks.map((sc) => (
                    <TableRow key={sc.id}>
                      <TableCell className="font-mono text-teal-600">{sc.id}</TableCell>
                      <TableCell className="font-medium">{sc.name}</TableCell>
                      <TableCell className="text-slate-600">
                        {new Date(sc.createdAt).toLocaleString("vi-VN")}
                      </TableCell>
                      <TableCell className="text-center">{sc.itemCount || 0}</TableCell>
                      <TableCell className="text-center">
                        <Badge className={sc.status === "completed" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}>
                          {sc.status === "completed" ? "Hoàn thành" : "Đang kiểm"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right space-x-2">
                        <button
                          onClick={() => fetchStockCheckDetails(sc.id)}
                          className="inline-flex items-center gap-1 text-teal-600 hover:text-teal-800"
                        >
                          <Eye className="w-4 h-4" />
                          Xem
                        </button>
                        <button
                          onClick={() => handleExportExcel(sc.id)}
                          className="inline-flex items-center gap-1 text-green-600 hover:text-green-800"
                        >
                          <FileSpreadsheet className="w-4 h-4" />
                          Excel
                        </button>
                        <button
                          onClick={() => handleDeleteStockCheck(sc.id)}
                          className="inline-flex items-center gap-1 text-red-600 hover:text-red-800"
                        >
                          <Trash2 className="w-4 h-4" />
                          Xóa
                        </button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-12 text-slate-500">
                <ClipboardCheck className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                <p>Chưa có phiếu kiểm hàng nào</p>
                <p className="text-sm mt-2">Nhấn "Tạo phiếu mới" để bắt đầu kiểm kê</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
