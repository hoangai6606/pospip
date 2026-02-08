import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  History,
  CheckCircle2,
  XCircle,
  AlertCircle,
  HelpCircle,
  Filter,
  RefreshCw,
  Clock,
  Target,
  TrendingUp,
} from "lucide-react";

interface HistoryItem {
  id: string;
  campaignId: string | null;
  campaignName: string | null;
  actionTaken: string;
  actionType: string;
  outcome: string;
  effectivenessScore: number | null;
  lessonsLearned: string | null;
  actionTimestamp: string;
  resultTimestamp: string | null;
  contextBefore: any;
  contextAfter: any;
}

interface StrategyHistoryViewerProps {
  campaignId?: string;
  limit?: number;
}

const OUTCOME_CONFIG = {
  success: {
    label: "Thành công",
    icon: CheckCircle2,
    color: "bg-green-100 text-green-700 border-green-200",
  },
  partial: {
    label: "Một phần",
    icon: AlertCircle,
    color: "bg-yellow-100 text-yellow-700 border-yellow-200",
  },
  failure: {
    label: "Thất bại",
    icon: XCircle,
    color: "bg-red-100 text-red-700 border-red-200",
  },
  unknown: {
    label: "Chưa đánh giá",
    icon: HelpCircle,
    color: "bg-gray-100 text-gray-700 border-gray-200",
  },
};

const ACTION_TYPE_LABELS: Record<string, string> = {
  inventory: "Tồn kho",
  pricing: "Định giá",
  marketing: "Marketing",
  promotion: "Khuyến mãi",
  strategic: "Chiến lược",
};

export function StrategyHistoryViewer({ campaignId, limit = 20 }: StrategyHistoryViewerProps) {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterOutcome, setFilterOutcome] = useState<string>("all");
  const [filterActionType, setFilterActionType] = useState<string>("all");

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (campaignId) params.append("campaignId", campaignId);
      if (filterOutcome !== "all") params.append("outcome", filterOutcome);
      if (filterActionType !== "all") params.append("actionType", filterActionType);
      params.append("limit", limit.toString());

      const response = await fetch(`/api/strategy/history?${params}`, {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setHistory(data.history || []);
      }
    } catch (error) {
      console.error("Failed to fetch strategy history:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [campaignId, filterOutcome, filterActionType]);

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <History className="w-5 h-5 text-teal-600" />
            Lịch sử chiến lược
          </CardTitle>
          <Button variant="outline" size="sm" onClick={fetchHistory}>
            <RefreshCw className="w-4 h-4 mr-2" />
            Làm mới
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Filters */}
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-500" />
            <span className="text-sm text-slate-600">Lọc:</span>
          </div>
          <Select value={filterOutcome} onValueChange={setFilterOutcome}>
            <SelectTrigger className="w-[150px]">
              <SelectValue placeholder="Kết quả" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả kết quả</SelectItem>
              <SelectItem value="success">Thành công</SelectItem>
              <SelectItem value="partial">Một phần</SelectItem>
              <SelectItem value="failure">Thất bại</SelectItem>
              <SelectItem value="unknown">Chưa đánh giá</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filterActionType} onValueChange={setFilterActionType}>
            <SelectTrigger className="w-[150px]">
              <SelectValue placeholder="Loại action" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả loại</SelectItem>
              <SelectItem value="inventory">Tồn kho</SelectItem>
              <SelectItem value="pricing">Định giá</SelectItem>
              <SelectItem value="marketing">Marketing</SelectItem>
              <SelectItem value="promotion">Khuyến mãi</SelectItem>
              <SelectItem value="strategic">Chiến lược</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Timeline */}
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-500"></div>
          </div>
        ) : history.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <History className="w-12 h-12 mx-auto mb-3 text-slate-300" />
            <p>Chưa có lịch sử chiến lược nào</p>
          </div>
        ) : (
          <div className="space-y-4">
            {history.map((item, index) => {
              const outcomeConfig = OUTCOME_CONFIG[item.outcome as keyof typeof OUTCOME_CONFIG] || OUTCOME_CONFIG.unknown;
              const OutcomeIcon = outcomeConfig.icon;

              return (
                <div key={item.id} className="relative pl-6 pb-4 border-l-2 border-slate-200 last:border-l-0">
                  {/* Timeline dot */}
                  <div className={`absolute left-0 top-0 -translate-x-1/2 w-4 h-4 rounded-full ${
                    item.outcome === "success" ? "bg-green-500" :
                    item.outcome === "failure" ? "bg-red-500" :
                    item.outcome === "partial" ? "bg-yellow-500" :
                    "bg-gray-400"
                  }`}></div>

                  <div className="bg-white border rounded-lg p-4 ml-2 shadow-sm hover:shadow-md transition-shadow">
                    {/* Header */}
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <h4 className="font-medium text-slate-800">{item.actionTaken}</h4>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <Badge variant="outline" className="text-xs">
                            {ACTION_TYPE_LABELS[item.actionType] || item.actionType}
                          </Badge>
                          {item.campaignName && (
                            <Badge variant="outline" className="text-xs bg-blue-50">
                              <Target className="w-3 h-3 mr-1" />
                              {item.campaignName}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <Badge className={outcomeConfig.color} variant="outline">
                        <OutcomeIcon className="w-3 h-3 mr-1" />
                        {outcomeConfig.label}
                      </Badge>
                    </div>

                    {/* Effectiveness Score */}
                    {item.effectivenessScore !== null && (
                      <div className="flex items-center gap-2 mb-2">
                        <TrendingUp className="w-4 h-4 text-slate-500" />
                        <span className="text-sm text-slate-600">Điểm hiệu quả:</span>
                        <span className={`font-bold ${
                          item.effectivenessScore >= 70 ? "text-green-600" :
                          item.effectivenessScore >= 40 ? "text-yellow-600" :
                          "text-red-600"
                        }`}>
                          {item.effectivenessScore}/100
                        </span>
                      </div>
                    )}

                    {/* Lessons Learned */}
                    {item.lessonsLearned && (
                      <div className="text-sm text-slate-600 bg-slate-50 rounded p-2 mb-2">
                        <span className="font-medium">Ghi chú: </span>
                        {item.lessonsLearned}
                      </div>
                    )}

                    {/* Timestamp */}
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Clock className="w-3 h-3" />
                      {formatDate(item.actionTimestamp)}
                      {item.resultTimestamp && (
                        <span className="text-slate-400">
                          → Đánh giá: {formatDate(item.resultTimestamp)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
