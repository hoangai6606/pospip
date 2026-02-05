import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { BarChart3, TrendingUp, TrendingDown, AlertTriangle, Package, Clock } from "lucide-react";
import type { StoreComparisonData } from "@/../../shared/schema";

interface StoreComparisonCardProps {
  comparisonData: {
    stores: StoreComparisonData[];
    averageRevenue: number;
    averageOrders: number;
    bestStore: StoreComparisonData | null;
    worstStore: StoreComparisonData | null;
  };
}

export function StoreComparisonCard({ comparisonData }: StoreComparisonCardProps) {
  const { stores, averageRevenue, averageOrders, bestStore, worstStore } = comparisonData;

  if (stores.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-teal-600" />
            So sánh cửa hàng
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-slate-500 text-center py-4">
            Không có dữ liệu để so sánh
          </p>
        </CardContent>
      </Card>
    );
  }

  const totalRevenue = stores.reduce((sum, s) => sum + s.todayRevenue, 0);
  const maxRevenue = Math.max(...stores.map(s => s.todayRevenue));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-teal-600" />
          So sánh các cửa hàng
        </CardTitle>
      </CardHeader>
      <CardContent>
        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="text-center">
            <p className="text-sm text-slate-600">Tổng doanh thu</p>
            <p className="text-xl font-bold text-slate-800">
              {(totalRevenue / 1000).toLocaleString("vi-VN")}K
            </p>
          </div>
          <div className="text-center">
            <p className="text-sm text-slate-600">Trung bình/cửa hàng</p>
            <p className="text-xl font-bold text-slate-800">
              {(averageRevenue / 1000).toLocaleString("vi-VN")}K
            </p>
          </div>
          <div className="text-center">
            <p className="text-sm text-slate-600">Số cửa hàng</p>
            <p className="text-xl font-bold text-slate-800">{stores.length}</p>
          </div>
        </div>

        {/* Revenue Bars */}
        <div className="mb-6">
          <h4 className="text-sm font-semibold text-slate-700 mb-3">Doanh thu hôm nay</h4>
          <div className="space-y-2">
            {stores.map((store) => {
              const percentage = maxRevenue > 0 ? (store.todayRevenue / maxRevenue) * 100 : 0;
              const vsAverage = store.vsAverageRevenue;

              return (
                <div key={store.storeId} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700">{store.storeName}</span>
                    <span className="text-slate-600">
                      {(store.todayRevenue / 1000).toLocaleString("vi-VN")}K
                    </span>
                  </div>
                  <div className="relative">
                    <Progress value={percentage} className="h-3" />
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-xs text-slate-500">
                        {percentage.toFixed(0)}% của cao nhất
                      </span>
                      <span
                        className={`text-xs font-medium flex items-center gap-1 ${
                          vsAverage >= 0 ? "text-green-600" : "text-red-600"
                        }`}
                      >
                        {vsAverage >= 0 ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        {vsAverage >= 0 ? "+" : ""}
                        {vsAverage.toFixed(0)}% vs TB
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Store Metrics Table */}
        <div>
          <h4 className="text-sm font-semibold text-slate-700 mb-3">Chỉ số theo cửa hàng</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2 font-medium text-slate-600">Cửa hàng</th>
                  <th className="text-center py-2 font-medium text-slate-600">Doanh thu</th>
                  <th className="text-center py-2 font-medium text-slate-600">Đơn hàng</th>
                  <th className="text-center py-2 font-medium text-slate-600">
                    <AlertTriangle className="w-4 h-4 inline" /> Sắp hết
                  </th>
                  <th className="text-center py-2 font-medium text-slate-600">
                    <Clock className="w-4 h-4 inline" /> Hết hạn
                  </th>
                  <th className="text-center py-2 font-medium text-slate-600">
                    <AlertTriangle className="w-4 h-4 inline" /> Khẩn cấp
                  </th>
                </tr>
              </thead>
              <tbody>
                {stores.map((store) => (
                  <tr key={store.storeId} className="border-b border-slate-100">
                    <td className="py-2 font-medium">{store.storeName}</td>
                    <td className="text-center">
                      {(store.todayRevenue / 1000).toLocaleString("vi-VN")}K
                    </td>
                    <td className="text-center">{store.todayOrders}</td>
                    <td className="text-center">
                      <Badge
                        variant={store.lowStockCount > 0 ? "destructive" : "secondary"}
                        className="text-xs"
                      >
                        {store.lowStockCount}
                      </Badge>
                    </td>
                    <td className="text-center">
                      <Badge
                        variant={store.expiringSoonCount > 0 ? "destructive" : "secondary"}
                        className="text-xs"
                      >
                        {store.expiringSoonCount}
                      </Badge>
                    </td>
                    <td className="text-center">
                      <Badge
                        variant={store.urgentActions > 0 ? "destructive" : "secondary"}
                        className="text-xs"
                      >
                        {store.urgentActions}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Insights */}
        {(bestStore || worstStore) && (
          <div className="mt-4 p-3 bg-blue-50 rounded-lg">
            <p className="text-sm font-medium text-blue-900 mb-1">Insights</p>
            {bestStore && (
              <p className="text-xs text-teal-700">
                <span className="font-semibold">{bestStore.storeName}</span> có doanh thu cao nhất
                ({(bestStore.todayRevenue / 1000).toLocaleString("vi-VN")}K)
              </p>
            )}
            {worstStore && worstStore.storeId !== bestStore?.storeId && (
              <p className="text-xs text-teal-700 mt-1">
                <span className="font-semibold">{worstStore.storeName}</span> cần hỗ trợ
                ({worstStore.urgentActions} hành động khẩn cấp)
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
