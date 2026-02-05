import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import Papa from "papaparse";
import * as XLSX from "xlsx";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  Plus,
  Eye,
  Trash2,
  FileSpreadsheet,
  ChevronLeft,
  Package,
  Download,
  CheckCircle,
  XCircle,
  Ban,
  Upload,
  Check,
  AlertCircle,
} from "lucide-react";
import { queryClient } from "@/lib/queryClient";

interface ImportReceiptItem {
  id: string;
  receiptId: string;
  productId: string | null;
  productData: any;
  quantity: number;
  costPrice: number;
  lotNumber: string | null;
  expiryDate: string | null;
  subtotal: number;
  isNewProduct: boolean;
  productName?: string;
}

interface ImportReceipt {
  id: string;
  supplier: string | null;
  status: "draft" | "confirmed" | "cancelled";
  receiptDate: string;
  notes: string | null;
  createdById: string | null;
  createdByName: string | null;
  createdAt: string;
  confirmedAt: string | null;
  totalCost: number;
  itemCount?: number;
  totalItems?: number;
  items?: ImportReceiptItem[];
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

export default function ImportReceipt() {
  const [, navigate] = useLocation();
  const { toast } = useToast();

  // State
  const [receipts, setReceipts] = useState<ImportReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(true);
  const [selectedReceipt, setSelectedReceipt] = useState<ImportReceipt | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [mode, setMode] = useState<"existing" | "new">("existing");

  // Main tab state
  const [mainTab, setMainTab] = useState<"receipts" | "bulk-import">("receipts");

  // Bulk import state
  const [csvData, setCsvData] = useState<any[]>([]);
  const [fileName, setFileName] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const [inputMode, setInputMode] = useState<"file" | "text">("text");
  const [csvText, setCsvText] = useState("");

  // Create form
  const [newSupplier, setNewSupplier] = useState("");
  const [newReceiptDate, setNewReceiptDate] = useState(new Date().toISOString().split('T')[0]);
  const [newNotes, setNewNotes] = useState("");
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  // Search and scan - existing products
  const [searchTerm, setSearchTerm] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [showProductDropdown, setShowProductDropdown] = useState(false);

  // Existing product item form
  const [existingSku, setExistingSku] = useState("");
  const [existingQuantity, setExistingQuantity] = useState(1);
  const [existingCostPrice, setExistingCostPrice] = useState(0);
  const [existingLotNumber, setExistingLotNumber] = useState("");
  const [existingExpiryDate, setExistingExpiryDate] = useState("");

  // New product form
  const [newProductSku, setNewProductSku] = useState("");
  const [newProductName, setNewProductName] = useState("");
  const [newProductCategory, setNewProductCategory] = useState("");
  const [newProductUnit, setNewProductUnit] = useState("");
  const [newProductCostPrice, setNewProductCostPrice] = useState(0);
  const [newProductSellPrice, setNewProductSellPrice] = useState(0);
  const [newProductQuantity, setNewProductQuantity] = useState(1);
  const [newProductLotNumber, setNewProductLotNumber] = useState("");
  const [newProductExpiryDate, setNewProductExpiryDate] = useState("");
  const [newProductBarcode, setNewProductBarcode] = useState("");
  const [newProductStockWarning, setNewProductStockWarning] = useState(10);
  const [newProductSupplier, setNewProductSupplier] = useState("");

  // Bulk import handlers
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setImportResult(null);

    // Check if it's an Excel file
    const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');

    if (isExcel) {
      // Handle Excel file
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const data = event.target?.result;
          const workbook = XLSX.read(data, { type: 'binary' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet) as any[];

          setCsvData(jsonData);
          toast({
            title: "Thành công",
            description: `Đã đọc ${jsonData.length} sản phẩm từ file Excel`,
          });
        } catch (error: any) {
          toast({
            title: "Lỗi",
            description: `Không thể đọc file Excel: ${error.message}`,
            variant: "destructive",
          });
        }
      };
      reader.readAsBinaryString(file);
    } else {
      // Handle CSV file
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          setCsvData(results.data as any[]);
          toast({
            title: "Thành công",
            description: `Đã đọc ${results.data.length} sản phẩm từ file CSV`,
          });
        },
        error: (error: any) => {
          toast({
            title: "Lỗi",
            description: `Không thể đọc file: ${error.message}`,
            variant: "destructive",
          });
        },
      });
    }
  };

  const handlePasteCSV = () => {
    if (!csvText.trim()) {
      toast({
        title: "Lỗi",
        description: "Vui lòng dán nội dung CSV",
        variant: "destructive",
      });
      return;
    }

    setImportResult(null);

    // Check if header row is missing - if first data row has numeric prices, user forgot header
    let dataToProcess = csvText.trim();
    const lines = dataToProcess.split('\n');

    if (lines.length > 0) {
      const firstLine = lines[0].split(',');
      // Check if first row looks like data (has numeric cost/sell prices) not header
      // New template has 12 columns, old has 9
      if (firstLine.length >= 5) {
        try {
          // If columns 5-6 (0-indexed 4-5) are numbers, it's data not header
          const col5 = parseFloat(firstLine[4]?.trim() || '');
          const col6 = parseFloat(firstLine[5]?.trim() || '');

          if (!isNaN(col5) && col5 > 0 && !isNaN(col6) && col6 > 0) {
            // Looks like data! Add header with new columns
            const header = "sku,name,category,unit,costPrice,sellPrice,currentStock,stockWarning,status,expiryDate,expiryWarning,supplier,lotNumber,imageUrl";
            dataToProcess = header + '\n' + dataToProcess;
            toast({
              title: "ℹ️ Thông báo",
              description: "Phát hiện thiếu header row - đã tự động thêm header (template mới)",
            });
          }
        } catch (e) {
          // Keep original data
        }
      }
    }

    Papa.parse(dataToProcess, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        setCsvData(results.data as any[]);
        setFileName("(Dữ liệu dán trực tiếp)");
        toast({
          title: "Thành công",
          description: `Đã đọc ${results.data.length} sản phẩm từ nội dung CSV`,
        });
      },
      error: (error: any) => {
        toast({
          title: "Lỗi",
          description: `Không thể đọc CSV: ${error.message}`,
          variant: "destructive",
        });
      },
    });
  };

  const handleImport = async () => {
    if (csvData.length === 0) {
      toast({
        title: "Lỗi",
        description: "Vui lòng nhập dữ liệu CSV",
        variant: "destructive",
      });
      return;
    }

    setIsImporting(true);

    try {
      console.log("[IMPORT] Starting import of", csvData.length, "products");

      // Batch import: split into chunks of 500 products
      const BATCH_SIZE = 500;
      const totalBatches = Math.ceil(csvData.length / BATCH_SIZE);

      let totalSuccessful = 0;
      let totalFailed = 0;
      let totalSkipped = 0;
      const allErrors: Array<{ row: number; message: string }> = [];

      for (let i = 0; i < totalBatches; i++) {
        const start = i * BATCH_SIZE;
        const end = Math.min(start + BATCH_SIZE, csvData.length);
        const batchData = csvData.slice(start, end);

        console.log(`[IMPORT] Processing batch ${i + 1}/${totalBatches} (${batchData.length} products)`);

        toast({
          title: "⏳ Đang import...",
          description: `Đang xử lý lô ${i + 1}/${totalBatches} (${start + 1}-${end}/${csvData.length})`,
        });

        const response = await fetch("/api/products/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ csvData: batchData }),
        });

        if (!response.ok) {
          const errData = await response.json();
          console.error(`[IMPORT] Batch ${i + 1} error:`, errData);
          throw new Error(errData.message || `Import lô ${i + 1} thất bại`);
        }

        const data = await response.json();
        console.log(`[IMPORT] Batch ${i + 1} result:`, data.result);

        totalSuccessful += data.result.successful;
        totalFailed += data.result.failed;
        totalSkipped += data.result.skippedDuplicates;

        // Adjust row numbers for errors
        data.result.errors.forEach((err: any) => {
          allErrors.push({
            row: err.row + start,
            message: err.message
          });
        });
      }

      const finalResult = {
        total: csvData.length,
        successful: totalSuccessful,
        failed: totalFailed,
        skippedDuplicates: totalSkipped,
        errors: allErrors
      };

      setImportResult(finalResult);

      // Force a full refetch
      await queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      await new Promise(resolve => setTimeout(resolve, 300));
      await queryClient.refetchQueries({ queryKey: ["/api/products"] });

      toast({
        title: "✓ Hoàn thành",
        description: `Import ${csvData.length} sản phẩm: ${totalSuccessful} thành công, ${totalFailed} lỗi, ${totalSkipped} trùng`,
      });
    } catch (error: any) {
      console.error("[IMPORT] Error:", error);
      toast({
        title: "✗ Lỗi",
        description: error.message || "Import thất bại",
        variant: "destructive",
      });
    } finally {
      setIsImporting(false);
    }
  };

  const csvTemplate = `sku,name,category,unit,costPrice,sellPrice,currentStock,stockWarning,status,expiryDate,expiryWarning,supplier,lotNumber,imageUrl
SKU001,Nước Cola 350ml,Nước uống,chai,5000,10000,100,50,active,2025-12-31,30,Coca Cola Vietnam,LOT2025A,https://example.com/cola.jpg
SKU002,Bia Saigon 330ml,Bia,lon,6000,12000,80,30,active,2025-06-15,7,Sabeco,LOT2025B,https://example.com/bia.jpg
SKU003,Bánh mì Việt,Bánh,chiếc,2000,5000,50,100,active,2025-01-20,3,ABC Bakery,LOT2025C,
SKU004,Mì tôm Omachi,Mì ăn liền,gói,1500,3500,200,200,active,2026-03-10,30,Acecook,LOT2025D,
SKU005,Trứng gà,Thực phẩm,quả,3000,6000,150,150,active,2025-01-15,3,Ba Huân,LOT2025E,
SKU006,Dâu tây Đà Lạt,Trái cây,kg,40000,80000,30,20,active,2025-02-01,2,Daluat Farm,LOT2025F,
SKU007,Sữa TH True Milk,Sữa,hộp,15000,28000,100,60,active,2025-05-20,7,TH Group,LOT2025G,
SKU008,Phô mai mozzarella,Phô mai,gói,25000,45000,40,25,active,2025-08-01,15,Cheese World,LOT2025H,`;

  const loadTemplate = () => {
    setCsvText(csvTemplate);
    toast({
      title: "Đã tải mẫu",
      description: "Mẫu CSV đã được tải vào, bạn có thể sửa hoặc đọc ngay",
    });
  };

  const downloadTemplate = () => {
    const blob = new Blob([csvTemplate], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "product-template.csv";
    a.click();
  };

  const downloadExcelTemplate = () => {
    // Create sample data with new columns
    const sampleData = [
      { sku: "SKU001", name: "Nước Cola 350ml", category: "Nước uống", unit: "chai", costPrice: 5000, sellPrice: 10000, currentStock: 100, stockWarning: 50, status: "active", expiryDate: "2025-12-31", expiryWarning: 30, supplier: "Coca Cola Vietnam", lotNumber: "LOT2025A", imageUrl: "https://example.com/cola.jpg" },
      { sku: "SKU002", name: "Bia Saigon 330ml", category: "Bia", unit: "lon", costPrice: 6000, sellPrice: 12000, currentStock: 80, stockWarning: 30, status: "active", expiryDate: "2025-06-15", expiryWarning: 7, supplier: "Sabeco", lotNumber: "LOT2025B", imageUrl: "https://example.com/bia.jpg" },
      { sku: "SKU003", name: "Bánh mì Việt", category: "Bánh", unit: "chiếc", costPrice: 2000, sellPrice: 5000, currentStock: 50, stockWarning: 100, status: "active", expiryDate: "2025-01-20", expiryWarning: 3, supplier: "ABC Bakery", lotNumber: "LOT2025C", imageUrl: "" },
      { sku: "SKU004", name: "Mì tôm Omachi", category: "Mì ăn liền", unit: "gói", costPrice: 1500, sellPrice: 3500, currentStock: 200, stockWarning: 200, status: "active", expiryDate: "2026-03-10", expiryWarning: 30, supplier: "Acecook", lotNumber: "LOT2025D", imageUrl: "" },
      { sku: "SKU005", name: "Trứng gà", category: "Thực phẩm", unit: "quả", costPrice: 3000, sellPrice: 6000, currentStock: 150, stockWarning: 150, status: "active", expiryDate: "2025-01-15", expiryWarning: 3, supplier: "Ba Huân", lotNumber: "LOT2025E", imageUrl: "" },
      { sku: "SKU006", name: "Dâu tây Đà Lạt", category: "Trái cây", unit: "kg", costPrice: 40000, sellPrice: 80000, currentStock: 30, stockWarning: 20, status: "active", expiryDate: "2025-02-01", expiryWarning: 2, supplier: "Dalat Farm", lotNumber: "LOT2025F", imageUrl: "" },
      { sku: "SKU007", name: "Sữa TH True Milk", category: "Sữa", unit: "hộp", costPrice: 15000, sellPrice: 28000, currentStock: 100, stockWarning: 60, status: "active", expiryDate: "2025-05-20", expiryWarning: 7, supplier: "TH Group", lotNumber: "LOT2025G", imageUrl: "" },
      { sku: "SKU008", name: "Phô mai mozzarella", category: "Phô mai", unit: "gói", costPrice: 25000, sellPrice: 45000, currentStock: 40, stockWarning: 25, status: "active", expiryDate: "2025-08-01", expiryWarning: 15, supplier: "Cheese World", lotNumber: "LOT2025H", imageUrl: "" },
    ];

    // Create workbook and worksheet
    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Products");

    // Download
    XLSX.writeFile(wb, "product-template.xlsx");
  };

  // Fetch receipts
  const fetchReceipts = async () => {
    try {
      console.log("[fetchReceipts] Fetching receipts...");
      const response = await fetch("/api/import-receipts", { credentials: "include" });
      console.log("[fetchReceipts] Response status:", response.status);
      if (response.ok) {
        const data = await response.json();
        console.log("[fetchReceipts] Receipts data:", data);
        setReceipts(data.importReceipts || []);
        console.log("[fetchReceipts] Set receipts count:", (data.importReceipts || []).length);
      } else {
        console.error("[fetchReceipts] Error response:", response.status);
      }
    } catch (error) {
      console.error("[fetchReceipts] Exception:", error);
    } finally {
      setLoading(false);
    }
  };

  // Fetch products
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

  // Fetch single receipt with items - returns true if successful
  const fetchReceiptDetails = async (id: string): Promise<boolean> => {
    try {
      console.log("[fetchReceiptDetails] Fetching receipt:", id);
      const response = await fetch(`/api/import-receipts/${id}`, { credentials: "include" });
      console.log("[fetchReceiptDetails] Response status:", response.status);
      if (response.ok) {
        const data = await response.json();
        console.log("[fetchReceiptDetails] Receipt data:", data);
        setSelectedReceipt(data.importReceipt);
        console.log("[fetchReceiptDetails] setSelectedReceipt called with:", data.importReceipt?.id);
        return true;
      } else {
        const error = await response.json().catch(() => ({ message: "Không thể tải chi tiết phiếu" }));
        console.error("[fetchReceiptDetails] Error response:", error);
        toast({ title: "Lỗi", description: error.message || "Không thể tải chi tiết phiếu", variant: "destructive" });
        return false;
      }
    } catch (error) {
      console.error("[fetchReceiptDetails] Exception:", error);
      toast({ title: "Lỗi", description: "Không thể tải chi tiết phiếu", variant: "destructive" });
      return false;
    }
  };

  useEffect(() => {
    fetchReceipts();
    fetchProducts();
  }, []);

  // Log selectedReceipt changes for debugging
  useEffect(() => {
    console.log("[selectedReceipt changed]", selectedReceipt?.id || "null");
  }, [selectedReceipt]);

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

  // Handle create receipt
  const handleCreateReceipt = async () => {
    setIsCreating(true);
    try {
      console.log("[handleCreateReceipt] Creating receipt...");
      const response = await fetch("/api/import-receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          supplier: newSupplier || null,
          receiptDate: newReceiptDate,
          notes: newNotes || null,
        }),
      });

      console.log("[handleCreateReceipt] Response status:", response.status);
      if (response.ok) {
        const data = await response.json();
        console.log("[handleCreateReceipt] Created receipt:", data.importReceipt?.id);
        setCreateDialogOpen(false);
        setNewSupplier("");
        setNewReceiptDate(new Date().toISOString().split('T')[0]);
        setNewNotes("");
        // Refresh list và fetch chi tiết phiếu mới tạo
        await fetchReceipts();
        const fetchSuccess = await fetchReceiptDetails(data.importReceipt.id);
        console.log("[handleCreateReceipt] Fetch success:", fetchSuccess);
        if (fetchSuccess) {
          toast({ title: "Thành công", description: "Đã tạo phiếu nhập hàng. Vui lòng thêm sản phẩm." });
        }
      } else {
        const error = await response.json();
        console.error("[handleCreateReceipt] Error:", error);
        toast({ title: "Lỗi", description: error.message, variant: "destructive" });
      }
    } catch (error) {
      console.error("[handleCreateReceipt] Exception:", error);
      toast({ title: "Lỗi", description: "Không thể tạo phiếu nhập hàng", variant: "destructive" });
    } finally {
      setIsCreating(false);
    }
  };

  // Handle add existing product item
  const handleAddExistingProduct = async () => {
    if (!selectedReceipt || !existingSku) {
      toast({ title: "Lỗi", description: "Vui lòng nhập SKU", variant: "destructive" });
      return;
    }

    try {
      const response = await fetch(`/api/import-receipts/${selectedReceipt.id}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          sku: existingSku,
          quantity: existingQuantity,
          costPrice: existingCostPrice,
          lotNumber: existingLotNumber || null,
          expiryDate: existingExpiryDate || null,
        }),
      });

      if (response.ok) {
        toast({ title: "Thành công", description: "Đã thêm sản phẩm" });
        await fetchReceiptDetails(selectedReceipt.id);
        // Reset form
        setExistingSku("");
        setExistingQuantity(1);
        setExistingCostPrice(0);
        setExistingLotNumber("");
        setExistingExpiryDate("");
      } else {
        const error = await response.json();
        toast({ title: "Lỗi", description: error.message, variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Lỗi", description: "Không thể thêm sản phẩm", variant: "destructive" });
    }
  };

  // Handle add new product item
  const handleAddNewProduct = async () => {
    if (!selectedReceipt || !newProductSku || !newProductName || !newProductCategory || !newProductUnit) {
      toast({ title: "Lỗi", description: "Vui lòng điền đầy đủ thông tin bắt buộc", variant: "destructive" });
      return;
    }

    if (newProductCostPrice <= 0 || newProductSellPrice <= 0) {
      toast({ title: "Lỗi", description: "Giá phải lớn hơn 0", variant: "destructive" });
      return;
    }

    try {
      const response = await fetch(`/api/import-receipts/${selectedReceipt.id}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          productData: {
            sku: newProductSku,
            name: newProductName,
            category: newProductCategory,
            unit: newProductUnit,
            costPrice: newProductCostPrice,
            sellPrice: newProductSellPrice,
            barcode: newProductBarcode || null,
            stockWarning: newProductStockWarning,
            status: "active",
            supplier: newProductSupplier || null,
          },
          quantity: newProductQuantity,
          costPrice: newProductCostPrice,
          lotNumber: newProductLotNumber || null,
          expiryDate: newProductExpiryDate || null,
        }),
      });

      if (response.ok) {
        toast({ title: "Thành công", description: "Đã thêm sản phẩm mới" });
        await fetchReceiptDetails(selectedReceipt.id);
        // Reset form
        setNewProductSku("");
        setNewProductName("");
        setNewProductCategory("");
        setNewProductUnit("");
        setNewProductCostPrice(0);
        setNewProductSellPrice(0);
        setNewProductQuantity(1);
        setNewProductLotNumber("");
        setNewProductExpiryDate("");
        setNewProductBarcode("");
        setNewProductStockWarning(10);
        setNewProductSupplier("");
      } else {
        const error = await response.json();
        toast({ title: "Lỗi", description: error.message, variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Lỗi", description: "Không thể thêm sản phẩm", variant: "destructive" });
    }
  };

  // Handle remove item
  const handleRemoveItem = async (itemId: string) => {
    if (!selectedReceipt) return;

    try {
      const response = await fetch(`/api/import-receipts/${selectedReceipt.id}/items/${itemId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (response.ok) {
        toast({ title: "Thành công", description: "Đã xóa sản phẩm" });
        await fetchReceiptDetails(selectedReceipt.id);
      } else {
        const error = await response.json();
        toast({ title: "Lỗi", description: error.message, variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Lỗi", description: "Không thể xóa sản phẩm", variant: "destructive" });
    }
  };

  // Handle confirm receipt
  const handleConfirmReceipt = async () => {
    if (!selectedReceipt) return;

    if (!confirm("Xác nhận phiếu nhập hàng sẽ tạo sản phẩm mới và cập nhật tồn kho. Bạn có chắc chắn?")) return;

    try {
      const response = await fetch(`/api/import-receipts/${selectedReceipt.id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json();
        const newCount = data.newProductsCount || 0;
        const existingCount = (data.itemCount || 0) - newCount;
        const message = newCount > 0
          ? `Đã xác nhận phiếu ${selectedReceipt.id}. ${newCount} SP mới, ${existingCount} SP đã có được cập nhật tồn kho.`
          : `Đã xác nhận phiếu ${selectedReceipt.id}. ${data.itemCount || 0} sản phẩm được cập nhật tồn kho.`;

        toast({ title: "Thành công", description: message });
        await fetchReceiptDetails(selectedReceipt.id);
        await fetchReceipts();
        await fetchProducts(); // Refresh products để cập nhật stock
      } else {
        const error = await response.json();
        toast({ title: "Lỗi", description: error.message, variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Lỗi", description: "Không thể xác nhận phiếu", variant: "destructive" });
    }
  };

  // Handle cancel receipt
  const handleCancelReceipt = async () => {
    if (!selectedReceipt) return;

    if (!confirm("Bạn có chắc muốn hủy phiếu nhập hàng này?")) return;

    try {
      const response = await fetch(`/api/import-receipts/${selectedReceipt.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: "cancelled" }),
      });

      if (response.ok) {
        toast({ title: "Thành công", description: "Đã hủy phiếu nhập hàng" });
        await fetchReceiptDetails(selectedReceipt.id);
        await fetchReceipts();
      } else {
        const error = await response.json();
        toast({ title: "Lỗi", description: error.message, variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Lỗi", description: "Không thể hủy phiếu", variant: "destructive" });
    }
  };

  // Handle delete receipt
  const handleDeleteReceipt = async (id: string) => {
    if (!confirm("Bạn có chắc muốn xóa phiếu nhập hàng này?")) return;

    try {
      const response = await fetch(`/api/import-receipts/${id}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (response.ok) {
        toast({ title: "Thành công", description: "Đã xóa phiếu nhập hàng" });
        await fetchReceipts();
        if (selectedReceipt?.id === id) {
          setSelectedReceipt(null);
        }
      } else {
        const error = await response.json();
        toast({ title: "Lỗi", description: error.message, variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Lỗi", description: "Không thể xóa phiếu", variant: "destructive" });
    }
  };

  // Handle export Excel
  const handleExportExcel = async (id: string) => {
    try {
      const response = await fetch(`/api/import-receipts/${id}/export`, {
        credentials: "include",
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `phieu-nhap-hang-${id}.xlsx`;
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

  // Handle select product from dropdown
  const handleSelectProduct = (product: Product) => {
    setExistingSku(product.sku);
    setExistingCostPrice(product.costPrice);
    setShowProductDropdown(false);
  };

  // Detail View
  if (selectedReceipt) {
    const isDraft = selectedReceipt.status === "draft";

    return (
      <MainLayout>
        <div className="space-y-6">
          {/* Header */}
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="icon"
              onClick={() => {
                setSelectedReceipt(null);
                fetchReceipts();
              }}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <div className="flex-1">
              <h1 className="text-3xl font-bold text-slate-900">Phiếu nhập hàng</h1>
              <p className="text-slate-600 mt-1">Mã phiếu: {selectedReceipt.id}</p>
            </div>
            <Badge
              className={
                selectedReceipt.status === "confirmed" ? "bg-green-100 text-green-700" :
                selectedReceipt.status === "cancelled" ? "bg-red-100 text-red-700" :
                "bg-yellow-100 text-yellow-700"
              }
            >
              {selectedReceipt.status === "confirmed" ? "Đã xác nhận" :
               selectedReceipt.status === "cancelled" ? "Đã hủy" : "Nháp"}
            </Badge>
          </div>

          {/* Receipt Info */}
          <Card>
            <CardHeader>
              <CardTitle>Thông tin phiếu</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label className="text-slate-500">Nhà cung cấp</Label>
                  <p className="font-medium">{selectedReceipt.supplier || "N/A"}</p>
                </div>
                <div>
                  <Label className="text-slate-500">Ngày nhập</Label>
                  <p className="font-medium">{new Date(selectedReceipt.receiptDate).toLocaleDateString("vi-VN")}</p>
                </div>
                <div>
                  <Label className="text-slate-500">Người tạo</Label>
                  <p className="font-medium">{selectedReceipt.createdByName || "N/A"}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Add Items Section - Only show for draft */}
          {isDraft && (
            <Card>
              <CardHeader>
                <CardTitle>Thêm sản phẩm nhập</CardTitle>
              </CardHeader>
              <CardContent>
                <Tabs value={mode} onValueChange={(v) => setMode(v as "existing" | "new")}>
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="existing">
                      <Package className="w-4 h-4 mr-2" />
                      Nhập hàng đã có
                    </TabsTrigger>
                    <TabsTrigger value="new">
                      <Plus className="w-4 h-4 mr-2" />
                      Nhập hàng mới
                    </TabsTrigger>
                  </TabsList>

                  {/* Mode 1: Existing Products */}
                  <TabsContent value="existing" className="space-y-4 pt-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Mã SKU *</Label>
                        <div className="relative">
                          <Input
                            placeholder="Nhập SKU hoặc quét mã vạch..."
                            value={existingSku}
                            onChange={(e) => {
                              setExistingSku(e.target.value);
                              setSearchTerm(e.target.value);
                            }}
                            disabled={productsLoading}
                          />
                          {showProductDropdown && filteredProducts.length > 0 && (
                            <div className="absolute top-full left-0 right-0 z-50 bg-white border border-slate-200 rounded-md shadow-lg max-h-60 overflow-auto mt-1">
                              {filteredProducts.map((product) => (
                                <button
                                  key={product.id}
                                  className="w-full px-4 py-2 text-left hover:bg-slate-100 flex justify-between items-center"
                                  onClick={() => handleSelectProduct(product)}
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
                      <div className="space-y-2">
                        <Label>Số lượng *</Label>
                        <Input
                          type="number"
                          min="1"
                          value={existingQuantity}
                          onChange={(e) => setExistingQuantity(Number(e.target.value))}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Giá vốn (đ) *</Label>
                        <Input
                          type="number"
                          min="0"
                          value={existingCostPrice}
                          onChange={(e) => setExistingCostPrice(Number(e.target.value))}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Số lô</Label>
                        <Input
                          placeholder="VD: L20250101"
                          value={existingLotNumber}
                          onChange={(e) => setExistingLotNumber(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Hạn sử dụng</Label>
                        <Input
                          type="date"
                          value={existingExpiryDate}
                          onChange={(e) => setExistingExpiryDate(e.target.value)}
                        />
                      </div>
                      <div className="flex items-end">
                        <Button onClick={handleAddExistingProduct} className="w-full">
                          <Plus className="w-4 h-4 mr-2" />
                          Thêm sản phẩm
                        </Button>
                      </div>
                    </div>
                  </TabsContent>

                  {/* Mode 2: New Products */}
                  <TabsContent value="new" className="space-y-4 pt-4">
                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label>Mã SKU *</Label>
                        <Input
                          placeholder="SKU001"
                          value={newProductSku}
                          onChange={(e) => setNewProductSku(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2 col-span-2">
                        <Label>Tên sản phẩm *</Label>
                        <Input
                          placeholder="Nước Cola 350ml"
                          value={newProductName}
                          onChange={(e) => setNewProductName(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label>Danh mục *</Label>
                        <Input
                          placeholder="Nước uống"
                          value={newProductCategory}
                          onChange={(e) => setNewProductCategory(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Đơn vị *</Label>
                        <Input
                          placeholder="chai, lon, chiếc..."
                          value={newProductUnit}
                          onChange={(e) => setNewProductUnit(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Mã vạch</Label>
                        <Input
                          placeholder="Barcode..."
                          value={newProductBarcode}
                          onChange={(e) => setNewProductBarcode(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-4">
                      <div className="space-y-2">
                        <Label>Giá vốn (đ) *</Label>
                        <Input
                          type="number"
                          min="0"
                          placeholder="5000"
                          value={newProductCostPrice}
                          onChange={(e) => setNewProductCostPrice(Number(e.target.value))}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Giá bán (đ) *</Label>
                        <Input
                          type="number"
                          min="0"
                          placeholder="10000"
                          value={newProductSellPrice}
                          onChange={(e) => setNewProductSellPrice(Number(e.target.value))}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Số lượng *</Label>
                        <Input
                          type="number"
                          min="1"
                          value={newProductQuantity}
                          onChange={(e) => setNewProductQuantity(Number(e.target.value))}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Ngưỡng cảnh báo</Label>
                        <Input
                          type="number"
                          min="0"
                          value={newProductStockWarning}
                          onChange={(e) => setNewProductStockWarning(Number(e.target.value))}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label>Số lô</Label>
                        <Input
                          placeholder="L20250101"
                          value={newProductLotNumber}
                          onChange={(e) => setNewProductLotNumber(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Hạn sử dụng</Label>
                        <Input
                          type="date"
                          value={newProductExpiryDate}
                          onChange={(e) => setNewProductExpiryDate(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Nhà cung cấp</Label>
                        <Input
                          placeholder="Coca Cola Vietnam"
                          value={newProductSupplier}
                          onChange={(e) => setNewProductSupplier(e.target.value)}
                        />
                      </div>
                    </div>
                    <div>
                      <Button onClick={handleAddNewProduct} className="w-full">
                        <Plus className="w-4 h-4 mr-2" />
                        Thêm sản phẩm mới
                      </Button>
                    </div>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          )}

          {/* Items Table */}
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <CardTitle>Danh sách sản phẩm nhập</CardTitle>
                <div className="text-lg font-bold text-slate-900">
                  Tổng cộng: {selectedReceipt.totalCost.toLocaleString()} đ
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {selectedReceipt.items && selectedReceipt.items.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Loại</TableHead>
                      <TableHead>SKU / Mã SP</TableHead>
                      <TableHead>Tên sản phẩm</TableHead>
                      <TableHead className="text-center">SL</TableHead>
                      <TableHead className="text-right">Đơn giá</TableHead>
                      <TableHead className="text-right">Thành tiền</TableHead>
                      <TableHead>Số lô</TableHead>
                      <TableHead>Hạn sử dụng</TableHead>
                      {isDraft && <TableHead className="text-right">Thao tác</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedReceipt.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <Badge variant={item.isNewProduct ? "default" : "secondary"}>
                            {item.isNewProduct ? "Mới" : "Có sẵn"}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono">
                          {item.productData?.sku || item.product?.sku || "-"}
                        </TableCell>
                        <TableCell className="font-medium">
                          {item.productData?.name || item.productName || item.product?.name || "-"}
                        </TableCell>
                        <TableCell className="text-center">{item.quantity}</TableCell>
                        <TableCell className="text-right">{item.costPrice.toLocaleString()}</TableCell>
                        <TableCell className="text-right font-bold">{item.subtotal.toLocaleString()}</TableCell>
                        <TableCell>{item.lotNumber || "-"}</TableCell>
                        <TableCell>
                          {item.expiryDate ? new Date(item.expiryDate).toLocaleDateString("vi-VN") : "-"}
                        </TableCell>
                        {isDraft && (
                          <TableCell className="text-right">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="text-red-600 hover:text-red-800"
                              onClick={() => handleRemoveItem(item.id)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <div className="text-center py-12 text-slate-500">
                  <Package className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                  <p>Chưa có sản phẩm nào</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Action Buttons */}
          <div className="flex gap-3">
            <Button onClick={() => handleExportExcel(selectedReceipt.id)} variant="outline">
              <FileSpreadsheet className="w-4 h-4 mr-2" />
              Xuất Excel
            </Button>
            {isDraft && (
              <>
                <Button onClick={handleConfirmReceipt} className="bg-green-600 hover:bg-green-700">
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Xác nhận nhập hàng
                </Button>
                <Button
                  variant="outline"
                  className="text-red-600 border-red-200 hover:bg-red-50"
                  onClick={handleCancelReceipt}
                >
                  <XCircle className="w-4 h-4 mr-2" />
                  Hủy phiếu
                </Button>
                <Button
                  variant="outline"
                  className="text-red-600 border-red-200 hover:bg-red-50"
                  onClick={() => handleDeleteReceipt(selectedReceipt.id)}
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Xóa phiếu
                </Button>
              </>
            )}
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
            <h1 className="text-3xl font-bold text-slate-900">Nhập hàng</h1>
            <p className="text-slate-600 mt-1">Quản lý phiếu nhập hàng hóa</p>
          </div>
        </div>

        {/* Main Tabs */}
        <Tabs value={mainTab} onValueChange={(v) => setMainTab(v as "receipts" | "bulk-import")}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="receipts">
              <FileSpreadsheet className="w-4 h-4 mr-2" />
              Phiếu nhập
            </TabsTrigger>
            <TabsTrigger value="bulk-import">
              <Upload className="w-4 h-4 mr-2" />
              Import hàng loạt
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Phiếu nhập */}
          <TabsContent value="receipts" className="space-y-6 pt-4">
            <div className="flex justify-end">
              <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="bg-teal-500 hover:bg-teal-600">
                    <Plus className="w-4 h-4 mr-2" />
                    Tạo phiếu mới
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Tạo phiếu nhập hàng mới</DialogTitle>
                    <DialogDescription>Nhập thông tin cho phiếu nhập hàng</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label>Nhà cung cấp</Label>
                      <Input
                        placeholder="Coca Cola Vietnam"
                        value={newSupplier}
                        onChange={(e) => setNewSupplier(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Ngày nhập *</Label>
                      <Input
                        type="date"
                        value={newReceiptDate}
                        onChange={(e) => setNewReceiptDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Ghi chú</Label>
                      <Textarea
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
                    <Button onClick={handleCreateReceipt} disabled={isCreating}>
                      {isCreating ? "Đang tạo..." : "Tạo phiếu"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

        {/* Receipts Table */}
        <Card>
          <CardContent className="pt-6">
            {loading ? (
              <div className="text-center py-12 text-slate-500">Đang tải...</div>
            ) : receipts.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã phiếu</TableHead>
                    <TableHead>Nhà cung cấp</TableHead>
                    <TableHead>Ngày nhập</TableHead>
                    <TableHead className="text-center">Số SP</TableHead>
                    <TableHead className="text-right">Tổng tiền</TableHead>
                    <TableHead className="text-center">Trạng thái</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {receipts.map((receipt) => (
                    <TableRow key={receipt.id}>
                      <TableCell className="font-mono text-teal-600">{receipt.id}</TableCell>
                      <TableCell>{receipt.supplier || "-"}</TableCell>
                      <TableCell className="text-slate-600">
                        {new Date(receipt.receiptDate).toLocaleDateString("vi-VN")}
                      </TableCell>
                      <TableCell className="text-center">{receipt.itemCount || 0}</TableCell>
                      <TableCell className="text-right font-medium">
                        {receipt.totalCost.toLocaleString()} đ
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          className={
                            receipt.status === "confirmed" ? "bg-green-100 text-green-700" :
                            receipt.status === "cancelled" ? "bg-red-100 text-red-700" :
                            "bg-yellow-100 text-yellow-700"
                          }
                        >
                          {receipt.status === "confirmed" ? "Đã xác nhận" :
                           receipt.status === "cancelled" ? "Đã hủy" : "Nháp"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right space-x-2">
                        <button
                          onClick={() => fetchReceiptDetails(receipt.id)}
                          className="inline-flex items-center gap-1 text-teal-600 hover:text-teal-800"
                        >
                          <Eye className="w-4 h-4" />
                          Xem
                        </button>
                        <button
                          onClick={() => handleExportExcel(receipt.id)}
                          className="inline-flex items-center gap-1 text-green-600 hover:text-green-800"
                        >
                          <FileSpreadsheet className="w-4 h-4" />
                          Excel
                        </button>
                        {receipt.status === "draft" && (
                          <button
                            onClick={() => handleDeleteReceipt(receipt.id)}
                            className="inline-flex items-center gap-1 text-red-600 hover:text-red-800"
                          >
                            <Trash2 className="w-4 h-4" />
                            Xóa
                          </button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-12 text-slate-500">
                <Download className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                <p>Chưa có phiếu nhập hàng nào</p>
              </div>
            )}
          </CardContent>
        </Card>
          </TabsContent>

          {/* Tab 2: Import hàng loạt */}
          <TabsContent value="bulk-import" className="space-y-6 pt-4">
            {/* Input Mode Selector */}
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  setInputMode("text");
                  setCsvData([]);
                  setFileName("");
                  setImportResult(null);
                }}
                variant={inputMode === "text" ? "default" : "outline"}
              >
                Dán CSV
              </Button>
              <Button
                onClick={() => {
                  setInputMode("file");
                  setCsvData([]);
                  setFileName("");
                  setImportResult(null);
                }}
                variant={inputMode === "file" ? "default" : "outline"}
              >
                Tải File
              </Button>
            </div>

            {/* Text Mode */}
            {inputMode === "text" && (
              <Card className="bg-white border-slate-200">
                <CardHeader>
                  <CardTitle>Dán nội dung CSV</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="bg-blue-50 border border-blue-200 rounded-md p-3 mb-3">
                    <p className="text-xs text-blue-800 font-mono">
                      Format: sku,name,category,unit,costPrice,sellPrice,currentStock,stockWarning,status,expiryDate,expiryWarning,supplier,lotNumber<br/>
                      Dòng đầu tiên phải là header, hoặc nó sẽ bị bỏ qua
                    </p>
                  </div>
                  <Textarea
                    placeholder="Dán nội dung CSV của bạn ở đây. Ví dụ:&#10;sku,name,category,unit,costPrice,sellPrice,currentStock,stockWarning,status,expiryDate,expiryWarning,supplier&#10;SKU001,Sản phẩm 1,Danh mục,pcs,5000,10000,100,10,active,2025-12-31,30,Nhà cung cấp ABC"
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    className="font-mono text-sm h-64 resize-none"
                  />

                  {fileName && (
                    <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                      <p className="text-sm font-medium text-green-900">
                        ✓ {fileName} ({csvData.length} sản phẩm)
                      </p>
                    </div>
                  )}

                  <div className="flex gap-3 flex-wrap">
                    <Button
                      onClick={handlePasteCSV}
                      className="flex-1 min-w-[120px]"
                    >
                      Đọc CSV
                    </Button>
                    <Button
                      onClick={loadTemplate}
                      variant="outline"
                      className="flex-1 min-w-[120px]"
                    >
                      Tải Mẫu
                    </Button>
                    <Button
                      onClick={downloadTemplate}
                      variant="outline"
                      className="flex items-center gap-2 flex-1 min-w-[120px]"
                    >
                      <Download className="w-4 h-4" />
                      Tải File
                    </Button>
                  </div>

                  <div className="flex gap-3">
                    <Button
                      onClick={handleImport}
                      disabled={csvData.length === 0 || isImporting}
                      className="flex-1"
                    >
                      {isImporting ? "Đang import..." : `Import ${csvData.length} sản phẩm`}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* File Mode */}
            {inputMode === "file" && (
              <Card className="bg-white border-slate-200">
                <CardHeader>
                  <CardTitle>Chọn File CSV/Excel</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="border-2 border-dashed border-slate-300 rounded-lg p-8 text-center hover:border-slate-400 transition">
                    <Upload className="w-12 h-12 mx-auto text-slate-400 mb-3" />
                    <p className="text-sm text-slate-600 mb-4">Kéo file CSV/Excel hoặc click để chọn</p>
                    <Input
                      type="file"
                      accept=".csv,.xlsx,.xls"
                      onChange={handleFileSelect}
                      className="hidden"
                      id="csv-upload"
                    />
                    <label htmlFor="csv-upload">
                      <Button asChild variant="outline" className="cursor-pointer">
                        <span>Chọn File</span>
                      </Button>
                    </label>
                  </div>

                  {fileName && (
                    <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                      <p className="text-sm font-medium text-blue-900">
                        File: {fileName} ({csvData.length} sản phẩm)
                      </p>
                    </div>
                  )}

                  <div className="flex gap-3">
                    <Button
                      onClick={handleImport}
                      disabled={csvData.length === 0 || isImporting}
                      className="flex-1"
                    >
                      {isImporting ? "Đang import..." : `Import ${csvData.length} sản phẩm`}
                    </Button>
                    <Button
                      onClick={downloadTemplate}
                      variant="outline"
                      className="flex items-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      Template CSV
                    </Button>
                    <Button
                      onClick={downloadExcelTemplate}
                      variant="outline"
                      className="flex items-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      Template Excel
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Import Result */}
            {importResult && (
              <Card className={`bg-white border-2 ${
                importResult.failed === 0 ? "border-green-200" : "border-orange-200"
              }`}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    {importResult.failed === 0 ? (
                      <>
                        <Check className="w-5 h-5 text-green-600" />
                        <span className="text-green-600">Import Thành Công</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-5 h-5 text-orange-600" />
                        <span className="text-orange-600">Import Hoàn Thành (Có Lỗi)</span>
                      </>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-4 gap-4">
                    <div className="p-4 bg-green-50 rounded-lg">
                      <p className="text-sm text-slate-600">Thành công</p>
                      <p className="text-2xl font-bold text-green-600">{importResult.successful}</p>
                    </div>
                    <div className="p-4 bg-orange-50 rounded-lg">
                      <p className="text-sm text-slate-600">Lỗi</p>
                      <p className="text-2xl font-bold text-orange-600">{importResult.failed}</p>
                    </div>
                    <div className="p-4 bg-purple-50 rounded-lg">
                      <p className="text-sm text-slate-600">Đã ghi đè</p>
                      <p className="text-2xl font-bold text-purple-600">{importResult.skippedDuplicates}</p>
                    </div>
                    <div className="p-4 bg-slate-50 rounded-lg">
                      <p className="text-sm text-slate-600">Tổng cộng</p>
                      <p className="text-2xl font-bold text-slate-900">
                        {importResult.total}
                      </p>
                    </div>
                  </div>

                  {importResult.errors.length > 0 && (
                    <div className="p-4 bg-red-50 border border-red-200 rounded-lg max-h-64 overflow-y-auto">
                      <p className="text-sm font-medium text-red-900 mb-2">Lỗi chi tiết:</p>
                      <ul className="space-y-1">
                        {importResult.errors.slice(0, 20).map((err: any, idx: number) => (
                          <li key={idx} className="text-xs text-red-800">
                            <span className="font-medium">Dòng {err.row}:</span> {err.message}
                          </li>
                        ))}
                        {importResult.errors.length > 20 && (
                          <li className="text-xs text-red-700">
                            ... và {importResult.errors.length - 20} lỗi khác
                          </li>
                        )}
                      </ul>
                    </div>
                  )}

                  <div className="flex gap-3 pt-4">
                    <Button
                      onClick={() => {
                        setCsvData([]);
                        setFileName("");
                        setImportResult(null);
                        setCsvText("");
                      }}
                      variant="outline"
                      className="flex-1"
                    >
                      Import file khác
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Instructions */}
            <Card className="bg-blue-50 border-blue-200">
              <CardHeader>
                <CardTitle className="text-blue-900">Hướng dẫn</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-blue-900">
                <p className="font-semibold text-red-700">⚠️ BẮT BUỘC sử dụng template mới nhất (có đầy đủ các cột) để import thành công.</p>
                <p>• File CSV/Excel phải có header: sku, name, category, unit, costPrice, sellPrice, currentStock, stockWarning, status, expiryDate, expiryWarning, supplier, lotNumber</p>
                <p>• Hỗ trợ định dạng: .csv, .xlsx, .xls</p>
                <p>• Các trường bắt buộc: sku, name, category, unit, costPrice, sellPrice, currentStock, stockWarning, status, expiryDate, expiryWarning, supplier, lotNumber</p>
                <p>• costPrice và sellPrice phải là số nguyên dương</p>
                <p>• expiryDate: Ngày hết hạn (định dạng YYYY-MM-DD hoặc để trống)</p>
                <p>• expiryWarning: Số ngày cảnh báo trước khi hết hạn (số nguyên, để trống nếu không có)</p>
                <p>• supplier: Tên nhà cung cấp (để trống nếu không có)</p>
                <p>• lotNumber: Số lô hàng (để trống nếu không có)</p>
                <p>• Nếu SKU trùng với sản phẩm hiện có, sản phẩm cũ sẽ bị xóa và ghi đè bằng dữ liệu mới</p>
                <p>• Bạn có thể download template CSV hoặc Excel để tham khảo format</p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
