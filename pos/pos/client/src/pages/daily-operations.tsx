import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { ACTION_PRIORITY_LABELS, ACTION_TYPE_LABELS, type StoreInfo, type MultiStoreSummary } from "@/../../shared/schema";
import { ActionCard } from "@/components/ActionCard";
import { ActionQueue } from "@/components/ActionQueue";
import { StoreFilter } from "@/components/StoreFilter";
import { StoreComparisonCard } from "@/components/StoreComparisonCard";
import {
  Target,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  CheckCircle2,
  Package,
  Clock,
  RefreshCw,
  Store,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface DailySummary {
  metrics: {
    todayRevenue: number;
    yesterdayRevenue: number;
    todayOrders: number;
    todayConversionRate: number;
    activeProducts: number;
    lowStockCount: number;
    expiringSoonCount: number;
  };
  actions: {
    total: number;
    urgent: number;
    high: number;
    medium: number;
    low: number;
    items: any[];
  };
  status: {
    revenue: {
      today: number;
      yesterday: number;
      growth: number;
      status: "good" | "neutral" | "bad";
    };
    inventory: {
      lowStock: number;
      expiring: number;
      status: "good" | "neutral" | "bad";
    };
  };
}

export default function DailyOperations() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Multi-store state
  const [stores, setStores] = useState<StoreInfo[]>([]);
  const [selectedStores, setSelectedStores] = useState<string[]>([]);
  const [comparisonData, setComparisonData] = useState<MultiStoreSummary | null>(null);
  const [showStoreView, setShowStoreView] = useState(false);
  const [storeMetrics, setStoreMetrics] = useState<{
    [storeId: string]: { todayRevenue: number; todayOrders: number };
  }>({});

  const fetchSummary = async () => {
    try {
      const response = await fetch("/api/strategy/daily-summary", {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setSummary(data);
      }
    } catch (error) {
      console.error("Failed to fetch daily summary:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchStores = async () => {
    try {
      const response = await fetch("/api/strategy/stores", {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setStores(data.stores || []);
        // Select all stores by default
        setSelectedStores((data.stores || []).map((s: StoreInfo) => s.id));

        // Show store view if there are multiple stores
        if ((data.stores || []).length > 1) {
          setShowStoreView(true);
        }
      }
    } catch (error) {
      console.error("Failed to fetch stores:", error);
    }
  };

  const fetchComparison = async () => {
    try {
      const response = await fetch("/api/strategy/stores/comparison", {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setComparisonData(data);

        // Build store metrics for display
        const metrics: { [storeId: string]: { todayRevenue: number; todayOrders: number } } = {};
        data.stores?.forEach((store: any) => {
          metrics[store.storeId] = {
            todayRevenue: store.todayRevenue,
            todayOrders: store.todayOrders,
          };
        });
        setStoreMetrics(metrics);
      }
    } catch (error) {
      console.error("Failed to fetch store comparison:", error);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchSummary(), fetchComparison()]);
  };

  const handleGenerateActions = async () => {
    try {
      setRefreshing(true);

      // For multi-store, generate for all stores
      if (stores.length > 1) {
        await fetch("/api/strategy/stores/actions/generate-all", {
          method: "POST",
          credentials: "include",
        });
      } else {
        await fetch("/api/strategy/actions/generate", {
          credentials: "include",
        });
      }

      await fetchSummary();
    } catch (error) {
      console.error("Failed to generate actions:", error);
    } finally {
      setRefreshing(false);
    }
  };

  const handleStoreToggle = (storeId: string) => {
    setSelectedStores((prev) =>
      prev.includes(storeId)
        ? prev.filter((id) => id !== storeId)
        : [...prev, storeId]
    );
  };

  const handleSelectAllStores = () => {
    setSelectedStores(stores.map((s) => s.id));
  };

  const handleClearAllStores = () => {
    setSelectedStores([]);
  };

  useEffect(() => {
    fetchSummary();
    fetchStores();
    fetchComparison();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-500 mx-auto mb-4"></div>
          <p className="text-slate-600">Đang tải dữ liệu...</p>
        </div>
      </div>
    );
  }

  const today = new Date();
  const dateStr = today.toLocaleDateString("vi-VN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const isMultiStore = stores.length > 1;

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Target className="w-7 h-7 text-teal-600" />
            Chiến lược kinh doanh
          </h1>
          <p className="text-slate-600 mt-1">{dateStr}</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={handleGenerateActions}
            disabled={refreshing}
            className="flex items-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            Tạo hành động
          </Button>
          <Button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            Làm mới
          </Button>
        </div>
      </div>

      {summary && (
        <Tabs defaultValue="overview" className="space-y-6">
          {/* Tab Navigation */}
          <TabsList className="grid w-full grid-cols-3 lg:w-[400px]">
            <TabsTrigger value="overview" className="flex items-center gap-2">
              <Target className="w-4 h-4" />
              Tổng quan
            </TabsTrigger>
            {isMultiStore && (
              <TabsTrigger value="stores" className="flex items-center gap-2">
                <Store className="w-4 h-4" />
                Cửa hàng
              </TabsTrigger>
            )}
            <TabsTrigger value="actions" className="flex items-center gap-2">
              <Layers className="w-4 h-4" />
              Hành động ({summary.actions.total})
            </TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-6">
            {/* Today's Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Revenue Card */}
              <Card className={summary.status.revenue.status === "good" ? "border-green-200 bg-green-50/50" :
                             summary.status.revenue.status === "bad" ? "border-red-200 bg-red-50/50" : ""}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4" />
                    Doanh thu hôm nay
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {(summary.metrics.todayRevenue / 1000).toLocaleString("vi-VN")}K
                  </div>
                  <div className="flex items-center gap-1 mt-1 text-sm">
                    {summary.status.revenue.growth >= 0 ? (
                      <TrendingUp className="w-4 h-4 text-green-600" />
                    ) : (
                      <TrendingDown className="w-4 h-4 text-red-600" />
                    )}
                    <span className={summary.status.revenue.growth >= 0 ? "text-green-600" : "text-red-600"}>
                      {summary.status.revenue.growth >= 0 ? "+" : ""}
                      {summary.status.revenue.growth.toFixed(1)}%
                    </span>
                    <span className="text-slate-500">vs hôm qua</span>
                  </div>
                </CardContent>
              </Card>

              {/* Orders Card */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600 flex items-center gap-2">
                    <Package className="w-4 h-4" />
                    Đơn hàng
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{summary.metrics.todayOrders}</div>
                  <div className="text-sm text-slate-500 mt-1">
                    Conversion: {summary.metrics.todayConversionRate.toFixed(1)}%
                  </div>
                </CardContent>
              </Card>

              {/* Low Stock Card */}
              <Card className={summary.status.inventory.status === "bad" ? "border-orange-200 bg-orange-50/50" : ""}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" />
                    Sắp hết hàng
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{summary.metrics.lowStockCount}</div>
                  <div className="text-sm text-slate-500 mt-1">
                    Sản phẩm cần nhập thêm
                  </div>
                </CardContent>
              </Card>

              {/* Expiring Card */}
              <Card className={summary.metrics.expiringSoonCount > 0 ? "border-orange-200 bg-orange-50/50" : ""}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600 flex items-center gap-2">
                    <Clock className="w-4 h-4" />
                    Sắp hết hạn
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{summary.metrics.expiringSoonCount}</div>
                  <div className="text-sm text-slate-500 mt-1">
                    Sản phẩm hết hạn trong 30 ngày
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Action Queue */}
            <div>
              <ActionQueue
                actions={summary.actions.items}
                total={summary.actions.total}
                urgent={summary.actions.urgent}
                high={summary.actions.high}
                onActionComplete={fetchSummary}
              />
            </div>

            {/* Status Summary */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Revenue Status */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Tình trạng doanh thu</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-600">Hôm qua</span>
                      <span className="font-medium">
                        {(summary.status.revenue.yesterday / 1000).toLocaleString("vi-VN")}K
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-600">Hôm nay</span>
                      <span className="font-medium">
                        {(summary.status.revenue.today / 1000).toLocaleString("vi-VN")}K
                      </span>
                    </div>
                    <div className="pt-2 border-t">
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-sm text-slate-600">Tiến độ</span>
                        <span className={`text-sm font-medium ${
                          summary.status.revenue.status === "good" ? "text-green-600" :
                          summary.status.revenue.status === "bad" ? "text-red-600" : "text-yellow-600"
                        }`}>
                          {summary.status.revenue.status === "good" ? "Tốt" :
                           summary.status.revenue.status === "bad" ? "Cần cải thiện" : "Ổn định"}
                        </span>
                      </div>
                      <Progress
                        value={summary.status.revenue.status === "good" ? 80 :
                               summary.status.revenue.status === "bad" ? 30 : 50}
                        className="h-2"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Inventory Status */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Tình trạng tồn kho</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-600 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-orange-500" />
                        Sắp hết hàng
                      </span>
                      <Badge variant={summary.metrics.lowStockCount === 0 ? "secondary" : "destructive"}>
                        {summary.metrics.lowStockCount} sản phẩm
                      </Badge>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-600 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-red-500" />
                        Sắp hết hạn
                      </span>
                      <Badge variant={summary.metrics.expiringSoonCount === 0 ? "secondary" : "destructive"}>
                        {summary.metrics.expiringSoonCount} sản phẩm
                      </Badge>
                    </div>
                    <div className="pt-2 border-t">
                      <div className="flex items-center gap-2 text-sm">
                        {summary.status.inventory.status === "good" ? (
                          <CheckCircle2 className="w-5 h-5 text-green-600" />
                        ) : summary.status.inventory.status === "neutral" ? (
                          <Minus className="w-5 h-5 text-yellow-600" />
                        ) : (
                          <AlertTriangle className="w-5 h-5 text-red-600" />
                        )}
                        <span className="text-slate-600">
                          {summary.status.inventory.status === "good" ? "Tồn kho ổn định" :
                           summary.status.inventory.status === "neutral" ? "Cần chú ý một số sản phẩm" :
                           "Nhiều vấn đề cần xử lý"}
                        </span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Stores Tab (Multi-store) */}
          {isMultiStore && (
            <TabsContent value="stores" className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Store Filter */}
                <div className="lg:col-span-1">
                  <StoreFilter
                    stores={stores}
                    selectedStores={selectedStores}
                    onStoreToggle={handleStoreToggle}
                    onSelectAll={handleSelectAllStores}
                    onClearAll={handleClearAllStores}
                    storeMetrics={storeMetrics}
                  />
                </div>

                {/* Store Comparison */}
                <div className="lg:col-span-2">
                  {comparisonData && <StoreComparisonCard comparisonData={comparisonData} />}
                </div>
              </div>
            </TabsContent>
          )}

          {/* Actions Tab */}
          <TabsContent value="actions" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-800">Tất cả hành động</h2>
              <Badge variant="secondary">{summary.actions.total} hành động</Badge>
            </div>
            <div className="space-y-3">
              {summary.actions.items.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center">
                    <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto mb-3" />
                    <p className="text-slate-600">Không có hành động nào!</p>
                    <p className="text-sm text-slate-500 mt-1">Tất cả đang ổn định.</p>
                  </CardContent>
                </Card>
              ) : (
                summary.actions.items.map((action) => (
                  <ActionCard
                    key={action.id}
                    action={action}
                    onComplete={fetchSummary}
                    onDismiss={fetchSummary}
                  />
                ))
              )}
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
