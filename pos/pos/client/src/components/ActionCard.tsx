import { useState } from "react";
import { ACTION_PRIORITY_LABELS, ACTION_TYPE_LABELS } from "@/../../shared/schema";
import type { ActionRecommendation } from "@/../../shared/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ActionDetailModal } from "@/components/ActionDetailModal";
import {
  CheckCircle2,
  X,
  ChevronDown,
  ChevronUp,
  Clock,
  Store,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ActionCardProps {
  action: ActionRecommendation;
  onComplete?: () => void;
  onDismiss?: () => void;
  showDetailModal?: boolean;
  onActionTriggered?: () => void;
}

const ACTION_ICONS: Record<string, React.ElementType> = {
  inventory: ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
      <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
      <line x1="12" y1="22.08" x2="12" y2="12" />
    </svg>
  ),
  pricing: ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <line x1="12" y1="1" x2="12" y2="23" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  ),
  marketing: ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="m3 11 18-5v12" />
      <path d="m11 7-8 5 5 12" />
      <path d="m20 9-8 5 5-12" />
    </svg>
  ),
  promotion: ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l5.17-5.17c.94-.94.94-2.48 0-3.42L10 12" />
      <circle cx="7" cy="7" r="1" />
    </svg>
  ),
  strategic: ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M15.09 14c.18-.9.27-1.82.27-2.76 0-5.4-4.12-9.9-9.38-10.49-.35-.04-.7-.04-1.04 0-5.27 4.49-9.38 9.9-10.48.94-.15 1.9-.15 2.86 0 5.26 4.12 9.9 9.38 10.48.35.04.7.04 1.04 0 5.27-4.49 9.38-9.9 10.48" />
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  ),
};

export function ActionCard({
  action,
  onComplete,
  onDismiss,
  showDetailModal = true,
  onActionTriggered,
}: ActionCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);

  const priorityConfig = ACTION_PRIORITY_LABELS[action.priority] || {
    label: action.priority,
    color: "gray",
  };

  const typeConfig = ACTION_TYPE_LABELS[action.type] || {
    label: action.type,
    icon: Strategic,
    color: "gray",
  };

  const Icon = ACTION_ICONS[action.type] || ACTION_ICONS.strategic;

  const handleComplete = async () => {
    try {
      setCompleting(true);
      const response = await fetch(`/api/strategy/actions/${action.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: "completed" }),
      });

      if (response.ok) {
        onComplete?.();
      }
    } catch (error) {
      console.error("Failed to complete action:", error);
    } finally {
      setCompleting(false);
    }
  };

  const handleDismiss = async () => {
    try {
      setDismissing(true);
      const response = await fetch(`/api/strategy/actions/${action.id}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (response.ok) {
        onDismiss?.();
      }
    } catch (error) {
      console.error("Failed to dismiss action:", error);
    } finally {
      setDismissing(false);
    }
  };

  const handleCardClick = (e: React.MouseEvent) => {
    // Don't open detail if clicking on buttons
    if ((e.target as HTMLElement).closest("button")) {
      return;
    }
    if (showDetailModal) {
      setDetailOpen(true);
    } else {
      setExpanded(!expanded);
    }
  };

  return (
    <>
      <Card
        className={cn(
          "transition-all duration-200 cursor-pointer hover:shadow-md",
          action.priority === "urgent" && "border-red-300 bg-red-50/30",
          action.priority === "high" && "border-orange-300 bg-orange-50/20",
          action.priority === "medium" && "border-yellow-300 bg-yellow-50/10"
        )}
        onClick={handleCardClick}
      >
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 flex-1">
              <div
                className={cn(
                  "p-2 rounded-lg",
                  action.priority === "urgent" && "bg-red-100 text-red-700",
                  action.priority === "high" && "bg-orange-100 text-orange-700",
                  action.priority === "medium" && "bg-yellow-100 text-yellow-700",
                  action.priority === "low" && "bg-gray-100 text-gray-700"
                )}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <CardTitle className="text-base font-semibold flex items-center gap-2 flex-wrap">
                  {action.title}
                  {action.storeContext?.storeName && (
                    <Badge variant="outline" className="text-xs bg-blue-50 border-blue-200 text-teal-700 flex items-center gap-1">
                      <Store className="w-3 h-3" />
                      {action.storeContext.storeName}
                    </Badge>
                  )}
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-xs",
                      action.priority === "urgent" && "border-red-500 text-red-700 bg-red-50",
                      action.priority === "high" && "border-orange-500 text-orange-700 bg-orange-50",
                      action.priority === "medium" && "border-yellow-500 text-yellow-700 bg-yellow-50",
                      action.priority === "low" && "border-gray-500 text-gray-700 bg-gray-50"
                    )}
                  >
                    {priorityConfig.label}
                  </Badge>
                </CardTitle>
                {action.description && (
                  <p className="text-sm text-slate-600 mt-1">{action.description}</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              {showDetailModal && action.productId && (
                <button
                  onClick={(e) => { e.stopPropagation(); setDetailOpen(true); }}
                  className="p-1 hover:bg-blue-100 rounded text-teal-600 hover:text-teal-700"
                  title="Xem chi tiết"
                >
                  <ExternalLink className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
                className="p-1 hover:bg-slate-100 rounded"
              >
                {expanded ? (
                  <ChevronUp className="w-5 h-5 text-slate-500" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-500" />
                )}
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); handleDismiss(); }}
                disabled={dismissing}
                className="p-1 hover:bg-red-100 rounded text-slate-400 hover:text-red-600 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </CardHeader>

        {expanded && (
          <CardContent className="pt-0">
            <div className="space-y-3 border-t pt-3">
              {action.suggestion && (
                <div>
                  <p className="text-sm font-medium text-slate-700 mb-1">Đề xuất:</p>
                  <p className="text-sm text-slate-600 bg-blue-50 p-2 rounded">
                    {action.suggestion}
                  </p>
                </div>
              )}

              {action.expectedImpact && (
                <div>
                  <p className="text-sm font-medium text-slate-700 mb-1">Kết quả mong đợi:</p>
                  <p className="text-sm text-slate-600">{action.expectedImpact}</p>
                </div>
              )}

              {action.effortEstimate && (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <Clock className="w-4 h-4" />
                  <span>Thời gian: {action.effortEstimate}</span>
                </div>
              )}

              {action.productId && (
                <div className="text-sm text-slate-500">
                  Sản phẩm: <span className="font-medium">{action.productId}</span>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <Button
                  onClick={(e) => { e.stopPropagation(); handleComplete(); }}
                  disabled={completing}
                  size="sm"
                  className="flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {completing ? "Đang xử lý..." : "Đã hoàn thành"}
                </Button>
                {showDetailModal && action.productId && (
                  <Button
                    onClick={(e) => { e.stopPropagation(); setDetailOpen(true); }}
                    variant="outline"
                    size="sm"
                    className="flex items-center gap-2"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Chi tiết
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Detail Modal */}
      {showDetailModal && (
        <ActionDetailModal
          action={action}
          open={detailOpen}
          onClose={() => setDetailOpen(false)}
          onComplete={onComplete}
          onActionTriggered={onActionTriggered}
        />
      )}
    </>
  );
}

// Helper component for Strategic icon
function Strategic({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M15.09 14c.18-.9.27-1.82.27-2.76 0-5.4-4.12-9.9-9.38-10.49-.35-.04-.7-.04-1.04 0-5.27 4.49-9.38 9.9-10.48.94-.15 1.9-.15 2.86 0 5.26 4.12 9.9 9.38 10.48.35.04.7.04 1.04 0 5.27-4.49 9.38-9.9 10.48" />
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}
