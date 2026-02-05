import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Store,
  TrendingUp,
  ShoppingCart,
  CheckCircle2,
  XCircle,
  BarChart3,
} from "lucide-react";
import type { Campaign } from "@/../../shared/schema";

interface StorePerformance {
  storeId: string;
  storeName: string;
  included: boolean;
  revenue: number;
  orders: number;
  avgOrderValue: number;
}

interface StoreBreakdownData {
  campaignId: string;
  campaignName: string;
  scope: string;
  period: {
    startDate: string;
    endDate: string;
  };
  stores: StorePerformance[];
  totals: {
    includedRevenue: number;
    includedOrders: number;
    totalRevenue: number;
    totalOrders: number;
  };
  target: {
    revenue: number | null;
    orders: number | null;
  };
}

interface CampaignStoreComparisonProps {
  open: boolean;
  onClose: () => void;
  campaign: Campaign | null;
}

export function CampaignStoreComparison({
  open,
  onClose,
  campaign,
}: CampaignStoreComparisonProps) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<StoreBreakdownData | null>(null);

  useEffect(() => {
    if (campaign && open) {
      fetchStoreBreakdown();
    }
  }, [campaign, open]);

  const fetchStoreBreakdown = async () => {
    if (!campaign) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/strategy/campaigns/${campaign.id}/stores`, {
        credentials: "include",
      });
      if (response.ok) {
        const result = await response.json();
        setData(result);
      }
    } catch (error) {
      console.error("Failed to fetch store breakdown:", error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    if (amount >= 1000000) return `${(amount / 1000000).toFixed(1)}M`;
    if (amount >= 1000) return `${(amount / 1000).toFixed(0)}K`;
    return amount.toLocaleString("vi-VN");
  };

  const getScopeLabel = (scope: string) => {
    switch (scope) {
      case "all_stores":
        return "Tất cả cửa hàng";
      case "specific_store":
        return "1 cửa hàng";
      case "selected_stores":
        return "Một số cửa hàng";
      default:
        return scope;
    }
  };

  const getScopeBadgeColor = (scope: string) => {
    switch (scope) {
      case "all_stores":
        return "bg-purple-100 text-purple-700";
      case "specific_store":
        return "bg-blue-100 text-teal-700";
      case "selected_stores":
        return "bg-teal-100 text-teal-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  if (!campaign) return null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-teal-600" />
            So sánh hiệu suất theo cửa hàng
          </DialogTitle>
          <DialogDescription>
            Chiến dịch: <span className="font-semibold">{campaign.name}</span>
            {data && (
              <Badge className={`ml-2 ${getScopeBadgeColor(data.scope)}`}>
                {getScopeLabel(data.scope)}
              </Badge>
            )}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-500"></div>
          </div>
        ) : data ? (
          <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 text-sm text-slate-600 mb-1">
                    <TrendingUp className="w-4 h-4 text-green-600" />
                    Doanh thu (Scope)
                  </div>
                  <p className="text-2xl font-bold text-green-600">
                    {formatCurrency(data.totals.includedRevenue)}
                  </p>
                  {data.target.revenue && (
                    <p className="text-xs text-slate-500">
                      / {formatCurrency(data.target.revenue)} ({Math.round((data.totals.includedRevenue / data.target.revenue) * 100)}%)
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 text-sm text-slate-600 mb-1">
                    <ShoppingCart className="w-4 h-4 text-teal-600" />
                    Đơn hàng (Scope)
                  </div>
                  <p className="text-2xl font-bold text-teal-600">
                    {data.totals.includedOrders}
                  </p>
                  {data.target.orders && (
                    <p className="text-xs text-slate-500">
                      / {data.target.orders} ({Math.round((data.totals.includedOrders / data.target.orders) * 100)}%)
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 text-sm text-slate-600 mb-1">
                    <TrendingUp className="w-4 h-4 text-slate-600" />
                    Doanh thu (Toàn bộ)
                  </div>
                  <p className="text-2xl font-bold">
                    {formatCurrency(data.totals.totalRevenue)}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 text-sm text-slate-600 mb-1">
                    <Store className="w-4 h-4 text-slate-600" />
                    Cửa hàng
                  </div>
                  <p className="text-2xl font-bold">
                    {data.stores.filter(s => s.included).length} / {data.stores.length}
                  </p>
                  <p className="text-xs text-slate-500">trong scope</p>
                </CardContent>
              </Card>
            </div>

            {/* Progress Bar */}
            {data.target.revenue && (
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">Tiến độ doanh thu</span>
                    <span className="text-sm font-bold">
                      {Math.round((data.totals.includedRevenue / data.target.revenue) * 100)}%
                    </span>
                  </div>
                  <Progress 
                    value={Math.min(100, (data.totals.includedRevenue / data.target.revenue) * 100)} 
                    className="h-3"
                  />
                </CardContent>
              </Card>
            )}

            {/* Store Table */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Chi tiết theo cửa hàng</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Cửa hàng</TableHead>
                      <TableHead className="text-center">Trong scope</TableHead>
                      <TableHead className="text-right">Doanh thu</TableHead>
                      <TableHead className="text-right">Đơn hàng</TableHead>
                      <TableHead className="text-right">TB/đơn</TableHead>
                      <TableHead className="text-right">% Doanh thu</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.stores.map((store) => {
                      const revenuePercent = data.totals.totalRevenue > 0
                        ? (store.revenue / data.totals.totalRevenue) * 100
                        : 0;

                      return (
                        <TableRow
                          key={store.storeId}
                          className={store.included ? "" : "opacity-50"}
                        >
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-2">
                              <Store className="w-4 h-4 text-slate-400" />
                              {store.storeName}
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            {store.included ? (
                              <CheckCircle2 className="w-5 h-5 text-green-600 mx-auto" />
                            ) : (
                              <XCircle className="w-5 h-5 text-slate-300 mx-auto" />
                            )}
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {formatCurrency(store.revenue)}
                          </TableCell>
                          <TableCell className="text-right">
                            {store.orders}
                          </TableCell>
                          <TableCell className="text-right text-slate-600">
                            {formatCurrency(store.avgOrderValue)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              <div className="w-16 h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-blue-500 rounded-full"
                                  style={{ width: `${revenuePercent}%` }}
                                />
                              </div>
                              <span className="text-sm text-slate-600 w-12 text-right">
                                {revenuePercent.toFixed(1)}%
                              </span>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="text-center py-8 text-slate-500">
            Không có dữ liệu
          </div>
        )}

        <div className="flex justify-end pt-4">
          <Button variant="outline" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
