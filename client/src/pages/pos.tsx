import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import PriceEditDialog from "@/components/PriceEditDialog";
import CustomerModal from "@/components/CustomerModal";
import LotSelectionModal from "@/components/LotSelectionModal";
import { useOrders } from "@/contexts/OrderContext";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  Plus,
  Minus,
  Search,
  ShoppingCart,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  Printer,
  Package,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { apiRequest } from "@/lib/queryClient";
import type { CartItem } from "@/components/Receipt";

interface ProductLot {
  id: string;
  lotNumber: string;
  expiryDate: string | null;
  quantity: number;
  costPrice: number;
}

interface LotAllocation {
  lot: ProductLot;
  quantity: number;
}

interface AllocationResult {
  allocations: LotAllocation[];
  success: boolean;
  totalAvailable: number;
}

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  sellPrice: number;
  currentStock?: number;
  imageUrl?: string | null;
  lots?: ProductLot[];
}

interface CartSession {
  id: string;
  name: string;
  cart: CartItem[];
  customerName: string;
  notes: string;
  paymentMethod: "cash" | "card" | "transfer" | "debt" | "cod";
  paidAmount: number;
  orderDiscountType: "percent" | "amount";
  orderDiscountValue: number;
  createdAt: number;
}

const paymentMethods = [
  { id: "cash", name: "Tiền mặt" },
  { id: "card", name: "Thẻ" },
  { id: "transfer", name: "CK" },
  { id: "debt", name: "Công nợ" },
  { id: "cod", name: "COD" },
] as const;

const STORAGE_KEY = "pos_cart_sessions";

const generateSessionId = () => `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const createEmptySession = (index: number): CartSession => ({
  id: generateSessionId(),
  name: (index + 1).toString(),
  cart: [],
  customerName: "",
  notes: "",
  paymentMethod: "cash",
  paidAmount: 0,
  orderDiscountType: "percent",
  orderDiscountValue: 0,
  createdAt: Date.now(),
});

/**
 * Phân bổ số lượng requestedQty từ nhiều lô theo nguyên tắc FEFO (First Expired First Out)
 * @param lots - Danh sách các lô hàng
 * @param requestedQty - Số lượng cần mua
 * @returns Danh sách các lô cần lấy và số lượng từ mỗi lô
 */
function allocateLots(lots: ProductLot[], requestedQty: number): AllocationResult {
  // Lọc các lô còn hàng
  const availableLots = lots.filter(lot => lot.quantity > 0);
  const totalAvailable = availableLots.reduce((sum, lot) => sum + lot.quantity, 0);

  // Sắp xếp theo hạn sử dụng (FEFO) - lô không có hạn sử dụng để cuối
  const sortedLots = [...availableLots].sort((a, b) => {
    if (!a.expiryDate) return 1;
    if (!b.expiryDate) return -1;
    return new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime();
  });

  const allocations: LotAllocation[] = [];
  let remaining = requestedQty;

  for (const lot of sortedLots) {
    if (remaining <= 0) break;
    if (lot.quantity > 0) {
      const takeQty = Math.min(lot.quantity, remaining);
      allocations.push({ lot, quantity: takeQty });
      remaining -= takeQty;
    }
  }

  return {
    allocations,
    success: remaining === 0,
    totalAvailable
  };
}

export default function POS() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { addOrder } = useOrders();
  const { user } = useAuth();
  const storeName = user?.store?.name || "CỬA HÀNG";

  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit] = useState(50);

  const [sessions, setSessions] = useState<CartSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");

  const [scanBuffer, setScanBuffer] = useState("");
  const scanTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Barcode scanning detection for search input
  const [scanStartTime, setScanStartTime] = useState<number | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const scanInputTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const [isPriceEditOpen, setIsPriceEditOpen] = useState(false);
  const [selectedCartItem, setSelectedCartItem] = useState<CartItem | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [customerSuggestions, setCustomerSuggestions] = useState<any[]>([]);
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);

  const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);

  // Lot selection modal state
  const [isLotModalOpen, setIsLotModalOpen] = useState(false);
  const [selectedProductForLots, setSelectedProductForLots] = useState<Product | null>(null);
  const [pendingQuantity, setPendingQuantity] = useState(1);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId),
    [sessions, activeSessionId]
  );

  const cart = activeSession?.cart || [];
  const customerName = activeSession?.customerName || "";
  const notes = activeSession?.notes || "";
  const paymentMethod = activeSession?.paymentMethod || "cash";
  const paidAmount = activeSession?.paidAmount ?? 0;
  const orderDiscountType = activeSession?.orderDiscountType || "percent";
  const orderDiscountValue = activeSession?.orderDiscountValue || 0;

  useEffect(() => {
    const loadSessions = () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.length > 0) {
            setSessions(parsed);
            setActiveSessionId(parsed[0].id);
            return;
          }
        }
      } catch (e) {
        console.error("Failed to load sessions:", e);
      }
      const firstSession = createEmptySession(0);
      setSessions([firstSession]);
      setActiveSessionId(firstSession.id);
    };
    loadSessions();
  }, []);

  useEffect(() => {
    if (sessions.length > 0) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
      } catch (e) {
        console.error("Failed to save sessions:", e);
      }
    }
  }, [sessions]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const { data: productsResponse } = useQuery({
    queryKey: ["/api/products/with-lots", "pos", debouncedSearch, page],
    queryFn: async () => {
      try {
        const params = new URLSearchParams({
          page: page.toString(),
          limit: limit.toString(),
          ...(debouncedSearch && { search: debouncedSearch }),
        });
        const res = await apiRequest("GET", `/api/products/with-lots?${params}`);
        return await res.json();
      } catch (error) {
        return { products: [], totalCount: 0, totalPages: 0 };
      }
    },
  });

  const products = productsResponse?.products || [];
  const totalCount = productsResponse?.totalCount || 0;
  const totalPages = productsResponse?.totalPages || 1;

  const cartTotals = useMemo(() => {
    const subtotal = cart.reduce((sum, item) => {
      const unitPrice = item.discountedPrice ?? item.price;
      return sum + unitPrice * item.quantity;
    }, 0);

    let discountAmount = 0;
    if (orderDiscountType === "amount") {
      // Giảm tiền trực tiếp - không vượt quá subtotal
      discountAmount = Math.min(orderDiscountValue, subtotal);
    } else {
      // Giảm theo %
      discountAmount = subtotal * (orderDiscountValue / 100);
    }

    const total = subtotal - discountAmount;
    return {
      subtotal,
      discountAmount,
      total,
      orderDiscountType,
      orderDiscountValue,
    };
  }, [cart, orderDiscountType, orderDiscountValue]);

  const updateActiveSession = useCallback(
    (updates: Partial<CartSession>) => {
      setSessions((prev) =>
        prev.map((session) =>
          session.id === activeSessionId ? { ...session, ...updates } : session
        )
      );
    },
    [activeSessionId]
  );

  // Hàm thêm sản phẩm vào giỏ với thông tin lô
  const addToCartWithLot = (product: Product, lot: ProductLot, quantity: number = 1) => {
    const existingItem = cart.find((item) =>
      item.productId === product.id && item.lotId === lot.id
    );

    if (existingItem) {
      if (existingItem.quantity + quantity <= lot.quantity) {
        updateActiveSession({
          cart: cart.map((item) =>
            item.productId === product.id && item.lotId === lot.id
              ? { ...item, quantity: item.quantity + quantity }
              : item
          ),
        });
      } else {
        toast({
          title: "Không đủ hàng",
          description: `Lô ${lot.lotNumber} chỉ còn ${lot.quantity} ${product.unit}`,
          variant: "destructive",
        });
      }
    } else {
      updateActiveSession({
        cart: [
          ...cart,
          {
            productId: product.id,
            productName: product.name,
            productSku: product.sku,
            price: product.sellPrice,
            originalPrice: product.sellPrice,
            quantity,
            unit: product.unit,
            lotId: lot.id,
            lotNumber: lot.lotNumber,
            lotExpiryDate: lot.expiryDate,
          },
        ],
      });
    }
  };

  // Xử lý khi chọn lô từ modal (cho phép chọn nhiều lô)
  const handleLotsSelected = (allocations: LotAllocation[]) => {
    if (selectedProductForLots) {
      // Thêm từng allocation vào cart
      allocations.forEach(({ lot, quantity }) => {
        addToCartWithLot(selectedProductForLots, lot, quantity);
      });
      setSelectedProductForLots(null);
      setPendingQuantity(1);
    }
  };

  // Hàm thêm nhiều lô vào cart
  const addMultipleLotsToCart = (product: Product, allocations: LotAllocation[]) => {
    const newItems: CartItem[] = [];

    allocations.forEach(({ lot, quantity }) => {
      const existingItem = cart.find(
        (item) => item.productId === product.id && item.lotId === lot.id
      );

      if (existingItem) {
        // Update existing item
        const newQuantity = existingItem.quantity + quantity;
        if (newQuantity <= lot.quantity) {
          updateActiveSession({
            cart: cart.map((item) =>
              item.productId === product.id && item.lotId === lot.id
                ? { ...item, quantity: newQuantity }
                : item
            ),
          });
        }
      } else {
        // Add new item
        newItems.push({
          productId: product.id,
          productName: product.name,
          productSku: product.sku,
          price: product.sellPrice,
          originalPrice: product.sellPrice,
          quantity,
          unit: product.unit,
          lotId: lot.id,
          lotNumber: lot.lotNumber,
          lotExpiryDate: lot.expiryDate,
        });
      }
    });

    // Add all new items at once
    if (newItems.length > 0) {
      updateActiveSession({
        cart: [...cart, ...newItems],
      });
    }
  };

  const handleAddToCart = useCallback((product: Product, requestedQty: number = 1) => {
    // Nếu sản phẩm có lots, sử dụng logic phân bổ tự động
    if (product.lots && product.lots.length > 0) {
      const result = allocateLots(product.lots, requestedQty);

      if (!result.success || result.totalAvailable === 0) {
        toast({
          title: "Không đủ hàng",
          description: `Chỉ còn ${result.totalAvailable} ${product.unit} trong kho`,
          variant: "destructive",
        });
        return;
      }

      // Nếu phân bổ từ nhiều lô, thông báo và thêm vào cart
      if (result.allocations.length > 1) {
        const lotSummary = result.allocations
          .map(a => `${a.lot.lotNumber}(${a.quantity})`)
          .join(" + ");
        toast({
          title: "Đã thêm từ nhiều lô",
          description: `${lotSummary}`,
        });
      }

      // Thêm tất cả allocations vào cart
      addMultipleLotsToCart(product, result.allocations);
      return;
    }

    // Không có lô - xử lý như bình thường
    const existingItem = cart.find((item) => item.productId === product.id);
    const currentStock = product.currentStock || 0;

    if (existingItem) {
      if (existingItem.quantity + requestedQty <= currentStock) {
        updateActiveSession({
          cart: cart.map((item) =>
            item.productId === product.id
              ? { ...item, quantity: item.quantity + requestedQty }
              : item
          ),
        });
      } else {
        toast({
          title: "Không đủ hàng",
          description: `Chỉ còn ${currentStock} ${product.unit} trong kho`,
          variant: "destructive",
        });
      }
    } else {
      // Check stock before adding new product to cart
      if (currentStock < requestedQty) {
        toast({
          title: "Không đủ hàng",
          description: `Chỉ còn ${currentStock} ${product.unit} trong kho`,
          variant: "destructive",
        });
        return;
      }
      updateActiveSession({
        cart: [
          ...cart,
          {
            productId: product.id,
            productName: product.name,
            productSku: product.sku,
            price: product.sellPrice,
            originalPrice: product.sellPrice,
            quantity: requestedQty,
            unit: product.unit,
          },
        ],
      });
    }
  }, [cart, updateActiveSession]);

  // Xử lý khi quét mã SKU - tự động thêm vào giỏ hàng
  const handleScanSku = useCallback((sku: string) => {
    const trimmedSku = sku.trim();
    if (!trimmedSku) return;

    const product = products.find(
      (p: Product) => p.sku.toLowerCase() === trimmedSku.toLowerCase()
    );

    if (product) {
      const currentStock = product.currentStock || 0;
      if (currentStock <= 0) {
        toast({
          title: "Hết hàng",
          description: `Sản phẩm ${product.name} đã hết trong kho`,
          variant: "destructive",
        });
      } else {
        handleAddToCart(product);
        toast({
          title: "Đã thêm sản phẩm",
          description: `${product.name} (${product.sku})`,
        });
      }
    } else {
      toast({
        title: "Không tìm thấy mã sku tương ứng",
        description: trimmedSku,
        variant: "destructive",
      });
    }

    // Reset search state
    setSearchTerm("");
    setIsScanning(false);
    setScanStartTime(null);
  }, [products, handleAddToCart]);

  // Handler cho search input - phát hiện barcode scanner
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    const now = Date.now();

    // Nếu ô input đang trống và bắt đầu nhập, ghi nhận thời gian bắt đầu
    if (!searchTerm && value) {
      setScanStartTime(now);
      setIsScanning(true);
    }

    // Nếu đang ở chế độ quét, kiểm tra tốc độ nhập
    if (isScanning && scanStartTime) {
      const timeElapsed = now - scanStartTime;
      const charsTyped = value.length;

      // Barcode scanner nhập rất nhanh (>3 ký tự trong <300ms)
      if (charsTyped >= 3 && timeElapsed < 300) {
        setIsScanning(true);
      } else if (timeElapsed > 500) {
        // Nếu nhập quá chậm, coi như là gõ tay
        setIsScanning(false);
        setScanStartTime(null);
      }
    }

    setSearchTerm(value);
  };

  // Handler cho phím Enter trong search input
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      if (scanInputTimeoutRef.current) {
        clearTimeout(scanInputTimeoutRef.current);
      }

      // Nếu đang ở chế độ quét, xử lý như barcode scan
      if (isScanning && searchTerm) {
        e.preventDefault();
        handleScanSku(searchTerm);
      }
      // Nếu không phải quét, để default behavior (form submit/tìm kiếm)
    }
  };

  const handleUpdateQuantity = (productId: string, newQuantity: number, lotId?: string) => {
    if (newQuantity <= 0) {
      handleRemoveFromCart(productId, lotId);
      return;
    }
    updateActiveSession({
      cart: cart.map((item) => {
        // Match by both productId and lotId if provided
        if (lotId) {
          return item.productId === productId && item.lotId === lotId
            ? { ...item, quantity: newQuantity }
            : item;
        }
        // If no lotId, update all items with this productId (backward compatible)
        return item.productId === productId ? { ...item, quantity: newQuantity } : item;
      }),
    });
  };

  const handleRemoveFromCart = (productId: string, lotId?: string) => {
    updateActiveSession({
      cart: cart.filter((item) => {
        if (lotId) {
          // Xóa cụ thể lô này
          return !(item.productId === productId && item.lotId === lotId);
        }
        // Xóa tất cả các item của sản phẩm này
        return item.productId !== productId;
      }),
    });
  };

  const handleClearCart = () => {
    updateActiveSession({
      cart: [],
      customerName: "",
      notes: "",
      paymentMethod: "cash",
      orderDiscountType: "percent",
      orderDiscountValue: 0,
    });
  };

  const handleUpdatePrice = (updatedItem: CartItem) => {
    updateActiveSession({
      cart: cart.map((item) => {
        // Match by both productId and lotId if exists
        if (updatedItem.lotId) {
          return item.productId === updatedItem.productId && item.lotId === updatedItem.lotId
            ? updatedItem
            : item;
        }
        return item.productId === updatedItem.productId ? updatedItem : item;
      }),
    });
  };

  const handleSetCustomerName = (name: string) => {
    updateActiveSession({ customerName: name });
  };

  const handleSetNotes = (notes: string) => {
    updateActiveSession({ notes });
  };

  const handleSetPaymentMethod = (method: "cash" | "card" | "transfer" | "debt") => {
    updateActiveSession({ paymentMethod: method });
  };

  const handleSetPaidAmount = (amount: number) => {
    updateActiveSession({ paidAmount: amount });
  };

  const handlePaidAmountInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value.replace(/\./g, "").replace(/,/g, "");
    const numValue = Number(rawValue);
    if (!isNaN(numValue)) {
      updateActiveSession({ paidAmount: numValue });
    }
  };

  const formatPaidAmountDisplay = (amount: number) => {
    return amount === 0 ? "" : amount.toLocaleString("vi-VN");
  };

  const handleSetOrderDiscount = (type: "percent" | "amount", value: number) => {
    updateActiveSession({
      orderDiscountType: type,
      orderDiscountValue: value,
    });
  };

  const handleCreateNewSession = () => {
    const newSession = createEmptySession(sessions.length);
    setSessions((prev) => [...prev, newSession]);
    setActiveSessionId(newSession.id);
  };

  const handleSwitchSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
  };

  const handleDeleteSession = (sessionId: string) => {
    const sessionToDeleteData = sessions.find((s) => s.id === sessionId);
    if (!sessionToDeleteData) return;

    if (sessionId === activeSessionId) {
      const remaining = sessions.filter((s) => s.id !== sessionId);
      if (remaining.length > 0) {
        setActiveSessionId(remaining[0].id);
      } else {
        const newSession = createEmptySession(0);
        setSessions([newSession]);
        setActiveSessionId(newSession.id);
        setSessionToDelete(null);
        return;
      }
    }

    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    setSessionToDelete(null);
  };

  // Tự động set paidAmount bằng tổng tiền giỏ hàng
  useEffect(() => {
    updateActiveSession({ paidAmount: cartTotals.total });
  }, [cartTotals.total, updateActiveSession]);

  const searchCustomers = async (query: string) => {
    if (!query.trim()) {
      setCustomerSuggestions([]);
      setShowCustomerDropdown(false);
      return;
    }
    try {
      const res = await apiRequest(
        "GET",
        `/api/customers?q=${encodeURIComponent(query)}`
      );
      const data = await res.json();
      setCustomerSuggestions(data);
      setShowCustomerDropdown(data.length > 0);
    } catch (error) {
      setCustomerSuggestions([]);
    }
  };

  const handleCreateCustomer = async (name: string, phone: string) => {
    setIsCreatingCustomer(true);
    try {
      const res = await apiRequest("POST", "/api/customers", { name, phone });
      const newCustomer = await res.json();
      handleSetCustomerName(newCustomer.name);
      setShowCustomerModal(false);
      toast({ title: "Đã thêm khách hàng", variant: "default" });
    } catch (error) {
      toast({ title: "Lỗi khi thêm khách hàng", variant: "destructive" });
    } finally {
      setIsCreatingCustomer(false);
    }
  };

  // Timeout handler for barcode scanners that don't send Enter key
  useEffect(() => {
    if (isScanning && searchTerm) {
      if (scanInputTimeoutRef.current) {
        clearTimeout(scanInputTimeoutRef.current);
      }
      // Auto-submit after 500ms if no more input
      scanInputTimeoutRef.current = setTimeout(() => {
        handleScanSku(searchTerm);
      }, 500);
    }

    return () => {
      if (scanInputTimeoutRef.current) {
        clearTimeout(scanInputTimeoutRef.current);
      }
    };
  }, [isScanning, searchTerm, handleScanSku]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        document.getElementById("input-paid-amount-pos")?.focus();
        return;
      }

      const target = e.target as HTMLElement;
      // Cho phép scan barcode khi ở ô search, chặn các ô input quan trọng khác
      const isImportantInput =
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA") &&
        target.id !== "pos-search-input";

      if (isImportantInput || isPriceEditOpen) {
        return;
      }

      if (e.key === "Enter") {
        if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);
        const sku = scanBuffer.trim();
        if (sku) {
          const product = products.find(
            (p: Product) => p.sku.toLowerCase() === sku.toLowerCase()
          );
          if (product) {
            handleAddToCart(product);
          } else {
            toast({
              title: "Không tìm thấy mã sku tương ứng",
              description: sku,
              variant: "destructive",
            });
          }
          setScanBuffer("");
        }
      } else if (
        e.key.length === 1 &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey
      ) {
        setScanBuffer((prev) => {
          const newBuffer = prev + e.key;
          if (scanTimeoutRef.current)
            clearTimeout(scanTimeoutRef.current);
          scanTimeoutRef.current = setTimeout(() => setScanBuffer(""), 100);
          return newBuffer.length > 50 ? "" : newBuffer;
        });
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);
    };
  }, [scanBuffer, products, isPriceEditOpen, handleAddToCart]);

  const handlePrintPreview = () => {
    const tempOrderId = `Pospip${Date.now()}`;
    const now = new Date();

    const getPaymentMethodLabel = (method?: string) => {
      switch (method) {
        case "cash": return "Tiền mặt";
        case "card": return "Thẻ tín dụng";
        case "transfer": return "Chuyển khoản";
        case "debt": return "Công nợ";
        default: return "";
      }
    };

    // Generate items HTML matching receipt.tsx format
    const itemsHtml = cart.map((item, idx) => {
      const unitPrice = item.discountedPrice ?? item.price;
      const lineTotal = unitPrice * item.quantity;
      const truncatedName = item.productName.substring(0, 20);
      return `
        <div style="font-size: 12px; border-bottom: 1px solid #cbd5e1; padding-bottom: 2px; margin-bottom: 2px;">
          <div style="display: flex; gap: 0.5px; align-items: flex-start; width: 100%;">
            <span style="font-weight: 700; flex-shrink: 0; width: 16px;">${idx + 1}.</span>
            <div style="flex: 1; min-width: 0; font-size: 12px;">
              <div style="font-weight: 700; word-break: break-word; line-height: 1.2;" style="font-weight: 800;">${truncatedName}</div>
              <div style="font-size: 12px;" style="font-weight: 600;">${item.productSku}</div>
            </div>
          </div>
          <div style="display: flex; justify-content: space-between; gap: 0.5px; font-size: 12px; margin-top: 2px; width: 100%;">
            <span style="flex-shrink: 0;" style="font-weight: 700;">SL:<span style="margin-left: 2px;" style="font-weight: 700;">${item.quantity}</span></span>
            <span style="text-align: right; flex-shrink: 0; font-size: 12px;" style="font-weight: 700;">${unitPrice.toLocaleString("vi-VN")}đ</span>
          </div>
          <div style="display: flex; justify-content: space-between; gap: 0.5px; font-size: 12px; width: 100%;">
            <span style="font-weight: 700;">T:</span>
            <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">${lineTotal.toLocaleString("vi-VN")}đ</span>
          </div>
        </div>`;
    }).join("");

    const totalQuantity = cart.reduce((sum, item) => sum + item.quantity, 0);

    // Chiết khấu tổng
    const discountHtml = cartTotals.discountAmount > 0 ? `
      <div style="display: flex; justify-content: space-between; gap: 0.5px; width: 100%;">
        <span style="flex-shrink: 0;" style="font-weight: 700;">CK (${orderDiscountType === "percent" ? orderDiscountValue + "%" : "Tiền"}):</span>
        <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">-${cartTotals.discountAmount.toLocaleString("vi-VN")}đ</span>
      </div>
    ` : '';

    // Đã trả, Công nợ
    const actualPaidAmount = paidAmount;
    const remainingDebt = cartTotals.total - actualPaidAmount;
    const paidAmountHtml = actualPaidAmount !== undefined && actualPaidAmount !== cartTotals.total ? `
      <div style="display: flex; justify-content: space-between; gap: 0.5px; width: 100%;">
        <span style="flex-shrink: 0;" style="font-weight: 700;">ĐÃ TRẢ</span>
        <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">${actualPaidAmount.toLocaleString("vi-VN")}đ</span>
      </div>
    ` : '';

    const debtHtml = actualPaidAmount !== undefined && actualPaidAmount < cartTotals.total ? `
      <div style="display: flex; justify-content: space-between; gap: 0.5px; width: 100%;">
        <span style="flex-shrink: 0;" style="font-weight: 700;">CÔNG NỢ</span>
        <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">${remainingDebt.toLocaleString("vi-VN")}đ</span>
      </div>
    ` : '';

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"><title>In</title></head>
      <body style="font-family: Arial, sans-serif; font-size: 12px; width: 58mm; margin: 0; padding: 0;">
        <div style="padding: 2px;">
          <!-- Header - Store Info -->
          <div style="text-align: center; margin-bottom: 4px; space-y: 2px;">
            <h1 style="margin: 0; font-size: 16px; font-weight: 900;">${storeName}</h1>
            <p style="margin: 0; font-size: 12px;" style="font-weight: 900;">0357566911</p>
            <div style="font-size: 12px; margin-top: 2px; space-y: 2px;">
              <div style="display: flex; justify-content: space-between; gap: 1px; word-break: break-words; width: 100%;">
                <span style="flex-shrink: 0;" style="font-weight: 700;">Mã:</span>
                <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">${tempOrderId}</span>
              </div>
              <div style="display: flex; justify-content: space-between; gap: 1px; width: 100%;">
                <span style="flex-shrink: 0;" style="font-weight: 700;">Ngày:</span>
                <span style="font-size: 12px;" style="font-weight: 700;">${now.toLocaleDateString("vi-VN")}</span>
              </div>
              <div style="display: flex; justify-content: space-between; gap: 1px; width: 100%;">
                <span style="flex-shrink: 0;" style="font-weight: 700;">Giờ:</span>
                <span style="font-size: 12px;" style="font-weight: 700;">${now.toLocaleTimeString("vi-VN")}</span>
              </div>
            </div>
          </div>

          <!-- Divider -->
          <div style="border-top: 1px solid #94a3b8; margin: 4px 0;"></div>

          <!-- Title -->
          <h2 style="text-align: center; font-weight: 700; margin: 4px 0; font-size: 12px;">HÓA ĐƠN BÁN HÀNG</h2>

          <!-- Customer & Payment -->
          <div style="font-size: 12px; space-y: 2px; margin-bottom: 4px;">
            ${customerName ? `
              <div style="display: flex; gap: 1px; word-break: break-words; width: 100%;">
                <span style="flex-shrink: 0;" style="font-weight: 700;">KH:</span>
                <span style="word-break: break-words; flex: 1; font-size: 12px;" style="font-weight: 700;">${customerName.substring(0, 25)}</span>
              </div>
            ` : ''}
            ${paymentMethod ? `
              <div style="display: flex; gap: 1px; width: 100%;">
                <span style="flex-shrink: 0;" style="font-weight: 700;">PT:</span>
                <span style="font-size: 12px;" style="font-weight: 700;">${getPaymentMethodLabel(paymentMethod)}</span>
              </div>
            ` : ''}
          </div>

          <!-- Divider -->
          <div style="border-top: 1px solid #94a3b8; margin: 4px 0;"></div>

          <!-- Items List -->
          <div style="space-y: 2px; margin-bottom: 4px;">
            ${itemsHtml}
          </div>

          <!-- Divider -->
          <div style="border-top: 1px solid #94a3b8; margin: 4px 0;"></div>

          <!-- Summary -->
          <div style="space-y: 2px; font-size: 12px; margin-bottom: 4px;">
            <div style="display: flex; justify-content: space-between; gap: 0.5px; width: 100%;">
              <span style="flex-shrink: 0;" style="font-weight: 700;">T.SL:</span>
              <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">${totalQuantity}</span>
            </div>
            <div style="display: flex; justify-content: space-between; gap: 0.5px; width: 100%;">
              <span style="flex-shrink: 0;" style="font-weight: 700;">T.TN:</span>
              <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">${cartTotals.subtotal.toLocaleString("vi-VN")}đ</span>
            </div>
            ${discountHtml}
          </div>

          <!-- Divider -->
          <div style="border-top: 2px solid #94a3b8; margin: 4px 0;"></div>

          <!-- Total -->
          <div style="display: flex; justify-content: space-between; gap: 0.5px; font-size: 12px; margin-bottom: 4px; width: 100%;">
            <span style="flex-shrink: 0;" style="font-weight: 900;">TỔNG CỘNG</span>
            <span style="text-align: right; font-size: 12px;" style="font-weight: 900;">${cartTotals.total.toLocaleString("vi-VN")}đ</span>
          </div>

          ${paidAmountHtml}
          ${debtHtml}

          <!-- Footer Note -->
          <div style="text-align: center; font-size: 12px; margin: 4px 0;">
            <p style="margin: 0; font-weight: 700;">Cảm ơn quý khách!</p>
            <p style="margin: 0; font-size: 12px; font-weight: 700;">Ngày in: ${now.toLocaleString("vi-VN")}</p>
          </div>
        </div>
      </body>
      </html>
    `;

    const printWindow = window.open("", "", "width=400,height=600");
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.print();
      // Đóng popup sau khi in xong
      printWindow.onafterprint = () => {
        printWindow.close();
      };
    }
  };

  const printFinalReceipt = (orderId: string, orderData: any) => {
    const now = new Date();

    const getPaymentMethodLabel = (method?: string) => {
      switch (method) {
        case "cash": return "Tiền mặt";
        case "card": return "Thẻ tín dụng";
        case "transfer": return "Chuyển khoản";
        case "debt": return "Công nợ";
        default: return "";
      }
    };

    // Generate items HTML matching receipt.tsx format
    const itemsHtml = orderData.items.map((item: any, idx: number) => {
      const unitPrice = item.discountedPrice ?? item.price;
      const lineTotal = unitPrice * item.quantity;
      const truncatedName = item.productName.substring(0, 20);
      return `
        <div style="font-size: 12px; border-bottom: 1px solid #cbd5e1; padding-bottom: 2px; margin-bottom: 2px;">
          <div style="display: flex; gap: 0.5px; align-items: flex-start; width: 100%;">
            <span style="font-weight: 700; flex-shrink: 0; width: 16px;">${idx + 1}.</span>
            <div style="flex: 1; min-width: 0; font-size: 12px;">
              <div style="font-weight: 700; word-break: break-word; line-height: 1.2;" style="font-weight: 800;">${truncatedName}</div>
              <div style="font-size: 12px;" style="font-weight: 600;">${item.productSku}</div>
            </div>
          </div>
          <div style="display: flex; justify-content: space-between; gap: 0.5px; font-size: 12px; margin-top: 2px; width: 100%;">
            <span style="flex-shrink: 0;" style="font-weight: 700;">SL:<span style="margin-left: 2px;" style="font-weight: 700;">${item.quantity}</span></span>
            <span style="text-align: right; flex-shrink: 0; font-size: 12px;" style="font-weight: 700;">${unitPrice.toLocaleString("vi-VN")}đ</span>
          </div>
          <div style="display: flex; justify-content: space-between; gap: 0.5px; font-size: 12px; width: 100%;">
            <span style="font-weight: 700;">T:</span>
            <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">${lineTotal.toLocaleString("vi-VN")}đ</span>
          </div>
        </div>`;
    }).join("");

    const totalQuantity = orderData.items.reduce((sum: number, item: any) => sum + item.quantity, 0);

    // Chiết khấu tổng
    const discountHtml = orderData.discountAmount > 0 ? `
      <div style="display: flex; justify-content: space-between; gap: 0.5px; width: 100%;">
        <span style="flex-shrink: 0;" style="font-weight: 700;">CK (${orderData.orderDiscountType === "percent" ? orderData.orderDiscountValue + "%" : "Tiền"}):</span>
        <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">-${orderData.discountAmount.toLocaleString("vi-VN")}đ</span>
      </div>
    ` : '';

    // Đã trả, Công nợ
    const actualPaidAmount = orderData.paidAmount ?? orderData.total;
    const remainingDebt = orderData.total - actualPaidAmount;
    const paidAmountHtml = actualPaidAmount !== undefined && actualPaidAmount !== orderData.total ? `
      <div style="display: flex; justify-content: space-between; gap: 0.5px; width: 100%;">
        <span style="flex-shrink: 0;" style="font-weight: 700;">ĐÃ TRẢ</span>
        <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">${actualPaidAmount.toLocaleString("vi-VN")}đ</span>
      </div>
    ` : '';

    const debtHtml = actualPaidAmount !== undefined && actualPaidAmount < orderData.total ? `
      <div style="display: flex; justify-content: space-between; gap: 0.5px; width: 100%;">
        <span style="flex-shrink: 0;" style="font-weight: 700;">CÔNG NỢ</span>
        <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">${remainingDebt.toLocaleString("vi-VN")}đ</span>
      </div>
    ` : '';

    // Notes
    const notesHtml = orderData.notes ? `
      <div style="margin-top: 4px; padding-top: 2px; border-top: 1px solid #cbd5e1; font-size: 12px;">
        <p style="display: flex; gap: 2px; word-break: break-word; margin: 0;">
          <span style="font-weight: 600;">GHI:</span>
          <span>${orderData.notes.substring(0, 25)}</span>
        </p>
      </div>
    ` : '';

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Hóa Đơn</title>
        <script>
          (function() {
            let closed = false;
            function closePopup() {
              if (!closed) {
                closed = true;
                window.close();
              }
            }
            // Đóng sau khi in xong
            window.addEventListener('afterprint', closePopup);
            // Đóng sau 3 giây (fallback - dù in hay hủy đều đóng)
            setTimeout(closePopup, 3000);
          })();
        </script>
      </head>
      <body style="font-family: Arial, sans-serif; font-size: 12px; width: 58mm; margin: 0; padding: 0;">
        <div style="padding: 2px;">
          <!-- Header - Store Info -->
          <div style="text-align: center; margin-bottom: 4px; space-y: 2px;">
            <h1 style="margin: 0; font-size: 16px; font-weight: 900;">${storeName}</h1>
            <p style="margin: 0; font-size: 12px;" style="font-weight: 900;">0357566911</p>
            <div style="font-size: 12px; margin-top: 2px; space-y: 2px;">
              <div style="display: flex; justify-content: space-between; gap: 1px; word-break: break-words; width: 100%;">
                <span style="flex-shrink: 0;" style="font-weight: 700;">Mã:</span>
                <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">${orderId}</span>
              </div>
              <div style="display: flex; justify-content: space-between; gap: 1px; width: 100%;">
                <span style="flex-shrink: 0;" style="font-weight: 700;">Ngày:</span>
                <span style="font-size: 12px;" style="font-weight: 700;">${now.toLocaleDateString("vi-VN")}</span>
              </div>
              <div style="display: flex; justify-content: space-between; gap: 1px; width: 100%;">
                <span style="flex-shrink: 0;" style="font-weight: 700;">Giờ:</span>
                <span style="font-size: 12px;" style="font-weight: 700;">${now.toLocaleTimeString("vi-VN")}</span>
              </div>
            </div>
          </div>

          <!-- Divider -->
          <div style="border-top: 1px solid #94a3b8; margin: 4px 0;"></div>

          <!-- Title -->
          <h2 style="text-align: center; font-weight: 700; margin: 4px 0; font-size: 12px;">HÓA ĐƠN BÁN HÀNG</h2>

          <!-- Customer & Payment -->
          <div style="font-size: 12px; space-y: 2px; margin-bottom: 4px;">
            ${orderData.customerName ? `
              <div style="display: flex; gap: 1px; word-break: break-words; width: 100%;">
                <span style="flex-shrink: 0;" style="font-weight: 700;">KH:</span>
                <span style="word-break: break-words; flex: 1; font-size: 12px;" style="font-weight: 700;">${orderData.customerName.substring(0, 25)}</span>
              </div>
            ` : ''}
            ${orderData.paymentMethod ? `
              <div style="display: flex; gap: 1px; width: 100%;">
                <span style="flex-shrink: 0;" style="font-weight: 700;">PT:</span>
                <span style="font-size: 12px;" style="font-weight: 700;">${getPaymentMethodLabel(orderData.paymentMethod)}</span>
              </div>
            ` : ''}
          </div>

          <!-- Divider -->
          <div style="border-top: 1px solid #94a3b8; margin: 4px 0;"></div>

          <!-- Items List -->
          <div style="space-y: 2px; margin-bottom: 4px;">
            ${itemsHtml}
          </div>

          <!-- Divider -->
          <div style="border-top: 1px solid #94a3b8; margin: 4px 0;"></div>

          <!-- Summary -->
          <div style="space-y: 2px; font-size: 12px; margin-bottom: 4px;">
            <div style="display: flex; justify-content: space-between; gap: 0.5px; width: 100%;">
              <span style="flex-shrink: 0;" style="font-weight: 700;">T.SL:</span>
              <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">${totalQuantity}</span>
            </div>
            <div style="display: flex; justify-content: space-between; gap: 0.5px; width: 100%;">
              <span style="flex-shrink: 0;" style="font-weight: 700;">T.TN:</span>
              <span style="text-align: right; font-size: 12px;" style="font-weight: 700;">${orderData.subtotal.toLocaleString("vi-VN")}đ</span>
            </div>
            ${discountHtml}
          </div>

          <!-- Divider -->
          <div style="border-top: 2px solid #94a3b8; margin: 4px 0;"></div>

          <!-- Total -->
          <div style="display: flex; justify-content: space-between; gap: 0.5px; font-size: 12px; margin-bottom: 4px; width: 100%;">
            <span style="flex-shrink: 0;" style="font-weight: 900;">TỔNG CỘNG</span>
            <span style="text-align: right; font-size: 12px;" style="font-weight: 900;">${orderData.total.toLocaleString("vi-VN")}đ</span>
          </div>

          ${paidAmountHtml}
          ${debtHtml}

          <!-- Footer Note -->
          <div style="text-align: center; font-size: 12px; margin: 4px 0;">
            <p style="margin: 0; font-weight: 700;">Cảm ơn quý khách!</p>
            <p style="margin: 0; font-size: 12px; font-weight: 700;">Ngày in: ${now.toLocaleString("vi-VN")}</p>
          </div>

          ${notesHtml}
        </div>
      </body>
      </html>
    `;

    const printWindow = window.open("", "", "width=400,height=600");
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
      printWindow.print();
      // Popup sẽ tự động đóng sau khi in hoặc sau 3 giây (script trong HTML đã xử lý)
    }
  };

  const handleConfirmPayment = async () => {
    if (cart.length === 0) {
      toast({
        title: "Lỗi",
        description: "Giỏ hàng trống",
        variant: "destructive",
      });
      return;
    }

    setIsProcessing(true);
    try {
      // Calculate discount rate and apply to each item's price
      const discountRate = cartTotals.subtotal > 0 ? cartTotals.discountAmount / cartTotals.subtotal : 0;

      const itemsWithDiscount = cart.map((item) => {
        const unitPrice = item.discountedPrice ?? item.price;
        const originalUnitPrice = item.originalPrice ?? unitPrice;
        const discountedUnitPrice = discountRate > 0 ? Math.round(unitPrice * (1 - discountRate)) : unitPrice;
        return {
          ...item,
          price: discountedUnitPrice,
          originalPrice: originalUnitPrice,
        };
      });

      const orderData = {
        customerName: customerName || "Khách hàng",
        paymentMethod,
        items: itemsWithDiscount,
        subtotal: cartTotals.subtotal,
        total: cartTotals.total,
        discountAmount: cartTotals.discountAmount,
        orderDiscountType: cartTotals.orderDiscountType,
        orderDiscountValue: cartTotals.orderDiscountValue,
        paidAmount,
        notes: notes || undefined,
        timestamp: new Date(),
      };

      const orderId = await addOrder(orderData);

      // Delete the paid session and handle remaining sessions
      const remainingSessions = sessions.filter((s) => s.id !== activeSessionId);

      if (remainingSessions.length > 0) {
        // Switch to first remaining session
        setSessions(remainingSessions);
        setActiveSessionId(remainingSessions[0].id);
      } else {
        // Create new session if no sessions left
        const newSession = createEmptySession(0);
        setSessions([newSession]);
        setActiveSessionId(newSession.id);
      }

      // In hóa đơn ngay
      printFinalReceipt(orderId, orderData);

      // Thông báo thành công
      toast({
        title: "Thanh toán thành công",
        description: `Đơn hàng ${orderId}已完成`,
      });

      // Ở lại trang POS - KHÔNG navigate
    } catch (error: any) {
      toast({
        title: "Lỗi",
        description: error?.message || "Không thể tạo đơn hàng",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const remainingDebt = cartTotals.total - paidAmount;
  const changeAmount = paidAmount - cartTotals.total;

  return (
    <div className="h-screen w-screen flex flex-col bg-white">
      <header className="h-14 bg-gradient-to-r from-indigo-600 to-indigo-700 flex items-center px-4 flex-shrink-0 shadow-lg relative overflow-hidden">
        {/* Subtle animated background pattern */}
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.3),transparent_50%)]" />
        </div>

        <div className="flex items-center gap-3 relative z-10">
          <img src="/logo.png" alt="Logo" className="h-8 object-contain drop-shadow" />
          <h1 className="text-lg font-semibold text-white">
            {storeName}
          </h1>
        </div>
        <div className="flex-1"></div>
        <Button
          onClick={() => navigate("/")}
          variant="ghost"
          size="sm"
          className="text-white/80 hover:text-white hover:bg-white/10 transition-all duration-200"
        >
          <ChevronLeft className="w-4 h-4 mr-1" />
          Thoát
        </Button>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Column 1: Products (25%) */}
        <div className="w-[25%] min-w-[240px] flex flex-col border-r border-gray-200 bg-gradient-to-b from-white to-gray-50">
          <div className="p-3 border-b border-gray-100 bg-white/80 backdrop-blur-sm">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-indigo-500" />
              <Input
                id="pos-search-input"
                placeholder="Tìm kiếm..."
                value={searchTerm}
                onChange={handleSearchChange}
                onKeyDown={handleSearchKeyDown}
                className="pl-9 h-9 text-sm input-focus-indigo transition-all duration-150"
                autoFocus
              />
            </div>
          </div>

          <ScrollArea className="flex-1 scrollbar-gray">
            <div className="p-2">
              {products.length > 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  {products.map((product: Product) => (
                    <button
                      key={product.id}
                      onClick={() => handleAddToCart(product)}
                      className="product-card group border rounded-lg p-2 text-left bg-white"
                    >
                      <div className="aspect-square bg-gradient-to-br from-indigo-50 to-purple-50 rounded mb-2 flex items-center justify-center relative overflow-hidden">
                        <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-purple-500/5 opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
                        {product.imageUrl ? (
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            className="w-full h-full object-contain p-2 relative z-10"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = "none";
                              (
                                e.target as HTMLImageElement
                              ).parentElement!.innerHTML =
                                '<Package class="w-8 h-8 text-indigo-200" />';
                            }}
                          />
                        ) : (
                          <Package className="w-8 h-8 text-indigo-200" />
                        )}
                      </div>
                      <p className="text-[10px] text-gray-400 truncate">
                        {product.sku}
                      </p>
                      <p className="text-xs font-medium text-gray-800 truncate leading-tight">
                        {product.name}
                      </p>
                      <p className="text-sm font-semibold text-indigo-600 mt-1 group-hover:text-indigo-500 transition-colors">
                        {product.sellPrice.toLocaleString("vi-VN")}đ
                      </p>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                  <Package className="w-10 h-10 mb-2 text-indigo-200" />
                  <p className="text-sm">Không tìm thấy</p>
                </div>
              )}
            </div>
          </ScrollArea>

          {totalPages > 1 && (
            <div className="p-2 border-t border-gray-100 flex items-center justify-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="h-7 w-7 p-0"
              >
                <ChevronLeft className="w-3 h-3" />
              </Button>
              <span className="text-sm text-gray-600 min-w-[40px] text-center">
                {page}/{totalPages}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="h-7 w-7 p-0"
              >
                <ChevronRight className="w-3 h-3" />
              </Button>
            </div>
          )}
        </div>

        {/* Column 2: Cart (50%) */}
        <div className="w-[50%] flex flex-col border-r border-gray-200 bg-gradient-to-b from-white to-gray-50">
          {/* Cart Tabs */}
          <div className="p-2 border-b border-gray-200 bg-gradient-to-r from-gray-50 to-indigo-50/50">
            <div className="flex items-center gap-1">
              {sessions.map((session, index) => {
                const isActive = session.id === activeSessionId;
                return (
                  <div
                    key={session.id}
                    className={`relative group flex items-center transition-all duration-150 ${
                      isActive
                        ? "bg-indigo-500 text-white cart-tab-active"
                        : "bg-white text-gray-600 hover:bg-indigo-50 border border-gray-200 hover:border-indigo-200"
                    } rounded-t-lg px-3 py-1.5`}
                  >
                    <button
                      onClick={() => handleSwitchSession(session.id)}
                      className="text-sm font-medium"
                    >
                      Giỏ {index + 1} ({session.cart.length})
                    </button>
                    {sessions.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (session.cart.length > 0) {
                            setSessionToDelete(session.id);
                          } else {
                            handleDeleteSession(session.id);
                          }
                        }}
                        className="ml-2 opacity-50 hover:opacity-100 transition-opacity"
                        title="Xóa giỏ hàng"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
              <button
                onClick={handleCreateNewSession}
                className="flex items-center gap-1 px-2 py-1.5 text-sm text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 border border-transparent hover:border-indigo-200 rounded-lg transition-all ml-1"
                title="Tạo giỏ hàng mới"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Cart Header */}
          <div className="p-3 border-b border-gray-200 bg-white/80 backdrop-blur-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-indigo-500" />
                <span className="text-sm font-medium text-gray-800">
                  Giỏ hàng
                </span>
                <span className="text-xs text-gray-400">({cart.length})</span>
              </div>
              {cart.length > 0 && (
                <span className="text-lg font-semibold text-gray-900">
                  {cartTotals.total.toLocaleString("vi-VN")}đ
                </span>
              )}
            </div>
          </div>

          {/* Cart Items */}
          <ScrollArea className="flex-1 scrollbar-gray">
            {cart.length > 0 ? (
              <div className="divide-y divide-gray-100">
                {cart.map((item) => (
                  <div key={item.productId + (item.lotId || '')} className="p-3 hover:bg-indigo-50/50 transition-colors duration-150">
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-gray-900 truncate">
                              {item.productName}
                            </p>
                            <p className="text-xs text-gray-400">
                              {item.productSku} •{" "}
                              {(item.discountedPrice ?? item.price).toLocaleString(
                                "vi-VN"
                              )}
                              đ/{item.unit}
                            </p>
                            {item.lotNumber && (
                              <p className="text-xs text-indigo-600 flex items-center gap-1">
                                <Package className="w-3 h-3" />
                                Lô: {item.lotNumber}
                                {item.lotExpiryDate && (
                                  <>
                                    {" • "}
                                    {new Date(item.lotExpiryDate).toLocaleDateString('vi-VN')}
                                  </>
                                )}
                              </p>
                            )}
                          </div>
                          <button
                            onClick={() => handleRemoveFromCart(item.productId, item.lotId)}
                            className="text-gray-400 hover:text-red-500 transition-colors flex-shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between mt-2">
                          <button
                            onClick={() => {
                              setSelectedCartItem(item);
                              setIsPriceEditOpen(true);
                            }}
                            className="text-base font-semibold text-indigo-600 hover:text-indigo-700 transition-colors"
                          >
                            {(
                              (item.discountedPrice ?? item.price) * item.quantity
                            ).toLocaleString("vi-VN")}
                            đ
                          </button>

                          <div className="flex items-center gap-1 bg-gradient-to-r from-gray-50 to-indigo-50 rounded-lg p-0.5 border border-gray-200">
                            <button
                              onClick={() =>
                                handleUpdateQuantity(
                                  item.productId,
                                  item.quantity - 1,
                                  item.lotId
                                )
                              }
                              className="w-7 h-7 flex items-center justify-center bg-white rounded hover:bg-indigo-50 text-gray-700 transition-colors"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              value={item.quantity}
                              onChange={(e) => {
                                const val = Math.max(1, Number(e.target.value));
                                handleUpdateQuantity(item.productId, val, item.lotId);
                              }}
                              className="w-10 text-center text-sm font-semibold bg-transparent border-0 text-gray-800"
                              min="1"
                            />
                            <button
                              onClick={() =>
                                handleUpdateQuantity(
                                  item.productId,
                                  item.quantity + 1,
                                  item.lotId
                                )
                              }
                              className="w-7 h-7 flex items-center justify-center bg-white rounded hover:bg-indigo-50 text-gray-700 transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {item.discountedPrice && item.discountValue && (
                          <div className="mt-1">
                            <span className="text-[10px] text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                              -
                              {item.discountType === "percent"
                                ? `${item.discountValue}%`
                                : item.discountValue.toLocaleString("vi-VN") +
                                  "đ"}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-gray-400">
                <ShoppingCart className="w-12 h-12 mb-2 text-indigo-200" />
                <p className="text-sm">Giỏ hàng trống</p>
              </div>
            )}
          </ScrollArea>

          {/* Cart Footer */}
          {cart.length > 0 && (
            <div className="p-4 border-t border-gray-200 bg-gradient-to-r from-gray-50 to-indigo-50/50">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-gray-600">Tổng thanh toán</span>
                <span className="text-xl font-bold text-gray-900">
                  {cartTotals.total.toLocaleString("vi-VN")}đ
                </span>
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={handleClearCart}
                  variant="outline"
                  className="flex-1 border-gray-200 text-gray-600 hover:bg-gray-100 hover:border-gray-300 transition-all duration-150"
                >
                  <Trash2 className="w-4 h-4 mr-1" />
                  Xóa
                </Button>
                <Button
                  onClick={handleConfirmPayment}
                  disabled={isProcessing}
                  className="flex-[2] btn-indigo-gradient text-white shadow-lg hover:shadow-xl transition-all duration-150"
                >
                  {isProcessing ? "Đang xử lý..." : "Thanh toán"}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Column 3: Payment (25%) */}
        <div className="w-[25%] min-w-[260px] flex flex-col bg-gradient-to-b from-white to-gray-50">
          <div className="p-4 border-b border-gray-200 bg-white/80 backdrop-blur-sm">
            <h2 className="text-sm font-semibold text-gray-800">Thanh toán</h2>
          </div>

          <ScrollArea className="flex-1 scrollbar-gray">
            <div className="p-4 space-y-4">
              {/* Customer */}
              <div className="space-y-2 relative">
                <label className="text-xs font-medium text-indigo-600 uppercase tracking-wide">
                  Khách hàng
                </label>
                <div className="flex gap-1">
                  <div className="flex-1 relative">
                    <Input
                      placeholder="Nhập tên..."
                      value={customerName}
                      onChange={(e) => {
                        handleSetCustomerName(e.target.value);
                        searchCustomers(e.target.value);
                      }}
                      onFocus={() =>
                        customerName && searchCustomers(customerName)
                      }
                      onBlur={() =>
                        setTimeout(() => setShowCustomerDropdown(false), 200)
                      }
                      disabled={isProcessing || cart.length === 0}
                      className="h-9 text-sm input-focus-indigo transition-all duration-150"
                    />
                    {showCustomerDropdown && customerSuggestions.length > 0 && (
                      <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-indigo-200 rounded-lg shadow-lg z-10 max-h-48 overflow-y-auto">
                        {customerSuggestions.map((cust) => (
                          <button
                            key={cust.id}
                            onClick={() => {
                              handleSetCustomerName(cust.name);
                              setShowCustomerDropdown(false);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-indigo-50 flex justify-between items-center transition-colors"
                          >
                            <span className="text-gray-800">{cust.name}</span>
                            {cust.phone && (
                              <span className="text-xs text-gray-400">
                                {cust.phone}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <Button
                    type="button"
                    onClick={() => setShowCustomerModal(true)}
                    disabled={isProcessing || cart.length === 0}
                    className="h-9 px-2 border-indigo-200 text-indigo-600 hover:bg-indigo-50 hover:border-indigo-300 transition-all duration-150"
                    variant="outline"
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-indigo-600 uppercase tracking-wide">
                  Ghi chú
                </label>
                <Input
                  placeholder="Ghi chú..."
                  value={notes}
                  onChange={(e) => handleSetNotes(e.target.value)}
                  disabled={isProcessing || cart.length === 0}
                  className="h-9 text-sm input-focus-indigo transition-all duration-150"
                />
              </div>

              {/* Chiết khấu tổng đơn */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-indigo-600 uppercase tracking-wide">
                  Chiết khấu
                </label>
                <Tabs value={orderDiscountType} onValueChange={(v) => handleSetOrderDiscount(v as "percent" | "amount", 0)}>
                  <TabsList className="grid w-full grid-cols-2 h-10 bg-gray-50 border border-gray-200">
                    <TabsTrigger value="percent" className="text-sm font-semibold data-[state=active]:bg-indigo-500 data-[state=active]:text-white">Giảm %</TabsTrigger>
                    <TabsTrigger value="amount" className="text-sm font-semibold data-[state=active]:bg-indigo-500 data-[state=active]:text-white">Giảm tiền</TabsTrigger>
                  </TabsList>
                  <TabsContent value="percent" className="mt-3 space-y-2">
                    <div className="flex gap-2">
                      <div className="flex-1 bg-gradient-to-r from-gray-50 to-indigo-50 border-2 border-gray-200 rounded-lg px-3 py-2 flex items-center justify-between">
                        <Input
                          id="input-discount-percent"
                          type="number"
                          placeholder="0"
                          min="0"
                          max="100"
                          value={orderDiscountType === "percent" ? orderDiscountValue : ""}
                          onChange={(e) =>
                            handleSetOrderDiscount(
                              "percent",
                              Math.min(100, Math.max(0, Number(e.target.value)))
                            )
                          }
                          disabled={isProcessing || cart.length === 0}
                          className="h-10 text-4xl font-bold text-center border-0 bg-transparent p-0 focus-visible:ring-0 placeholder:text-gray-400"
                        />
                        <span className="text-xl font-bold text-gray-500">%</span>
                      </div>
                      {orderDiscountType === "percent" && orderDiscountValue > 0 && (
                        <Button
                          onClick={() => handleSetOrderDiscount("percent", 0)}
                          variant="outline"
                          size="icon"
                          className="h-14 w-14 border-red-200 text-red-500 hover:bg-red-50"
                        >
                          <X className="w-5 h-5" />
                        </Button>
                      )}
                    </div>
                  </TabsContent>
                  <TabsContent value="amount" className="mt-3 space-y-2">
                    <div className="flex gap-2">
                      <div className="flex-1 bg-gray-100 border-2 border-gray-300 rounded-lg px-3 py-2 flex items-center justify-between">
                        <Input
                          id="input-discount-amount"
                          type="text"
                          placeholder="0"
                          value={orderDiscountType === "amount" && orderDiscountValue > 0
                            ? orderDiscountValue.toLocaleString("vi-VN")
                            : ""}
                          onChange={(e) => {
                            const rawValue = e.target.value.replace(/\./g, "").replace(/,/g, "");
                            const numValue = Number(rawValue);
                            handleSetOrderDiscount(
                              "amount",
                              Math.min(cartTotals.subtotal, Math.max(0, isNaN(numValue) ? 0 : numValue))
                            );
                          }}
                          disabled={isProcessing || cart.length === 0}
                          className="h-10 text-4xl font-bold text-center border-0 bg-transparent p-0 focus-visible:ring-0 placeholder:text-gray-400"
                        />
                        <span className="text-xl font-bold text-gray-500">đ</span>
                      </div>
                      {orderDiscountType === "amount" && orderDiscountValue > 0 && (
                        <Button
                          onClick={() => handleSetOrderDiscount("amount", 0)}
                          variant="outline"
                          size="icon"
                          className="h-14 w-14 border-red-200 text-red-500 hover:bg-red-50"
                        >
                          <X className="w-5 h-5" />
                        </Button>
                      )}
                    </div>
                  </TabsContent>
                </Tabs>
                {cartTotals.discountAmount > 0 && (
                  <div className="flex justify-between text-sm text-green-600 font-semibold px-2 py-1 bg-green-50 rounded-lg">
                    <span>Giảm:</span>
                    <span>
                      {cartTotals.discountAmount.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                )}
              </div>

              {/* Payment Method */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Phương thức
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {paymentMethods.map((method) => {
                    const isSelected = paymentMethod === method.id;
                    return (
                      <button
                        key={method.id}
                        onClick={() =>
                          handleSetPaymentMethod(
                            method.id as typeof paymentMethod
                          )
                        }
                        disabled={isProcessing || cart.length === 0}
                        className={`p-3 rounded-lg border text-center transition-all flex items-center justify-center ${
                          isSelected
                            ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                            : "border-gray-200 hover:border-gray-300 text-gray-600"
                        }`}
                      >
                        <p className="text-base font-semibold">{method.name}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* KHÁCH PHẢI TRẢ */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-indigo-600 uppercase tracking-wide">
                  KHÁCH PHẢI TRẢ
                </label>
                <div className="bg-gradient-to-r from-gray-50 to-indigo-50 border border-gray-200 rounded-lg p-3">
                  <span className="text-2xl font-bold text-indigo-600 block text-center">
                    {cartTotals.total.toLocaleString("vi-VN")}đ
                  </span>
                </div>
              </div>

              {/* Tiền khách đưa */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                  Tiền khách đưa (F2)
                </label>
                <div className="bg-gray-100 border-2 border-gray-300 rounded-lg p-4">
                  <Input
                    id="input-paid-amount-pos"
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={formatPaidAmountDisplay(paidAmount)}
                    onChange={handlePaidAmountInputChange}
                    disabled={isProcessing || cart.length === 0}
                    className="h-auto text-7xl font-bold text-center border-0 bg-transparent p-0 focus-visible:ring-0 placeholder:text-gray-400"
                    style={{ fontSize: '1.35rem', minHeight: '42px' }}
                  />
                </div>
              </div>

              {/* Tiền thối lại khách / Tiền còn thiếu */}
              <div className="space-y-2">
                <label className={`text-xs font-medium uppercase tracking-wide ${
                  remainingDebt > 0
                    ? "text-red-600"
                    : "text-gray-500"
                }`}>
                  {remainingDebt > 0 ? "TIỀN CÒN THIẾU" : "Tiền thối lại khách"}
                </label>
                <div className={`border rounded-lg p-3 ${
                  remainingDebt > 0
                    ? "bg-red-50 border-red-300"
                    : "bg-gray-100 border-gray-300"
                }`}>
                  <span className={`text-2xl font-bold block text-center ${
                    remainingDebt > 0
                      ? "text-red-600"
                      : "text-gray-800"
                  }`}>
                    {changeAmount > 0
                      ? changeAmount.toLocaleString("vi-VN") + "đ"
                      : remainingDebt > 0
                        ? remainingDebt.toLocaleString("vi-VN") + "đ"
                        : "0đ"}
                  </span>
                </div>
              </div>

              {/* Quick Amount */}
              {cart.length > 0 && (
                <div className="space-y-2">
                  <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                    Nhanh
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[100000, 200000, 500000].map((amount) => (
                      <button
                        key={amount}
                        onClick={() => handleSetPaidAmount(amount)}
                        disabled={isProcessing}
                        className="py-1.5 px-2 border border-gray-200 rounded text-xs font-medium text-gray-600 hover:bg-gray-50"
                      >
                        {amount / 1000}k
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Print */}
          <div className="p-4 border-t border-gray-200">
            <Button
              onClick={handlePrintPreview}
              variant="outline"
              disabled={isProcessing || cart.length === 0}
              className="w-full"
            >
              <Printer className="w-4 h-4 mr-2" />
              In tạm tính
            </Button>
          </div>
        </div>
      </div>

      {/* Price Edit Dialog */}
      <PriceEditDialog
        isOpen={isPriceEditOpen}
        onOpenChange={setIsPriceEditOpen}
        item={selectedCartItem}
        onConfirm={handleUpdatePrice}
      />

      {/* Customer Modal */}
      <CustomerModal
        isOpen={showCustomerModal}
        onClose={() => setShowCustomerModal(false)}
        onSave={handleCreateCustomer}
        isSaving={isCreatingCustomer}
      />

      {/* Lot Selection Modal - Không còn cần thiết vì auto-allocate */}
      {/* Giữ lại để tương thích nếu cần sử dụng sau */}
      <LotSelectionModal
        isOpen={isLotModalOpen}
        onClose={() => {
          setIsLotModalOpen(false);
          setSelectedProductForLots(null);
          setPendingQuantity(1);
        }}
        product={selectedProductForLots}
        lots={selectedProductForLots?.lots || []}
        onConfirm={(lotId, lot) => {
          // Fallback: chỉ chọn một lô (cho single lot)
          if (selectedProductForLots) {
            addToCartWithLot(selectedProductForLots, lot, pendingQuantity);
            setSelectedProductForLots(null);
            setPendingQuantity(1);
          }
        }}
        quantity={pendingQuantity}
      />

      {/* Delete Session Confirmation Dialog */}
      <AlertDialog
        open={sessionToDelete !== null}
        onOpenChange={() => setSessionToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa giỏ hàng?</AlertDialogTitle>
            <AlertDialogDescription>
              {sessionToDelete &&
                (() => {
                  const session = sessions.find((s) => s.id === sessionToDelete);
                  const itemCount = session?.cart.length || 0;
                  return `Giỏ hàng này đang có ${itemCount} món. Bạn có chắc muốn xóa không?`;
                })()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                sessionToDelete && handleDeleteSession(sessionToDelete)
              }
              className="bg-red-600 hover:bg-red-700"
            >
              Xóa giỏ hàng
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
