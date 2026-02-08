import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { CampaignForm, type CampaignFormData } from "@/components/CampaignForm";
import { CampaignProgressCard } from "@/components/CampaignProgressCard";
import { CampaignTargetManager } from "@/components/CampaignTargetManager";
import { CampaignAnalytics } from "@/components/CampaignAnalytics";
import { CampaignStoreComparison } from "@/components/CampaignStoreComparison";
import { CampaignReportModal } from "@/components/CampaignReportModal";
import { StrategyHistoryViewer } from "@/components/StrategyHistoryViewer";
import { StrategyEffectivenessChart } from "@/components/StrategyEffectivenessChart";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Target,
  Plus,
  Filter,
  ListTodo,
  BarChart3,
  Calendar,
  Store,
  History,
  FileText,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Campaign, StoreInfo } from "@/../../shared/schema";

interface CampaignWithProgress extends Campaign {
  actualRevenue?: number;
  actualOrders?: number;
  revenueProgress?: number;
  ordersProgress?: number;
  daysRemaining?: number;
  daysElapsed?: number;
  totalDays?: number;
}

export default function Campaigns() {
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState<CampaignWithProgress[]>([]);
  const [stores, setStores] = useState<StoreInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterStore, setFilterStore] = useState<string>("all");
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<"list" | "analytics">("list");
  const [targetManagerCampaign, setTargetManagerCampaign] = useState<Campaign | null>(null);
  const [storeComparisonCampaign, setStoreComparisonCampaign] = useState<Campaign | null>(null);
  const [reportCampaign, setReportCampaign] = useState<Campaign | null>(null);

  const fetchCampaigns = async () => {
    try {
      const response = await fetch("/api/strategy/campaigns", {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setCampaigns(data.campaigns || []);
      }
    } catch (error) {
      console.error("Failed to fetch campaigns:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStores = async () => {
    try {
      const response = await fetch("/api/strategy/stores", {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setStores(data.stores || []);
      }
    } catch (error) {
      console.error("Failed to fetch stores:", error);
    }
  };

  const handleSubmit = async (data: CampaignFormData) => {
    setSubmitting(true);
    try {
      const url = editingCampaign
        ? `/api/strategy/campaigns/${editingCampaign.id}`
        : "/api/strategy/campaigns";
      const method = editingCampaign ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });

      if (response.ok) {
        await fetchCampaigns();
        setShowForm(false);
        setEditingCampaign(null);
      } else {
        const error = await response.json();
        alert(error.message || "Lỗi khi lưu chiến dịch");
      }
    } catch (error) {
      console.error("Failed to save campaign:", error);
      alert("Lỗi khi lưu chiến dịch");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (campaign: Campaign) => {
    setEditingCampaign(campaign);
    setShowForm(true);
  };

  const handleDelete = async (campaignId: string) => {
    if (!confirm("Bạn có chắc muốn xóa chiến dịch này?")) return;

    try {
      const response = await fetch(`/api/strategy/campaigns/${campaignId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (response.ok) {
        await fetchCampaigns();
      }
    } catch (error) {
      console.error("Failed to delete campaign:", error);
    }
  };

  const handlePause = async (campaignId: string) => {
    try {
      const response = await fetch(`/api/strategy/campaigns/${campaignId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: "paused" }),
      });

      if (response.ok) {
        await fetchCampaigns();
      }
    } catch (error) {
      console.error("Failed to pause campaign:", error);
    }
  };

  const handleResume = async (campaignId: string) => {
    try {
      const response = await fetch(`/api/strategy/campaigns/${campaignId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: "active" }),
      });

      if (response.ok) {
        await fetchCampaigns();
      }
    } catch (error) {
      console.error("Failed to resume campaign:", error);
    }
  };

  useEffect(() => {
    fetchCampaigns();
    fetchStores();
  }, []);

  const filteredCampaigns = campaigns.filter((c) => {
    // Filter by status
    if (filterStatus !== "all" && c.status !== filterStatus) return false;
    
    // Filter by store
    if (filterStore !== "all") {
      if (c.scope === "all_stores") return true; // Always show all_stores campaigns
      if (c.scope === "specific_store" && c.storeId !== filterStore) return false;
      if (c.scope === "selected_stores") {
        const selectedIds = (c.selectedStoreIds as string[]) || [];
        if (!selectedIds.includes(filterStore)) return false;
      }
    }
    return true;
  });

  // Count campaigns by status
  const statusCounts = {
    all: campaigns.length,
    planning: campaigns.filter((c) => c.status === "planning").length,
    active: campaigns.filter((c) => c.status === "active").length,
    paused: campaigns.filter((c) => c.status === "paused").length,
    completed: campaigns.filter((c) => c.status === "completed").length,
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Target className="w-7 h-7 text-teal-600" />
            Quản lý chiến dịch
          </h1>
          <p className="text-slate-600 mt-1">
            Thiết lập và theo dõi các chiến dịch kinh doanh
          </p>
        </div>
        <Button onClick={() => { setEditingCampaign(null); setShowForm(true); }}>
          <Plus className="w-4 h-4 mr-2" />
          Tạo chiến dịch mới
        </Button>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="space-y-6">
        <TabsList className="grid w-full max-w-lg grid-cols-3">
          <TabsTrigger value="list" className="flex items-center gap-2">
            <ListTodo className="w-4 h-4" />
            Danh sách
          </TabsTrigger>
          <TabsTrigger value="analytics" className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4" />
            Phân tích
          </TabsTrigger>
          <TabsTrigger value="history" className="flex items-center gap-2">
            <History className="w-4 h-4" />
            Lịch sử
          </TabsTrigger>
        </TabsList>

        {/* List Tab */}
        <TabsContent value="list" className="space-y-6">
          {/* Stats Cards */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Card
              className={`cursor-pointer transition-all ${filterStatus === "all" ? "ring-2 ring-blue-500 bg-blue-50" : ""}`}
              onClick={() => setFilterStatus("all")}
            >
              <CardContent className="p-4">
                <div className="text-center">
                  <p className="text-sm text-slate-600">Tất cả</p>
                  <p className="text-2xl font-bold">{statusCounts.all}</p>
                </div>
              </CardContent>
            </Card>
            <Card
              className={`cursor-pointer transition-all ${filterStatus === "planning" ? "ring-2 ring-blue-500 bg-blue-50" : ""}`}
              onClick={() => setFilterStatus("planning")}
            >
              <CardContent className="p-4">
                <div className="text-center">
                  <p className="text-sm text-slate-600">Lập kế hoạch</p>
                  <p className="text-2xl font-bold text-teal-600">{statusCounts.planning}</p>
                </div>
              </CardContent>
            </Card>
            <Card
              className={`cursor-pointer transition-all ${filterStatus === "active" ? "ring-2 ring-green-500 bg-green-50" : ""}`}
              onClick={() => setFilterStatus("active")}
            >
              <CardContent className="p-4">
                <div className="text-center">
                  <p className="text-sm text-slate-600">Đang chạy</p>
                  <p className="text-2xl font-bold text-green-600">{statusCounts.active}</p>
                </div>
              </CardContent>
            </Card>
            <Card
              className={`cursor-pointer transition-all ${filterStatus === "paused" ? "ring-2 ring-yellow-500 bg-yellow-50" : ""}`}
              onClick={() => setFilterStatus("paused")}
            >
              <CardContent className="p-4">
                <div className="text-center">
                  <p className="text-sm text-slate-600">Tạm dừng</p>
                  <p className="text-2xl font-bold text-yellow-600">{statusCounts.paused}</p>
                </div>
              </CardContent>
            </Card>
            <Card
              className={`cursor-pointer transition-all ${filterStatus === "completed" ? "ring-2 ring-gray-500 bg-gray-50" : ""}`}
              onClick={() => setFilterStatus("completed")}
            >
              <CardContent className="p-4">
                <div className="text-center">
                  <p className="text-sm text-slate-600">Hoàn thành</p>
                  <p className="text-2xl font-bold text-gray-600">{statusCounts.completed}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Filter */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-slate-500" />
                <span className="text-sm text-slate-600">Lọc theo trạng thái:</span>
              </div>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả ({statusCounts.all})</SelectItem>
                  <SelectItem value="planning">Lập kế hoạch ({statusCounts.planning})</SelectItem>
                  <SelectItem value="active">Đang chạy ({statusCounts.active})</SelectItem>
                  <SelectItem value="paused">Tạm dừng ({statusCounts.paused})</SelectItem>
                  <SelectItem value="completed">Hoàn thành ({statusCounts.completed})</SelectItem>
                </SelectContent>
              </Select>
              
              {/* Store Filter */}
              {stores.length > 0 && (
                <>
                  <div className="flex items-center gap-2 ml-4">
                    <Store className="w-4 h-4 text-slate-500" />
                    <span className="text-sm text-slate-600">Cửa hàng:</span>
                  </div>
                  <Select value={filterStore} onValueChange={setFilterStore}>
                    <SelectTrigger className="w-[180px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tất cả cửa hàng</SelectItem>
                      {stores.map((store) => (
                        <SelectItem key={store.id} value={store.id}>
                          {store.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </>
              )}
            </div>
          </div>

          {/* Campaigns List */}
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-500"></div>
            </div>
          ) : filteredCampaigns.length === 0 ? (
            <Card>
              <CardContent className="py-16 text-center">
                <Target className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-slate-700 mb-2">
                  {filterStatus === "all" ? "Chưa có chiến dịch nào" : `Không có chiến dịch ${getStatusLabel(filterStatus)}`}
                </h3>
                <p className="text-slate-500 mb-6">
                  {filterStatus === "all"
                    ? "Tạo chiến dịch đầu tiên để bắt đầu theo dõi mục tiêu kinh doanh"
                    : "Thử chọn trạng thái khác"}
                </p>
                {filterStatus === "all" && (
                  <Button onClick={() => setShowForm(true)}>
                    <Plus className="w-4 h-4 mr-2" />
                    Tạo chiến dịch mới
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {filteredCampaigns.map((campaign) => (
                <div key={campaign.id} className="space-y-3">
                  <CampaignProgressCard
                    campaign={campaign}
                    onEdit={
                      campaign.status === "planning" || campaign.status === "paused"
                        ? () => handleEdit(campaign)
                        : undefined
                    }
                    onDelete={
                      campaign.status !== "active"
                        ? () => handleDelete(campaign.id)
                        : undefined
                    }
                    onPause={
                      campaign.status === "active"
                        ? () => handlePause(campaign.id)
                        : undefined
                    }
                    onResume={
                      campaign.status === "paused"
                        ? () => handleResume(campaign.id)
                        : undefined
                    }
                  />
                  {/* Quick Actions */}
                  <div className="flex gap-2 pl-4">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setTargetManagerCampaign(campaign)}
                      className="flex-1"
                    >
                      <Calendar className="w-4 h-4 mr-2" />
                      Quản lý targets
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => { setActiveTab("analytics"); }}
                      className="flex-1"
                    >
                      <BarChart3 className="w-4 h-4 mr-2" />
                      Xem analytics
                    </Button>
                    {stores.length > 1 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setStoreComparisonCampaign(campaign)}
                        className="flex-1"
                      >
                        <Store className="w-4 h-4 mr-2" />
                        So sánh stores
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setReportCampaign(campaign)}
                      className="flex-1"
                    >
                      <FileText className="w-4 h-4 mr-2" />
                      Báo cáo
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Analytics Tab */}
        <TabsContent value="analytics">
          <CampaignAnalytics campaigns={campaigns} />
        </TabsContent>

        {/* History Tab */}
        <TabsContent value="history" className="space-y-6">
          <StrategyEffectivenessChart />
          <StrategyHistoryViewer />
        </TabsContent>
      </Tabs>

      {/* Campaign Form Dialog */}
      <CampaignForm
        open={showForm}
        onClose={() => { setShowForm(false); setEditingCampaign(null); }}
        onSubmit={handleSubmit}
        campaign={editingCampaign}
        stores={stores}
        loading={submitting}
      />

      {/* Campaign Target Manager Dialog */}
      <CampaignTargetManager
        open={!!targetManagerCampaign}
        onClose={() => setTargetManagerCampaign(null)}
        campaign={targetManagerCampaign}
      />

      {/* Campaign Store Comparison Dialog */}
      <CampaignStoreComparison
        open={!!storeComparisonCampaign}
        onClose={() => setStoreComparisonCampaign(null)}
        campaign={storeComparisonCampaign}
      />

      {/* Campaign Report Modal */}
      <CampaignReportModal
        open={!!reportCampaign}
        onClose={() => setReportCampaign(null)}
        campaign={reportCampaign}
      />
    </div>
  );
}

function getStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    planning: "lập kế hoạch",
    active: "đang chạy",
    paused: "tạm dừng",
    completed: "hoàn thành",
    cancelled: "đã hủy",
  };
  return labels[status] || status;
}
