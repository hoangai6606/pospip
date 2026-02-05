import { useState } from "react";
import { ActionCard } from "./ActionCard";
import type { ActionRecommendation } from "@/../../shared/schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Target, AlertTriangle, AlertCircle, Info } from "lucide-react";

interface ActionQueueProps {
  actions: ActionRecommendation[];
  total: number;
  urgent: number;
  high: number;
  onActionComplete?: () => void;
}

export function ActionQueue({ actions, total, urgent, high, onActionComplete }: ActionQueueProps) {
  const [filter, setFilter] = useState<"all" | "urgent" | "high" | "medium" | "low">("all");

  const filteredActions = actions.filter((action) => {
    if (filter === "all") return true;
    return action.priority === filter;
  });

  const getPriorityIcon = (priority: string) => {
    switch (priority) {
      case "urgent":
        return <AlertTriangle className="w-4 h-4 text-red-600" />;
      case "high":
        return <AlertCircle className="w-4 h-4 text-orange-600" />;
      default:
        return <Info className="w-4 h-4 text-teal-600" />;
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Target className="w-6 h-6 text-teal-600" />
            Hôm nay cần làm gì?
          </CardTitle>
          <Badge variant="secondary" className="text-sm">
            {total} hành động
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        {actions.length === 0 ? (
          <div className="text-center py-8">
            <Target className="w-12 h-12 text-green-500 mx-auto mb-3" />
            <p className="text-slate-600">Không có hành động nào!</p>
            <p className="text-sm text-slate-500 mt-1">Tất cả đang ổn định.</p>
          </div>
        ) : (
          <>
            {/* Priority Summary */}
            <div className="flex gap-2 mb-4 flex-wrap">
              <button
                onClick={() => setFilter("all")}
                className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                  filter === "all"
                    ? "bg-teal-500 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Tất cả ({total})
              </button>
              {urgent > 0 && (
                <button
                  onClick={() => setFilter("urgent")}
                  className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                    filter === "urgent"
                      ? "bg-red-600 text-white"
                      : "bg-red-100 text-red-700 hover:bg-red-200"
                  }`}
                >
                  <AlertTriangle className="w-3 h-3 inline mr-1" />
                  Khẩn cấp ({urgent})
                </button>
              )}
              {high > 0 && (
                <button
                  onClick={() => setFilter("high")}
                  className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
                    filter === "high"
                      ? "bg-orange-600 text-white"
                      : "bg-orange-100 text-orange-700 hover:bg-orange-200"
                  }`}
                >
                  <AlertCircle className="w-3 h-3 inline mr-1" />
                  Cao ({high})
                </button>
              )}
            </div>

            {/* Actions List */}
            <div className="space-y-3">
              {filteredActions.length === 0 ? (
                <p className="text-center text-slate-500 py-4">
                  Không có hành động nào trong danh mục này.
                </p>
              ) : (
                filteredActions.map((action) => (
                  <ActionCard
                    key={action.id}
                    action={action}
                    onComplete={onActionComplete}
                    onDismiss={onActionComplete}
                  />
                ))
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
