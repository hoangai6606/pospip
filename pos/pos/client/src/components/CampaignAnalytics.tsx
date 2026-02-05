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
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Area,
  AreaChart,
  ReferenceLine,
} from "recharts";
import {
  TrendingUp,
  TrendingDown,
  Target,
  Calendar,
  DollarSign,
  ShoppingCart,
  BarChart3,
  Download,
  Filter,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  AlertTriangle,
  MinusCircle,
} from "lucide-react";
import type { Campaign, CampaignTarget } from "@/../../shared/schema";

interface CampaignAnalyticsProps {
  campaigns: Campaign[];
  onClose?: () => void;
}

interface CampaignWithTargets extends Campaign {
  targets?: CampaignTarget[];
  completionPercent?: number;
  daysRemaining?: number;
  totalDays?: number;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload) return null;
  return (
    <div className="bg-slate-900 text-white p-3 rounded-lg shadow-xl border border-slate-700">
      <p className="text-sm text-slate-400 mb-2">{label}</p>
      {payload.map((entry: any, index: number) => (
        <div key={index} className="flex items-center gap-2 text-sm">
          <div
            className="w-3 h-3 rounded-full"
            style={{ backgroundColor: entry.color }}
          />
          <span className="text-slate-300">{entry.name}:</span>
          <span className="font-semibold ml-auto">
            {entry.name.includes("Doanh thu") || entry.name.includes("Revenue")
              ? `${(entry.value / 1000000).toFixed(1)}M`
              : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
};

export function CampaignAnalytics({ campaigns, onClose }: CampaignAnalyticsProps) {
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(
    campaigns.length > 0 ? campaigns[0].id : null
  );
  const [viewMode, setViewMode] = useState<"overview" | "comparison">("overview");
  const [timeRange, setTimeRange] = useState<"week" | "month" | "all">("all");
  const [loading, setLoading] = useState(false);
  const [campaignsWithTargets, setCampaignsWithTargets] = useState<CampaignWithTargets[]>([]);

  useEffect(() => {
    if (selectedCampaignId) {
      fetchCampaignDetails(selectedCampaignId);
    }
  }, [selectedCampaignId]);

  const fetchCampaignDetails = async (campaignId: string) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/strategy/campaigns/${campaignId}`);
      if (response.ok) {
        const data = await response.json();
        const campaign = data.campaign;
        const targets = campaign.targets || [];

        const startDate = new Date(campaign.startDate as unknown as Date);
        const endDate = new Date(campaign.endDate as unknown as Date);
        const today = new Date();
        const totalDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        const daysElapsed = Math.ceil((today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
        const daysRemaining = Math.max(0, totalDays - daysElapsed);

        const actualRevenue = campaign.actualRevenue || 0;
        const actualOrders = campaign.actualOrders || 0;
        const targetRevenue = campaign.targetRevenue || 1;
        const targetOrders = campaign.targetOrders || 1;

        setCampaignsWithTargets([
          {
            ...campaign,
            targets,
            completionPercent: {
              revenue: Math.round((actualRevenue / targetRevenue) * 100),
              orders: Math.round((actualOrders / targetOrders) * 100),
            },
            daysRemaining,
            totalDays,
          },
        ]);
      }
    } catch (error) {
      console.error("Failed to fetch campaign details:", error);
    } finally {
      setLoading(false);
    }
  };

  const selectedCampaign = campaignsWithTargets.find(c => c.id === selectedCampaignId);

  // Prepare chart data
  const getChartData = () => {
    if (!selectedCampaign?.targets) return [];

    return selectedCampaign.targets.map((t: CampaignTarget) => ({
      date: new Date(t.targetDate).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }),
      targetRevenue: t.targetRevenue || 0,
      actualRevenue: t.actualRevenue || 0,
      targetOrders: t.targetOrders || 0,
      actualOrders: t.actualOrders || 0,
      status: t.status,
    }));
  };

  const chartData = getChartData();

  // Summary metrics
  const summaryMetrics = selectedCampaign
    ? {
        totalRevenue: selectedCampaign.actualRevenue || 0,
        targetRevenue: selectedCampaign.targetRevenue || 0,
        totalOrders: selectedCampaign.actualOrders || 0,
        targetOrders: selectedCampaign.targetOrders || 0,
        revenuePercent: Math.round(
          ((selectedCampaign.actualRevenue || 0) / (selectedCampaign.targetRevenue || 1)) * 100
        ),
        ordersPercent: Math.round(
          ((selectedCampaign.actualOrders || 0) / (selectedCampaign.targetOrders || 1)) * 100
        ),
        avgDailyRevenue:
          selectedCampaign.totalDays && selectedCampaign.totalDays > 0
            ? Math.round((selectedCampaign.actualRevenue || 0) / selectedCampaign.totalDays)
            : 0,
        daysRemaining: selectedCampaign.daysRemaining || 0,
      }
    : null;

  const formatCurrency = (amount: number) => {
    if (amount >= 1000000000) return `${(amount / 1000000000).toFixed(1)} tỷ`;
    if (amount >= 1000000) return `${(amount / 1000000).toFixed(0)} triệu`;
    return amount.toLocaleString("vi-VN");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-xl">
              <BarChart3 className="w-6 h-6 text-white" />
            </div>
            Phân tích chiến dịch
          </h2>
          <p className="text-slate-500 mt-1 ml-11">Theo dõi hiệu suất và so sánh mục tiêu</p>
        </div>

        <div className="flex items-center gap-3">
          <Select value={viewMode} onValueChange={(v: any) => setViewMode(v)}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="overview">Tổng quan</SelectItem>
              <SelectItem value="comparison">So sánh</SelectItem>
            </SelectContent>
          </Select>

          <Select value={selectedCampaignId || ""} onValueChange={setSelectedCampaignId}>
            <SelectTrigger className="w-64">
              <SelectValue placeholder="Chọn chiến dịch" />
            </SelectTrigger>
            <SelectContent>
              {campaigns.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {viewMode === "overview" && selectedCampaign ? (
        <>
          {/* Hero Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Revenue Card */}
            <Card className="relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-emerald-400/10 to-transparent rounded-bl-full" />
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium text-slate-500">Tổng doanh thu</CardTitle>
                  <div className="p-2 bg-emerald-100 rounded-lg">
                    <DollarSign className="w-4 h-4 text-emerald-600" />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex items-end gap-2">
                    <span className="text-3xl font-bold text-slate-900">
                      {formatCurrency(summaryMetrics?.totalRevenue || 0)}
                    </span>
                    <span className="text-slate-400 mb-1">/ {formatCurrency(summaryMetrics?.targetRevenue || 0)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, summaryMetrics?.revenuePercent || 0)}%` }}
                      />
                    </div>
                    <span className="text-sm font-semibold text-emerald-600 min-w-[50px] text-right">
                      {summaryMetrics?.revenuePercent}%
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Orders Card */}
            <Card className="relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-blue-400/10 to-transparent rounded-bl-full" />
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium text-slate-500">Tổng đơn hàng</CardTitle>
                  <div className="p-2 bg-blue-100 rounded-lg">
                    <ShoppingCart className="w-4 h-4 text-teal-600" />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex items-end gap-2">
                    <span className="text-3xl font-bold text-slate-900">
                      {summaryMetrics?.totalOrders || 0}
                    </span>
                    <span className="text-slate-400 mb-1">/ {summaryMetrics?.targetOrders || 0}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, summaryMetrics?.ordersPercent || 0)}%` }}
                      />
                    </div>
                    <span className="text-sm font-semibold text-teal-600 min-w-[50px] text-right">
                      {summaryMetrics?.ordersPercent}%
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Daily Average Card */}
            <Card className="relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-violet-400/10 to-transparent rounded-bl-full" />
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium text-slate-500">TB doanh thu/ngày</CardTitle>
                  <div className="p-2 bg-violet-100 rounded-lg">
                    <TrendingUp className="w-4 h-4 text-violet-600" />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex items-end gap-2">
                    <span className="text-3xl font-bold text-slate-900">
                      {formatCurrency(summaryMetrics?.avgDailyRevenue || 0)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-500">
                    Cần trung bình {formatCurrency(
                      Math.ceil((summaryMetrics?.targetRevenue || 0) / (selectedCampaign.totalDays || 1))
                    )}{" "}
)/ngày
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Days Remaining Card */}
            <Card className="relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-amber-400/10 to-transparent rounded-bl-full" />
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-medium text-slate-500">Thời gian còn lại</CardTitle>
                  <div className="p-2 bg-amber-100 rounded-lg">
                    <Calendar className="w-4 h-4 text-amber-600" />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex items-end gap-2">
                    <span className="text-3xl font-bold text-slate-900">
                      {summaryMetrics?.daysRemaining || 0}
                    </span>
                    <span className="text-slate-400 mb-1">ngày</span>
                  </div>
                  <p className="text-sm text-slate-500">
                    Tổng {selectedCampaign.totalDays} ngày ({selectedCampaign.totalDays && selectedCampaign.daysRemaining
                      ? Math.round(((selectedCampaign.totalDays - selectedCampaign.daysRemaining) / selectedCampaign.totalDays) * 100)
                      : 0}% đã qua)
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Charts Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Revenue Chart */}
            <Card className="col-span-1 lg:col-span-2">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <DollarSign className="w-5 h-5 text-emerald-600" />
                    Doanh thu: Mục tiêu vs Thực tế
                  </CardTitle>
                  <Badge variant="outline" className="text-xs">
                    {chartData.length} ngày
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="targetGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#94a3b8" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#94a3b8" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="actualGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="date"
                      stroke="#64748b"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#64748b"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `${(v / 1000000).toFixed(0)}M`}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="targetRevenue"
                      stroke="#94a3b8"
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      fill="url(#targetGradient)"
                      name="Mục tiêu"
                    />
                    <Area
                      type="monotone"
                      dataKey="actualRevenue"
                      stroke="#10b981"
                      strokeWidth={2}
                      fill="url(#actualGradient)"
                      name="Thực tế"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Orders Chart */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-teal-600" />
                  Đơn hàng: Mục tiêu vs Thực tế
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={chartData} barSize={20}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="date"
                      stroke="#64748b"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend />
                    <Bar dataKey="targetOrders" fill="#94a3b8" radius={[4, 4, 0, 0]} name="Mục tiêu" />
                    <Bar dataKey="actualOrders" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Thực tế" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Daily Status Breakdown */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Target className="w-5 h-5 text-violet-600" />
                  Trạng thái theo ngày
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {[
                    { status: "green", label: "Đạt mục tiêu", color: "bg-emerald-500", icon: CheckCircle2 },
                    { status: "yellow", label: "Cần nỗ lực", color: "bg-amber-500", icon: AlertTriangle },
                    { status: "red", label: "Dưới mong đợi", color: "bg-red-500", icon: TrendingDown },
                    { status: "not_started", label: "Chưa bắt đầu", color: "bg-slate-300", icon: MinusCircle },
                  ].map((statusInfo) => {
                    const Icon = statusInfo.icon;
                    const count = chartData.filter((d) => d.status === statusInfo.status).length;
                    const percent = chartData.length > 0 ? Math.round((count / chartData.length) * 100) : 0;

                    return (
                      <div key={statusInfo.status} className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-lg ${statusInfo.color} flex items-center justify-center`}>
                          <Icon className="w-5 h-5 text-white" />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm font-medium text-slate-700">{statusInfo.label}</span>
                            <span className="text-sm text-slate-500">
                              {count} ngày ({percent}%)
                            </span>
                          </div>
                          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${statusInfo.color} rounded-full transition-all duration-500`}
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      ) : (
        /* Comparison View */
        <Card>
          <CardHeader>
            <CardTitle>So sánh các chiến dịch</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={400}>
              <BarChart data={campaigns.map((c) => ({
                name: c.name.length > 20 ? c.name.substring(0, 20) + "..." : c.name,
                revenue: c.actualRevenue || 0,
                target: c.targetRevenue || 0,
                orders: c.actualOrders || 0,
                targetOrders: c.targetOrders || 0,
              }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Legend />
                <Bar dataKey="target" fill="#94a3b8" name="Mục tiêu doanh thu" radius={[4, 4, 0, 0]} />
                <Bar dataKey="revenue" fill="#10b981" name="Doanh thu thực tế" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
