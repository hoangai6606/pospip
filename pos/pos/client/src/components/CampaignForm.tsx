import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Calendar } from "lucide-react";
import type { Campaign, StoreInfo } from "@/../../shared/schema";

interface CampaignFormProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: CampaignFormData) => Promise<void>;
  campaign?: Campaign | null;
  stores: StoreInfo[];
  loading?: boolean;
}

export interface CampaignFormData {
  name: string;
  type: string;
  description?: string;
  startDate: string;
  endDate: string;
  targetRevenue: number;
  targetOrders: number;
  scope: "all_stores" | "specific_store" | "selected_stores";
  storeId?: string;
  selectedStoreIds?: string[];
}

const CAMPAIGN_TYPES = [
  { value: "black_friday", label: "Black Friday", icon: "🛍️" },
  { value: "tet", label: "Tết", icon: "🧧" },
  { value: "summer_sale", label: "Summer Sale", icon: "☀️" },
  { value: "back_to_school", label: "Back to School", icon: "📚" },
  { value: "mid_year_sale", label: "Mid-Year Sale", icon: "🎯" },
  { value: "year_end_sale", label: "Year-End Sale", icon: "🎉" },
  { value: "flash_sale", label: "Flash Sale", icon: "⚡" },
  { value: "custom", label: "Tùy chỉnh", icon: "🎯" },
];

export function CampaignForm({
  open,
  onClose,
  onSubmit,
  campaign,
  stores,
  loading = false,
}: CampaignFormProps) {
  const [formData, setFormData] = useState<CampaignFormData>({
    name: campaign?.name || "",
    type: campaign?.type || "custom",
    description: campaign?.description || "",
    startDate: campaign?.startDate
      ? new Date(campaign.startDate as unknown as Date).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0],
    endDate: campaign?.endDate
      ? new Date(campaign.endDate as unknown as Date).toISOString().split("T")[0]
      : "",
    targetRevenue: campaign?.targetRevenue || 0,
    targetOrders: campaign?.targetOrders || 0,
    scope: (campaign?.scope as any) || "all_stores",
    storeId: campaign?.storeId || undefined,
    selectedStoreIds: (campaign?.selectedStoreIds as string[]) || [],
  });

  const [selectedStoreSet, setSelectedStoreSet] = useState<Set<string>>(
    new Set((campaign?.selectedStoreIds as string[]) || [])
  );

  useEffect(() => {
    if (campaign) {
      setFormData({
        name: campaign.name,
        type: campaign.type,
        description: campaign.description || "",
        startDate: new Date(campaign.startDate as unknown as Date).toISOString().split("T")[0],
        endDate: new Date(campaign.endDate as unknown as Date).toISOString().split("T")[0],
        targetRevenue: campaign.targetRevenue || 0,
        targetOrders: campaign.targetOrders || 0,
        scope: (campaign.scope as any) || "all_stores",
        storeId: campaign.storeId || undefined,
        selectedStoreIds: (campaign.selectedStoreIds as string[]) || [],
      });
      setSelectedStoreSet(new Set((campaign.selectedStoreIds as string[]) || []));
    }
  }, [campaign]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const submitData = {
      ...formData,
      selectedStoreIds: formData.scope === "selected_stores"
        ? Array.from(selectedStoreSet)
        : undefined,
    };

    // Parent's onSubmit will handle closing the dialog after success
    await onSubmit(submitData);
  };

  const handleStoreToggle = (storeId: string) => {
    setSelectedStoreSet((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(storeId)) {
        newSet.delete(storeId);
      } else {
        newSet.add(storeId);
      }
      return newSet;
    });
  };

  const handleSelectAllStores = () => {
    setSelectedStoreSet(new Set(stores.map((s) => s.id)));
  };

  const handleClearAllStores = () => {
    setSelectedStoreSet(new Set());
  };

  const today = new Date().toISOString().split("T")[0];

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {campaign ? "Chỉnh sửa chiến dịch" : "Tạo chiến dịch mới"}
          </DialogTitle>
          <DialogDescription>
            {campaign
              ? "Cập nhật thông tin chiến dịch kinh doanh"
              : "Thiết lập mục tiêu và kế hoạch cho chiến dịch mới"}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 py-4">
            {/* Campaign Name */}
            <div className="space-y-2">
              <Label htmlFor="name">Tên chiến dịch *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="VD: Black Friday 2025"
                required
              />
            </div>

            {/* Campaign Type */}
            <div className="space-y-2">
              <Label htmlFor="type">Loại chiến dịch *</Label>
              <Select
                value={formData.type}
                onValueChange={(value) => setFormData({ ...formData, type: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CAMPAIGN_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      <span className="flex items-center gap-2">
                        <span>{type.icon}</span>
                        {type.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="description">Mô tả</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Mô tả chi tiết về chiến dịch..."
                rows={2}
              />
            </div>

            {/* Date Range */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="startDate">Ngày bắt đầu *</Label>
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-slate-400" />
                  <Input
                    id="startDate"
                    type="date"
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    min={today}
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="endDate">Ngày kết thúc *</Label>
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-slate-400" />
                  <Input
                    id="endDate"
                    type="date"
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    min={formData.startDate || today}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Targets */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="targetRevenue">Target doanh thu (VNĐ) *</Label>
                <Input
                  id="targetRevenue"
                  type="number"
                  value={formData.targetRevenue}
                  onChange={(e) => setFormData({ ...formData, targetRevenue: parseInt(e.target.value) || 0 })}
                  placeholder="500000000"
                  min={0}
                  required
                />
                <p className="text-xs text-slate-500">
                  {formData.targetRevenue > 0
                    ? `${(formData.targetRevenue / 1000000).toFixed(0)} triệu VNĐ`
                    : "-"}
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="targetOrders">Target đơn hàng *</Label>
                <Input
                  id="targetOrders"
                  type="number"
                  value={formData.targetOrders}
                  onChange={(e) => setFormData({ ...formData, targetOrders: parseInt(e.target.value) || 0 })}
                  placeholder="1000"
                  min={0}
                  required
                />
              </div>
            </div>

            {/* Scope - Multi-store */}
            {stores.length > 0 && (
              <div className="space-y-2">
                <Label>Phạm vi áp dụng *</Label>
                <Select
                  value={formData.scope}
                  onValueChange={(value: any) => setFormData({ ...formData, scope: value, storeId: undefined })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all_stores">🏪 Tất cả cửa hàng</SelectItem>
                    <SelectItem value="specific_store">📍 Cửa hàng cụ thể</SelectItem>
                    {stores.length > 1 && (
                      <SelectItem value="selected_stores">✅ Một số cửa hàng</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Single Store Selection (for specific_store scope) */}
            {formData.scope === "specific_store" && stores.length > 0 && (
              <div className="space-y-2">
                <Label>Chọn cửa hàng *</Label>
                <Select
                  value={formData.storeId || ""}
                  onValueChange={(value) => setFormData({ ...formData, storeId: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Chọn một cửa hàng..." />
                  </SelectTrigger>
                  <SelectContent>
                    {stores.map((store) => (
                      <SelectItem key={store.id} value={store.id}>
                        {store.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Store Selection (for selected_stores scope) */}
            {formData.scope === "selected_stores" && stores.length > 1 && (
              <div className="space-y-2 border rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm">Chọn cửa hàng</Label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleSelectAllStores}
                      className="text-xs text-teal-600 hover:text-teal-700"
                    >
                      Chọn tất cả
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={handleClearAllStores}
                      className="text-xs text-slate-600 hover:text-slate-700"
                    >
                      Bỏ chọn
                    </button>
                  </div>
                </div>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {stores.map((store) => (
                    <label
                      key={store.id}
                      className="flex items-center gap-2 p-2 hover:bg-slate-50 rounded cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedStoreSet.has(store.id)}
                        onChange={() => handleStoreToggle(store.id)}
                        className="rounded"
                      />
                      <span className="text-sm">{store.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Đang lưu..." : campaign ? "Cập nhật" : "Tạo chiến dịch"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
