import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Store, TrendingUp } from "lucide-react";
import type { StoreInfo } from "@/../../shared/schema";

interface StoreFilterProps {
  stores: StoreInfo[];
  selectedStores: string[];
  onStoreToggle: (storeId: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  storeMetrics?: {
    [storeId: string]: {
      todayRevenue: number;
      todayOrders: number;
    };
  };
}

export function StoreFilter({
  stores,
  selectedStores,
  onStoreToggle,
  onSelectAll,
  onClearAll,
  storeMetrics,
}: StoreFilterProps) {
  const allSelected = stores.length > 0 && selectedStores.length === stores.length;

  return (
    <Card>
      <CardContent className="pt-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Store className="w-5 h-5 text-teal-600" />
            <h3 className="font-semibold text-slate-800">Chọn cửa hàng</h3>
          </div>
          <div className="flex gap-2">
            {stores.length > 1 && (
              <>
                <button
                  onClick={onSelectAll}
                  className="text-xs text-teal-600 hover:text-teal-700 font-medium"
                >
                  Chọn tất cả
                </button>
                <span className="text-slate-300">|</span>
                <button
                  onClick={onClearAll}
                  className="text-xs text-slate-600 hover:text-slate-700"
                >
                  Bỏ chọn
                </button>
              </>
            )}
          </div>
        </div>

        {stores.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-4">
            Không có cửa hàng nào
          </p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {stores.map((store) => {
              const metrics = storeMetrics?.[store.id];
              const isSelected = selectedStores.includes(store.id);

              return (
                <div
                  key={store.id}
                  className={`flex items-center gap-3 p-2 rounded-lg border transition-colors ${
                    isSelected
                      ? "border-blue-300 bg-blue-50/50"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <Checkbox
                    id={`store-${store.id}`}
                    checked={isSelected}
                    onCheckedChange={() => onStoreToggle(store.id)}
                  />
                  <label
                    htmlFor={`store-${store.id}`}
                    className="flex-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm text-slate-700">
                        {store.name}
                      </span>
                      {metrics && (
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-xs">
                            <TrendingUp className="w-3 h-3 mr-1" />
                            {(metrics.todayRevenue / 1000).toLocaleString("vi-VN")}K
                          </Badge>
                          <Badge variant="secondary" className="text-xs">
                            {metrics.todayOrders} đơn
                          </Badge>
                        </div>
                      )}
                    </div>
                    {store.address && (
                      <p className="text-xs text-slate-500 mt-0.5">{store.address}</p>
                    )}
                  </label>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
