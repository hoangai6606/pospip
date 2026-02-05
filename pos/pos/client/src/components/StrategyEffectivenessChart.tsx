import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import {
  TrendingUp,
  Target,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Activity,
} from "lucide-react";

interface EffectivenessData {
  period: {
    startDate: string;
    days: number;
  };
  summary: {
    totalActions: number;
    successRate: number;
    avgEffectiveness: number;
    outcomeBreakdown: Array<{
      outcome: string;
      count: number;
      avgEffectiveness: number;
    }>;
  };
  byActionType: Array<{
    actionType: string;
    count: number;
    avgEffectiveness: number;
    successCount: number;
    failureCount: number;
    successRate: number;
  }>;
  timeline: Array<{
    date: string;
    actionType: string;
    outcome: string;
    count: number;
    avgEffectiveness: number;
  }>;
}

const OUTCOME_COLORS = {
  success: "#22c55e",
  partial: "#eab308",
  failure: "#ef4444",
  unknown: "#94a3b8",
};

const ACTION_TYPE_LABELS: Record<string, string> = {
  inventory: "Tồn kho",
  pricing: "Định giá",
  marketing: "Marketing",
  promotion: "Khuyến mãi",
  strategic: "Chiến lược",
};

const ACTION_TYPE_COLORS: Record<string, string> = {
  inventory: "#3b82f6",
  pricing: "#8b5cf6",
  marketing: "#ec4899",
  promotion: "#f97316",
  strategic: "#06b6d4",
};

export function StrategyEffectivenessChart() {
  const [data, setData] = useState<EffectivenessData | null>(null);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState("30");

  const fetchData = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/strategy/history/effectiveness?days=${days}`, {
        credentials: "include",
      });
      if (response.ok) {
        const result = await response.json();
        setData(result);
      }
    } catch (error) {
      console.error("Failed to fetch effectiveness data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [days]);

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-500"></div>
        </CardContent>
      </Card>
    );
  }

  if (!data || data.summary.totalActions === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-teal-600" />
            Hiệu quả chiến lược
          </CardTitle>
        </CardHeader>
        <CardContent className="text-center py-8 text-slate-500">
          <Activity className="w-12 h-12 mx-auto mb-3 text-slate-300" />
          <p>Chưa có dữ liệu hiệu quả trong {days} ngày qua</p>
        </CardContent>
      </Card>
    );
  }

  // Prepare pie chart data for outcomes
  const outcomeData = data.summary.outcomeBreakdown.map((item) => ({
    name: item.outcome === "success" ? "Thành công" :
          item.outcome === "partial" ? "Một phần" :
          item.outcome === "failure" ? "Thất bại" : "Chưa đánh giá",
    value: item.count,
    color: OUTCOME_COLORS[item.outcome as keyof typeof OUTCOME_COLORS] || OUTCOME_COLORS.unknown,
  }));

  // Prepare bar chart data for action types
  const actionTypeData = data.byActionType.map((item) => ({
    name: ACTION_TYPE_LABELS[item.actionType] || item.actionType,
    effectiveness: item.avgEffectiveness,
    successRate: item.successRate,
    count: item.count,
    fill: ACTION_TYPE_COLORS[item.actionType] || "#64748b",
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-teal-600" />
              Hiệu quả chiến lược
            </CardTitle>
            <Select value={days} onValueChange={setDays}>
              <SelectTrigger className="w-[130px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">7 ngày</SelectItem>
                <SelectItem value="14">14 ngày</SelectItem>
                <SelectItem value="30">30 ngày</SelectItem>
                <SelectItem value="60">60 ngày</SelectItem>
                <SelectItem value="90">90 ngày</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {/* Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <div className="bg-blue-50 rounded-lg p-4 text-center">
              <Target className="w-6 h-6 mx-auto text-teal-600 mb-2" />
              <p className="text-2xl font-bold text-teal-600">{data.summary.totalActions}</p>
              <p className="text-sm text-slate-600">Tổng actions</p>
            </div>
            <div className="bg-green-50 rounded-lg p-4 text-center">
              <CheckCircle2 className="w-6 h-6 mx-auto text-green-600 mb-2" />
              <p className="text-2xl font-bold text-green-600">{data.summary.successRate}%</p>
              <p className="text-sm text-slate-600">Tỷ lệ thành công</p>
            </div>
            <div className="bg-purple-50 rounded-lg p-4 text-center">
              <TrendingUp className="w-6 h-6 mx-auto text-purple-600 mb-2" />
              <p className="text-2xl font-bold text-purple-600">{data.summary.avgEffectiveness}</p>
              <p className="text-sm text-slate-600">Điểm hiệu quả TB</p>
            </div>
            <div className="bg-gray-50 rounded-lg p-4 text-center">
              <Activity className="w-6 h-6 mx-auto text-gray-600 mb-2" />
              <p className="text-2xl font-bold text-gray-600">{data.byActionType.length}</p>
              <p className="text-sm text-slate-600">Loại action</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Outcome Pie Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Phân bố kết quả</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={outcomeData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={2}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {outcomeData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Action Type Bar Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Hiệu quả theo loại action</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={actionTypeData} layout="vertical" margin={{ left: 80 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" domain={[0, 100]} />
                  <YAxis dataKey="name" type="category" />
                  <Tooltip 
                    formatter={(value: number, name: string) => [
                      `${value}${name === "effectiveness" ? " điểm" : "%"}`,
                      name === "effectiveness" ? "Hiệu quả" : "Thành công"
                    ]}
                  />
                  <Bar 
                    dataKey="effectiveness" 
                    name="Điểm hiệu quả"
                    radius={[0, 4, 4, 0]}
                  >
                    {actionTypeData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Action Type Details */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Chi tiết theo loại action</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.byActionType.map((item) => (
              <div
                key={item.actionType}
                className="border rounded-lg p-4 hover:shadow-md transition-shadow"
              >
                <div className="flex items-center justify-between mb-3">
                  <Badge 
                    className="text-white"
                    style={{ backgroundColor: ACTION_TYPE_COLORS[item.actionType] || "#64748b" }}
                  >
                    {ACTION_TYPE_LABELS[item.actionType] || item.actionType}
                  </Badge>
                  <span className="text-sm text-slate-500">{item.count} actions</span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Điểm hiệu quả TB:</span>
                    <span className={`font-bold ${
                      item.avgEffectiveness >= 70 ? "text-green-600" :
                      item.avgEffectiveness >= 40 ? "text-yellow-600" :
                      "text-red-600"
                    }`}>
                      {item.avgEffectiveness}/100
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Tỷ lệ thành công:</span>
                    <span className={`font-bold ${
                      item.successRate >= 70 ? "text-green-600" :
                      item.successRate >= 40 ? "text-yellow-600" :
                      "text-red-600"
                    }`}>
                      {item.successRate}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <CheckCircle2 className="w-3 h-3 text-green-500" />
                    <span>{item.successCount} thành công</span>
                    <XCircle className="w-3 h-3 text-red-500 ml-2" />
                    <span>{item.failureCount} thất bại</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
