import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Target,
  TrendingUp,
  ShoppingCart,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Clock,
  Play,
  Pause,
  Edit2,
  Trash2,
  Store,
  MapPin,
  CheckSquare,
} from "lucide-react";
import type { Campaign } from "@/../../shared/schema";

interface CampaignProgressCardProps {
  campaign: Campaign & {
    actualRevenue?: number;
    actualOrders?: number;
    revenueProgress?: number;
    ordersProgress?: number;
    daysRemaining?: number;
    daysElapsed?: number;
    totalDays?: number;
  };
  onEdit?: () => void;
  onDelete?: () => void;
  onPause?: () => void;
  onResume?: () => void;
}

const CAMPAIGN_STATUS_CONFIG = {
  planning: {
    label: "Lập kế hoạch",
    color: "bg-blue-100 text-teal-700 border-blue-200",
    icon: Clock,
  },
  active: {
    label: "Đang chạy",
    color: "bg-green-100 text-green-700 border-green-200",
    icon: Play,
  },
  paused: {
    label: "Tạm dừng",
    color: "bg-yellow-100 text-yellow-700 border-yellow-200",
    icon: Pause,
  },
  completed: {
    label: "Hoàn thành",
    color: "bg-gray-100 text-gray-700 border-gray-200",
    icon: CheckCircle2,
  },
  cancelled: {
    label: "Đã hủy",
    color: "bg-red-100 text-red-700 border-red-200",
    icon: AlertCircle,
  },
};

const CAMPAIGN_TYPE_ICONS: Record<string, string> = {
  black_friday: "🛍️",
  tet: "🧧",
  summer_sale: "☀️",
  back_to_school: "📚",
  mid_year_sale: "🎯",
  year_end_sale: "🎉",
  flash_sale: "⚡",
  custom: "🎯",
};

const SCOPE_CONFIG = {
  all_stores: {
    label: "Tất cả",
    icon: Store,
    color: "bg-purple-100 text-purple-700 border-purple-200",
  },
  specific_store: {
    label: "1 cửa hàng",
    icon: MapPin,
    color: "bg-blue-100 text-teal-700 border-blue-200",
  },
  selected_stores: {
    label: "Nhiều cửa hàng",
    icon: CheckSquare,
    color: "bg-teal-100 text-teal-700 border-teal-200",
  },
};

export function CampaignProgressCard({
  campaign,
  onEdit,
  onDelete,
  onPause,
  onResume,
}: CampaignProgressCardProps) {
  const statusConfig = CAMPAIGN_STATUS_CONFIG[campaign.status as keyof typeof CAMPAIGN_STATUS_CONFIG] || CAMPAIGN_STATUS_CONFIG.planning;
  const StatusIcon = statusConfig.icon;
  const typeIcon = CAMPAIGN_TYPE_ICONS[campaign.type] || "🎯";
  const scopeConfig = SCOPE_CONFIG[(campaign.scope as keyof typeof SCOPE_CONFIG) || "all_stores"];
  const ScopeIcon = scopeConfig?.icon || Store;

  const startDate = new Date(campaign.startDate as unknown as Date);
  const endDate = new Date(campaign.endDate as unknown as Date);

  const revenueProgress = campaign.revenueProgress ?? 0;
  const ordersProgress = campaign.ordersProgress ?? 0;

  // Determine status color
  const getStatusColor = (progress: number) => {
    if (progress >= 90) return "text-green-600";
    if (progress >= 70) return "text-yellow-600";
    return "text-red-600";
  };

  const getProgressColor = (progress: number) => {
    if (progress >= 90) return "bg-green-500";
    if (progress >= 70) return "bg-yellow-500";
    return "bg-red-500";
  };

  return (
    <Card className={`overflow-hidden ${
      campaign.status === "active" ? "border-green-200 bg-green-50/30" :
      campaign.status === "completed" ? "border-gray-200 bg-gray-50/30" :
      campaign.status === "cancelled" ? "border-red-200 bg-red-50/30" :
      ""
    }`}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <span className="text-3xl">{typeIcon}</span>
            <div>
              <CardTitle className="text-lg flex items-center gap-2 flex-wrap">
                {campaign.name}
                <Badge className={statusConfig.color} variant="outline">
                  <StatusIcon className="w-3 h-3 mr-1" />
                  {statusConfig.label}
                </Badge>
                {scopeConfig && (
                  <Badge className={scopeConfig.color} variant="outline">
                    <ScopeIcon className="w-3 h-3 mr-1" />
                    {scopeConfig.label}
                  </Badge>
                )}
              </CardTitle>
              <div className="flex items-center gap-2 mt-1 text-sm text-slate-600">
                <Calendar className="w-4 h-4" />
                <span>
                  {startDate.toLocaleDateString("vi-VN")} - {endDate.toLocaleDateString("vi-VN")}
                </span>
                {campaign.daysElapsed !== undefined && campaign.totalDays && (
                  <span className="text-slate-500">
                    (Ngày {campaign.daysElapsed}/{campaign.totalDays})
                  </span>
                )}
                {campaign.daysRemaining !== undefined && campaign.daysRemaining >= 0 && (
                  <Badge variant="outline" className="text-xs">
                    Còn {campaign.daysRemaining} ngày
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {onEdit && (campaign.status === "planning" || campaign.status === "paused") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onEdit}
                className="h-8 w-8 p-0"
              >
                <Edit2 className="w-4 h-4" />
              </Button>
            )}
            {onPause && campaign.status === "active" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onPause}
                className="h-8 w-8 p-0"
              >
                <Pause className="w-4 h-4" />
              </Button>
            )}
            {onResume && campaign.status === "paused" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onResume}
                className="h-8 w-8 p-0"
              >
                <Play className="w-4 h-4" />
              </Button>
            )}
            {onDelete && campaign.status !== "active" && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onDelete}
                className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Description */}
        {campaign.description && (
          <p className="text-sm text-slate-600">{campaign.description}</p>
        )}

        {/* Revenue Progress */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-green-600" />
              <span className="font-medium text-slate-700">Doanh thu</span>
            </div>
            <div className="flex items-center gap-2">
              <span className={getStatusColor(revenueProgress)}>
                {(campaign.actualRevenue || 0).toLocaleString("vi-VN")} / {(campaign.targetRevenue || 0).toLocaleString("vi-VN")}
              </span>
              <Badge
                variant="outline"
                className={`${getStatusColor(revenueProgress)} border-current`}
              >
                {revenueProgress.toFixed(0)}%
              </Badge>
            </div>
          </div>
          <Progress value={Math.min(revenueProgress, 100)} className="h-2" />
        </div>

        {/* Orders Progress */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-teal-600" />
              <span className="font-medium text-slate-700">Đơn hàng</span>
            </div>
            <div className="flex items-center gap-2">
              <span className={getStatusColor(ordersProgress)}>
                {campaign.actualOrders || 0} / {campaign.targetOrders || 0}
              </span>
              <Badge
                variant="outline"
                className={`${getStatusColor(ordersProgress)} border-current`}
              >
                {ordersProgress.toFixed(0)}%
              </Badge>
            </div>
          </div>
          <Progress value={Math.min(ordersProgress, 100)} className="h-2" />
        </div>

        {/* Target Summary */}
        <div className="grid grid-cols-2 gap-3 pt-2 border-t">
          <div className="text-center">
            <p className="text-xs text-slate-500">Target trung bình/ngày</p>
            <p className="text-sm font-semibold">
              {campaign.totalDays && campaign.totalDays > 0 && campaign.targetRevenue
                ? `${(campaign.targetRevenue / campaign.totalDays / 1000000).toFixed(1)}M`
                : "-"}
            </p>
          </div>
          <div className="text-center">
            <p className="text-xs text-slate-500">Cần đạt/ngày</p>
            <p className="text-sm font-semibold text-orange-600">
              {campaign.daysRemaining && campaign.daysRemaining > 0 && campaign.targetRevenue
                ? `${(((campaign.targetRevenue - (campaign.actualRevenue || 0)) / campaign.daysRemaining) / 1000000).toFixed(1)}M`
                : "-"}
            </p>
          </div>
        </div>

        {/* Alert if behind schedule */}
        {campaign.status === "active" && (revenueProgress < 70 || ordersProgress < 70) && (
          <div className="flex items-center gap-2 p-2 bg-orange-50 rounded-lg text-sm text-orange-700">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>
              {revenueProgress < 50
                ? "Đang chậm tiến độ. Cần điều chỉnh chiến lược!"
                : "Cần nỗ lực thêm để đạt mục tiêu."}
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
