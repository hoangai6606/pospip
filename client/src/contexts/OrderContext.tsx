import { createContext, useContext } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/contexts/AuthContext";

export interface CartItem {
  productId: string;
  productName: string;
  productSku: string;
  price: number;
  originalPrice?: number;
  quantity: number;
  unit: string;
  discountedPrice?: number;
  discountType?: "percent" | "amount";
  discountValue?: number;
}

export interface Order {
  orderId: string;
  customerName: string;
  paymentMethod: "cash" | "card" | "transfer" | "debt";
  items: CartItem[];
  subtotal: number;
  total: number;
  discountAmount?: number;
  orderDiscountType?: "percent" | "amount";
  orderDiscountValue?: number;
  paidAmount?: number;
  notes?: string;
  status?: string;
  source?: "POS" | "Shopee" | "Website" | "Other";
  createdById?: string;
  createdByName?: string;
  timestamp: Date;
}

interface OrderContextType {
  orders: Order[];
  isLoading: boolean;
  error: Error | null;  // Expose error so components can display error UI
  addOrder: (order: Omit<Order, "orderId">) => Promise<string>;
  getOrderById: (orderId: string) => Order | undefined;
  deleteOrder: (orderId: string) => Promise<void>;
  returnOrder: (orderId: string) => Promise<void>;
}

// Type for order item returned from API
interface ApiOrderItem {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  price: number;
  originalPrice: number | null;
  quantity: number;
  subtotal: number;
  unit: string;
  productSku: string | null;
}

const OrderContext = createContext<OrderContextType | undefined>(undefined);

// Helper to format API response to Order interface
function formatOrder(order: any): Order {
  return {
    orderId: order.orderId,
    customerName: order.customerName,
    paymentMethod: order.paymentMethod,
    items: order.items || [],
    subtotal: order.subtotal,
    total: order.total,
    discountAmount: order.discountAmount,
    orderDiscountType: order.orderDiscountType || "percent",
    orderDiscountValue: order.orderDiscountValue || 0,
    paidAmount: order.paidAmount,
    notes: order.notes,
    status: order.status,
    source: order.source || "POS",
    createdById: order.createdById,
    createdByName: order.createdByName,
    timestamp: new Date(order.timestamp),
  };
}

export function OrderProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  // Get authentication state from AuthContext to prevent race conditions
  const { user, isAuthenticated } = useAuth();

  // PERFORMANCE: Use React Query for automatic caching and refetching
  // This replaces the manual useEffect + useState pattern
  const { data: ordersData = [], isLoading, error } = useQuery({
    queryKey: ["/api/orders"],
    queryFn: async () => {
      try {
        const res = await apiRequest("GET", "/api/orders");
        if (!res.ok) {
          const errorData = await res.json().catch(() => ({ error: "Unknown error" }));
          throw new Error(errorData.error || `Failed to fetch orders: ${res.status}`);
        }
        const data = await res.json();
        console.log("[OrderContext] Fetched orders:", data.orders?.length || 0);
        return (data.orders || []).map(formatOrder);
      } catch (err) {
        console.error("[OrderContext] Failed to fetch orders:", err);
        throw err; // Throw error for React Query to handle and retry
      }
    },
    enabled: !!user && isAuthenticated, // Only fetch when authenticated to prevent race conditions
    staleTime: 10000, // Cache for 10 seconds (orders change frequently in POS)
    gcTime: 30000, // Keep in cache for 30 seconds
    refetchOnWindowFocus: false, // Don't refetch on window focus
    refetchOnMount: "always", // Always refetch on mount to get fresh data
    retry: (failureCount, error: any) => {
      // Don't retry on authentication errors (401/403) - these won't be fixed by retrying
      if (error?.message?.includes("401") || error?.message?.includes("403")) {
        return false;
      }
      // Retry up to 2 times for other errors
      return failureCount < 2;
    },
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 10000), // Exponential backoff, max 10s
  });

  const orders = error ? [] : ordersData;

  // PERFORMANCE: Use useMutation for addOrder with automatic cache invalidation
  const addOrderMutation = useMutation({
    mutationFn: async (orderData: Omit<Order, "orderId">) => {
      console.log("Creating order with data:", orderData);

      const res = await apiRequest("POST", "/api/orders", {
        customerName: orderData.customerName,
        paymentMethod: orderData.paymentMethod,
        items: orderData.items,
        subtotal: orderData.subtotal,
        discountAmount: orderData.discountAmount,
        orderDiscountType: orderData.orderDiscountType,
        orderDiscountValue: orderData.orderDiscountValue,
        tax: 0,
        total: orderData.total,
        paidAmount: orderData.paidAmount ?? orderData.total,
      });

      const data = await res.json();

      // Check if server returned an error (e.g., out of stock)
      if (!res.ok) {
        if (data.outOfStockItems && data.outOfStockItems.length > 0) {
          const stockErrors = data.outOfStockItems
            .map((item: any) => `${item.productName} (có ${item.available}, cần ${item.requested})`)
            .join(", ");
          throw new Error(`Không đủ hàng: ${stockErrors}`);
        }
        throw new Error(data.message || "Lỗi tạo đơn hàng");
      }

      return data.orderId || `Pospip${Date.now()}`;
    },
    onSuccess: (orderId) => {
      // Invalidate orders query to refetch with new order
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      // Also refresh products to update stock display
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      console.log("Order created successfully with ID:", orderId);
    },
  });

  const addOrder = (orderData: Omit<Order, "orderId">) => addOrderMutation.mutateAsync(orderData);

  const getOrderById = (orderId: string) => {
    return orders.find((order) => order.orderId === orderId);
  };

  // PERFORMANCE: Use useMutation for deleteOrder
  const deleteOrderMutation = useMutation({
    mutationFn: async (orderId: string): Promise<void> => {
      await apiRequest("DELETE", `/api/orders/${orderId}`);
    },
    onMutate: (orderId) => {
      // Optimistic update: remove order from cache immediately
      queryClient.setQueryData(["/api/orders"], (old: Order[] = []) =>
        old.filter((order) => order.orderId !== orderId)
      );
    },
    onSuccess: () => {
      // Refetch to ensure consistency
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
    },
  });

  const deleteOrder = (orderId: string) => deleteOrderMutation.mutateAsync(orderId);

  // PERFORMANCE: Use useMutation for returnOrder
  const returnOrderMutation = useMutation({
    mutationFn: async (orderId: string): Promise<void> => {
      console.log('[returnOrder] Starting return for order:', orderId);
      const res = await apiRequest("POST", `/api/orders/${orderId}/return`);

      if (!res.ok) {
        const data = await res.json();
        console.error('[returnOrder] API error:', data);
        throw new Error(data.message || "Lỗi trả hàng");
      }
    },
    onMutate: (orderId) => {
      // Optimistic update: remove order from cache immediately
      queryClient.setQueryData(["/api/orders"], (old: Order[] = []) =>
        old.filter((o) => o.orderId !== orderId)
      );
    },
    onSuccess: () => {
      // Invalidate cache to refresh products (stock changed)
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
    },
  });

  const returnOrder = (orderId: string) => returnOrderMutation.mutateAsync(orderId);

  return (
    <OrderContext.Provider
      value={{
        orders,
        isLoading,
        error: error || null,  // Expose error to consumers
        addOrder,
        getOrderById,
        deleteOrder,
        returnOrder,
      }}
    >
      {children}
    </OrderContext.Provider>
  );
}

export function useOrders() {
  const context = useContext(OrderContext);
  if (!context) {
    throw new Error("useOrders must be used within OrderProvider");
  }
  return context;
}
