import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Target,
  TrendingUp,
  TrendingDown,
  Minus,
  Edit,
  Save,
  X,
} from "lucide-react";
import type { Campaign, CampaignTarget } from "@/../../shared/schema";

interface CampaignTargetManagerProps {
  open: boolean;
  onClose: () => void;
  campaign: Campaign | null;
}

interface TargetWithDate extends CampaignTarget {
  targetDate: Date;
  dayNumber: number;
  revenueVariance?: number;
  ordersVariance?: number;
}

const STATUS_CONFIG = {
  not_started: { label: "Chưa bắt đầu", color: "bg-gray-100 text-gray-700", icon: Minus },
  green: { label: "Đạt mục tiêu", color: "bg-green-100 text-green-700", icon: CheckCircle2 },
  yellow: { label: "Cần nỗ lực", color: "bg-yellow-100 text-yellow-700", icon: Clock },
  red: { label: "Dưới mong đợi", color: "bg-red-100 text-red-700", icon: TrendingDown },
};

export function CampaignTargetManager({
  open,
  onClose,
  campaign,
}: CampaignTargetManagerProps) {
  const [targets, setTargets] = useState<TargetWithDate[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingTarget, setEditingTarget] = useState<TargetWithDate | null>(null);
  const [editData, setEditData] = useState({
    actualRevenue: 0,
    actualOrders: 0,
    status: "not_started" as string,
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (campaign && open) {
      fetchTargets();
    }
  }, [campaign, open]);

  const fetchTargets = async () => {
    if (!campaign) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/strategy/campaigns/${campaign.id}`);
      if (response.ok) {
        const data = await response.json();
        const targetsData = data.campaign.targets || [];
        setTargets(processTargets(targetsData, campaign));
      }
    } catch (error) {
      console.error("Failed to fetch targets:", error);
    } finally {
      setLoading(false);
    }
  };

  const processTargets = (targetsData: any[], campaign: Campaign): TargetWithDate[] => {
    const startDate = new Date(campaign.startDate as unknown as Date);
    const endDate = new Date(campaign.endDate as unknown as Date);
    const dayCount = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;

    // Create map of existing targets by date
    const targetsMap = new Map<string, CampaignTarget>();
    targetsData.forEach((t: CampaignTarget) => {
      const dateKey = new Date(t.targetDate).toISOString().split("T")[0];
      targetsMap.set(dateKey, t);
    });

    // Generate targets for each day
    const result: TargetWithDate[] = [];
    const dailyTargetRevenue = campaign.targetRevenue ? Math.floor(campaign.targetRevenue / dayCount) : 0;
    const dailyTargetOrders = campaign.targetOrders ? Math.ceil(campaign.targetOrders / dayCount) : 0;

    for (let i = 0; i < dayCount; i++) {
      const targetDate = new Date(startDate);
      targetDate.setDate(startDate.getDate() + i);
      const dateKey = targetDate.toISOString().split("T")[0];

      const existing = targetsMap.get(dateKey);
      const actualRevenue = existing?.actualRevenue || 0;
      const actualOrders = existing?.actualOrders || 0;

      result.push({
        id: existing?.id || `temp-${i}`,
        campaignId: campaign.id,
        targetDate,
        dayNumber: i + 1,
        targetRevenue: existing?.targetRevenue || dailyTargetRevenue,
        targetOrders: existing?.targetOrders || dailyTargetOrders,
        actualRevenue,
        actualOrders,
        status: existing?.status || "not_started",
        checkInTimes: existing?.checkInTimes,
        notes: existing?.notes || null,
        actionsTaken: existing?.actionsTaken,
        createdAt: existing?.createdAt || new Date(),
        updatedAt: existing?.updatedAt || new Date(),
        revenueVariance: dailyTargetRevenue > 0
          ? ((actualRevenue - dailyTargetRevenue) / dailyTargetRevenue) * 100
          : 0,
        ordersVariance: dailyTargetOrders > 0
          ? ((actualOrders - dailyTargetOrders) / dailyTargetOrders) * 100
          : 0,
      });
    }

    return result;
  };

  const handleEdit = (target: TargetWithDate) => {
    setEditingTarget(target);
    setEditData({
      actualRevenue: target.actualRevenue,
      actualOrders: target.actualOrders,
      status: target.status,
      notes: target.notes || "",
    });
  };

  const handleSave = async () => {
    if (!editingTarget || !campaign) return;

    setSaving(true);
    try {
      const response = await fetch(`/api/strategy/campaigns/${campaign.id}/targets/${editingTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(editData),
      });

      if (response.ok) {
        await fetchTargets();
        setEditingTarget(null);
      } else {
        alert("Lỗi khi cập nhật target");
      }
    } catch (error) {
      console.error("Failed to save target:", error);
      alert("Lỗi khi cập nhật target");
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setEditingTarget(null);
    setEditData({
      actualRevenue: 0,
      actualOrders: 0,
      status: "not_started",
      notes: "",
    });
  };

  const getTodayStatus = () => {
    if (!targets.length) return null;
    const today = new Date().toISOString().split("T")[0];
    return targets.find(t => t.targetDate.toISOString().split("T")[0] === today);
  };

  const todayStatus = getTodayStatus();

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Target className="w-5 h-5 text-teal-600" />
            Quản lý mục tiêu hàng ngày
          </DialogTitle>
          <DialogDescription>
            Chiến dịch: <span className="font-semibold">{campaign?.name}</span>
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-500"></div>
          </div>
        ) : (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-4 gap-4 mb-6">
              <Card>
                <CardContent className="p-4">
                  <div className="text-center">
                    <p className="text-sm text-slate-600">Tổng ngày</p>
                    <p className="text-2xl font-bold">{targets.length}</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-center">
                    <p className="text-sm text-slate-600">Đạt mục tiêu</p>
                    <p className="text-2xl font-bold text-green-600">
                      {targets.filter(t => t.status === "green").length}
                    </p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-center">
                    <p className="text-sm text-slate-600">Cần nỗ lực</p>
                    <p className="text-2xl font-bold text-yellow-600">
                      {targets.filter(t => t.status === "yellow").length}
                    </p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-center">
                    <p className="text-sm text-slate-600">Dưới mong đợi</p>
                    <p className="text-2xl font-bold text-red-600">
                      {targets.filter(t => t.status === "red").length}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Today's Quick Check-in */}
            {todayStatus && (
              <Card className="mb-6 bg-blue-50 border-blue-200">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Calendar className="w-4 h-4" />
                    Check-in hôm nay ({todayStatus.targetDate.toLocaleDateString("vi-VN")})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <div className="flex gap-6">
                      <div>
                        <p className="text-xs text-slate-600">Doanh thu mục tiêu</p>
                        <p className="font-semibold">
                          {todayStatus.targetRevenue?.toLocaleString("vi-VN")} đ
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-600">Đơn mục tiêu</p>
                        <p className="font-semibold">{todayStatus.targetOrders}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-600">Trạng thái</p>
                        <Badge className={STATUS_CONFIG[todayStatus.status as keyof typeof STATUS_CONFIG]?.color}>
                          {STATUS_CONFIG[todayStatus.status as keyof typeof STATUS_CONFIG]?.label}
                        </Badge>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => handleEdit(todayStatus)}
                      className="bg-teal-500 hover:bg-teal-600"
                    >
                      <Edit className="w-4 h-4 mr-2" />
                      Cập nhật
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Targets Table */}
            <div className="border rounded-lg overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">Ngày</TableHead>
                    <TableHead>Ngày target</TableHead>
                    <TableHead className="text-right">Doanh thu mục tiêu</TableHead>
                    <TableHead className="text-right">Đơn mục tiêu</TableHead>
                    <TableHead className="text-right">Thực tế doanh thu</TableHead>
                    <TableHead className="text-right">Thực tế đơn</TableHead>
                    <TableHead className="text-center">Trạng thái</TableHead>
                    <TableHead className="w-20">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {targets.map((target) => {
                    const StatusIcon = STATUS_CONFIG[target.status as keyof typeof STATUS_CONFIG]?.icon;
                    const isEditing = editingTarget?.id === target.id;

                    return (
                      <TableRow
                        key={target.id}
                        className={isEditing ? "bg-blue-50" : ""}
                      >
                        <TableCell className="font-medium">Day {target.dayNumber}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-slate-400" />
                            {target.targetDate.toLocaleDateString("vi-VN")}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          {target.targetRevenue?.toLocaleString("vi-VN")} đ
                        </TableCell>
                        <TableCell className="text-right">{target.targetOrders}</TableCell>

                        {isEditing ? (
                          <>
                            <TableCell>
                              <Input
                                type="number"
                                value={editData.actualRevenue}
                                onChange={(e) => setEditData({ ...editData, actualRevenue: parseInt(e.target.value) || 0 })}
                                className="w-32"
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                value={editData.actualOrders}
                                onChange={(e) => setEditData({ ...editData, actualOrders: parseInt(e.target.value) || 0 })}
                                className="w-20"
                              />
                            </TableCell>
                            <TableCell>
                              <Select
                                value={editData.status}
                                onValueChange={(v) => setEditData({ ...editData, status: v })}
                              >
                                <SelectTrigger className="w-36">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="not_started">Chưa bắt đầu</SelectItem>
                                  <SelectItem value="green">Đạt mục tiêu</SelectItem>
                                  <SelectItem value="yellow">Cần nỗ lực</SelectItem>
                                  <SelectItem value="red">Dưới mong đợi</SelectItem>
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell>
                              <div className="flex gap-1">
                                <Button
                                  size="sm"
                                  onClick={handleSave}
                                  disabled={saving}
                                  className="h-8 w-8 p-0 bg-green-600 hover:bg-green-700"
                                >
                                  <Save className="w-4 h-4" />
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={handleCancel}
                                  variant="outline"
                                  className="h-8 w-8 p-0"
                                >
                                  <X className="w-4 h-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </>
                        ) : (
                          <>
                            <TableCell className="text-right">
                              <span className={target.actualRevenue > 0 ? "text-green-600 font-medium" : ""}>
                                {target.actualRevenue.toLocaleString("vi-VN")} đ
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              <span className={target.actualOrders > 0 ? "text-green-600 font-medium" : ""}>
                                {target.actualOrders}
                              </span>
                            </TableCell>
                            <TableCell className="text-center">
                              <Badge className={STATUS_CONFIG[target.status as keyof typeof STATUS_CONFIG]?.color}>
                                <StatusIcon className="w-3 h-3 mr-1" />
                                {STATUS_CONFIG[target.status as keyof typeof STATUS_CONFIG]?.label}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleEdit(target)}
                                className="h-8 w-8 p-0"
                              >
                                <Edit className="w-4 h-4" />
                              </Button>
                            </TableCell>
                          </>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Notes section for editing */}
            {editingTarget && (
              <div className="mt-4 p-4 bg-slate-50 rounded-lg">
                <Label htmlFor="edit-notes">Ghi chú</Label>
                <Textarea
                  id="edit-notes"
                  placeholder="Nhập ghi chú cho ngày này..."
                  value={editData.notes}
                  onChange={(e) => setEditData({ ...editData, notes: e.target.value })}
                  rows={2}
                  className="mt-2"
                />
              </div>
            )}
          </>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
