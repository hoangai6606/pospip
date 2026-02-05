import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import MainLayout from "@/components/MainLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import {
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Search,
  Filter,
  TrendingUp,
  Download,
  Star,
  CheckCircle2,
  Lightbulb,
  AlertTriangle,
  XCircle,
  Package,
  DollarSign,
  Calendar,
  ArrowRight,
} from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import * as XLSX from "xlsx";

// Classification icons
const classificationConfig = {
  green: {
    label: "Tuyển chọn",
    color: "bg-green-100 text-green-800 border-green-200",
    icon: CheckCircle2,
  },
  yellow: {
    label: "Tiềm năng",
    color: "bg-yellow-100 text-yellow-800 border-yellow-200",
    icon: Lightbulb,
  },
  red: {
    label: "Cần cảnh báo",
    color: "bg-red-100 text-red-800 border-red-200",
    icon: AlertTriangle,
  },
  black: {
    label: "Ngừng KD",
    color: "bg-gray-100 text-gray-800 border-gray-200",
    icon: XCircle,
  },
};

// Recommendation labels
const recommendationLabels: Record<string, string> = {
  maintain_price: "Giữ nguyên giá",
  reorder: "Đặt hàng nhập lại",
  optimize: "Tích cực tiếp thị",
  light_promo: "Khuyến mại nhẹ",
  discount_promo: "Giảm giá mạnh",
  clearance: "Xả hàng gần hết hạn",
  urgent_clearance: "Xả kho khẩn cấp",
  discontinue: "Ngừng kinh doanh",
  review: "Xem xét lại",
};

interface ProductScore {
  id: string;
  productId: string;
  totalScore: number;
  classification: "green" | "yellow" | "red" | "black";
  stockStatusScore: number;
  turnoverScore: number;
  repurchaseRateScore: number;
  expiryWarningScore: number;
  profitMarginScore: number;
  priceStabilityScore: number;
  marketTrendScore: number;
  recommendation: string | null;
  recommendationReason: string | null;
  calculatedAt: Date;
  product: {
    sku: string;
    name: string;
    category: string;
    unit: string;
    costPrice: number;
    sellPrice: number;
    currentStock: number;
    stockWarning: number;
    expiryDate: Date | null;
    status: string;
    supplier: string | null;
    imageUrl: string | null;
  };
}

interface ScoreStats {
  totalProducts: number;
  byClassification: {
    green: number;
    yellow: number;
    red: number;
    black: number;
  };
  averageScore: number;
  minScore: number;
  maxScore: number;
}

export default function ProductScores() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [page, setPage] = useState(1);
  const [limit] = useState(50);
  const [classification, setClassification] = useState("all");
  const [category, setCategory] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState("totalScore");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [selectedProduct, setSelectedProduct] = useState<ProductScore | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  // Debounce search
  useState(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 500);
    return () => clearTimeout(timer);
  });

  // Fetch filter options
  const { data: filters } = useQuery({
    queryKey: ["/api/product-scores/filters"],
    queryFn: async () => {
      try {
        const res = await apiRequest("GET", "/api/product-scores/filters");
        return await res.json();
      } catch (error) {
        return { categories: [], classifications: [], sortBy: [] };
      }
    },
  });

  // Fetch scores
  const { data: scoresData, isLoading, refetch } = useQuery({
    queryKey: ["/api/product-scores", page, limit, classification, category, debouncedSearch, sortBy, sortOrder],
    queryFn: async () => {
      try {
        const params = new URLSearchParams({
          page: page.toString(),
          limit: limit.toString(),
          ...(classification !== "all" && { classification }),
          ...(category !== "all" && { category }),
          ...(debouncedSearch && { search: debouncedSearch }),
          sortBy,
          sortOrder,
        });
        const res = await apiRequest("GET", `/api/product-scores?${params}`);
        return await res.json();
      } catch (error) {
        return { scores: [], pagination: { totalCount: 0, totalPages: 0 } };
      }
    },
    refetchInterval: 60000,
  });

  // Fetch stats
  const { data: stats } = useQuery({
    queryKey: ["/api/product-scores/stats"],
    queryFn: async () => {
      try {
        const res = await apiRequest("GET", "/api/product-scores/stats");
        return await res.json() as ScoreStats;
      } catch (error) {
        return null;
      }
    },
    refetchInterval: 60000,
  });

  const scores = scoresData?.scores || [];
  const totalCount = scoresData?.pagination?.totalCount || 0;
  const totalPages = scoresData?.pagination?.totalPages || 1;

  const handleRecalculate = async () => {
    try {
      await apiRequest("POST", "/api/product-scores/recalculate", { body: JSON.stringify({}) });
      toast({
        title: "Đã kích hoạt tính điểm",
        description: "Hệ thống đang tính lại điểm. Vui lòng đợi vài phút.",
      });
      setTimeout(() => refetch(), 5000);
    } catch (error) {
      toast({
        title: "Lỗi",
        description: "Không thể tính lại điểm",
        variant: "destructive",
      });
    }
  };

  const handleExport = () => {
    const exportData = scores.map((item: ProductScore, index: number) => ({
      STT: index + 1,
      SKU: item.product.sku,
      "Tên sản phẩm": item.product.name,
      "Danh mục": item.product.category,
      "Tổng điểm": item.totalScore.toFixed(1),
      "Phân loại": classificationConfig[item.classification].label,
      "Điểm tồn kho": item.stockStatusScore.toFixed(1),
      "Điểm vòng quay": item.turnoverScore.toFixed(1),
      "Điểm khách hàng": item.repurchaseRateScore.toFixed(1),
      "Điểm hạn sử dụng": item.expiryWarningScore.toFixed(1),
      "Điểm lợi nhuận": item.profitMarginScore.toFixed(1),
      "Điểm ổn định giá": item.priceStabilityScore.toFixed(1),
      "Điểm xu hướng": item.marketTrendScore.toFixed(1),
      "Khuyến nghị": item.recommendation ? recommendationLabels[item.recommendation] || item.recommendation : "",
      "Lý do": item.recommendationReason || "",
      "Tồn kho hiện tại": item.product.currentStock,
      "Giá vốn": item.product.costPrice,
      "Giá bán": item.product.sellPrice,
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Diem san pham");
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    XLSX.writeFile(workbook, `diem-san-pham-${timestamp}.xlsx`);

    toast({
      title: "Xuất Excel thành công",
      description: `Đã xuất ${scores.length} bản ghi`,
    });
  };

  const getScoreBarColor = (score: number) => {
    if (score >= 8) return "bg-green-500";
    if (score >= 6) return "bg-yellow-500";
    if (score >= 4) return "bg-orange-500";
    return "bg-red-500";
  };

  const getScoreTextColor = (score: number) => {
    if (score >= 8) return "text-green-600";
    if (score >= 6) return "text-yellow-600";
    if (score >= 4) return "text-orange-600";
    return "text-red-600";
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("vi-VN").format(amount) + "đ";
  };

  const getDaysUntilExpiry = (expiryDate: Date | null) => {
    if (!expiryDate) return null;
    const today = new Date();
    const expiry = new Date(expiryDate);
    const diffTime = expiry.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  const getScoreNote = (score: number, type: string) => {
    if (score >= 8) {
      switch (type) {
        case "TK": return "Tồn kho tốt";
        case "VQ": return "Bán chạy";
        case "KH": return "Khách trung thành";
        case "HS": return "Hạn dùng tốt";
        case "LN": return "Lợi nhuận cao";
        case "ODG": return "Giá rất ổn định";
        case "XH": return "Xu hướng tăng";
        default: return "Rất tốt";
      }
    } else if (score >= 6) {
      switch (type) {
        case "TK": return "Tồn kho ổn định";
        case "VQ": return "Bán trung bình";
        case "KH": return "Khách quay lại";
        case "HS": return "Hạn dùng OK";
        case "LN": return "Lợi nhuận tốt";
        case "ODG": return "Giá ổn định";
        case "XH": return "Xu hướng ổn định";
        default: return "Khá tốt";
      }
    } else if (score >= 4) {
      switch (type) {
        case "TK": return "Cần nhập hàng";
        case "VQ": return "Bán chậm";
        case "KH": return "Khách ít mua lại";
        case "HS": return "Sắp hết hạn";
        case "LN": return "Lợi nhuận thấp";
        case "ODG": return "Giá biến động";
        case "XH": return "Xu hướng giảm";
        default: return "Cần cải thiện";
      }
    } else {
      switch (type) {
        case "TK": return "Tồn kho báo động";
        case "VQ": return "Không bán được";
        case "KH": return "Không quay lại";
        case "HS": return "Hết hạn sắp tới";
        case "LN": return "Lỗ vốn";
        case "ODG": return "Giá không ổn định";
        case "XH": return "Xu hướng giảm mạnh";
        default: return "Rất xấu";
      }
    }
  };

  const handleRowClick = (score: ProductScore) => {
    setSelectedProduct(score);
    setIsDetailModalOpen(true);
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setLocation("/")}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <div>
              <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
                <Star className="w-8 h-8 text-yellow-500" />
                Điểm Đánh Giá Sản Phẩm
              </h1>
              <p className="text-slate-600 mt-2">Hệ thống đánh giá sản phẩm theo 7 tiêu chí (thang điểm 0-10)</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => refetch()} disabled={isLoading}>
              <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
              Làm mới
            </Button>
            <Button variant="outline" onClick={handleRecalculate}>
              <TrendingUp className="w-4 h-4 mr-2" />
              Tính lại
            </Button>
            <Button onClick={handleExport} className="bg-green-600 hover:bg-green-700">
              <Download className="w-4 h-4 mr-2" />
              Xuất Excel
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <Card className="bg-white border-slate-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-slate-600">Tổng sản phẩm</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-slate-900">{stats?.totalProducts || 0}</p>
            </CardContent>
          </Card>

          <Card className="bg-green-50 border-green-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-green-700 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Tuyển chọn
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-green-600">{stats?.byClassification?.green || 0}</p>
            </CardContent>
          </Card>

          <Card className="bg-yellow-50 border-yellow-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-yellow-700 flex items-center gap-2">
                <Lightbulb className="w-4 h-4" />
                Tiềm năng
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-yellow-600">{stats?.byClassification?.yellow || 0}</p>
            </CardContent>
          </Card>

          <Card className="bg-red-50 border-red-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-red-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Cần cảnh báo
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-red-600">{stats?.byClassification?.red || 0}</p>
            </CardContent>
          </Card>

          <Card className="bg-gray-50 border-gray-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-700 flex items-center gap-2">
                <XCircle className="w-4 h-4" />
                Ngừng KD
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-gray-600">{stats?.byClassification?.black || 0}</p>
            </CardContent>
          </Card>
        </div>

        {/* Average Score Card */}
        <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-teal-600 font-medium">Đánh giá trung bình</p>
                <p className="text-3xl font-bold text-blue-900">{stats?.averageScore?.toFixed(1) || 0}/10</p>
                <p className="text-xs text-teal-600 mt-1">Thang điểm từ {stats?.minScore?.toFixed(1) || 0} đến {stats?.maxScore?.toFixed(1) || 10}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-teal-600">7 tiêu chí:</p>
                <p className="text-xs text-blue-500">Tồn kho 20% | Vòng quay 20% | KH 15% | Hạn dùng 15% | LN 15% | Giá 10% | Xu hướng 5%</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Filters */}
        <Card className="bg-white border-slate-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Filter className="w-5 h-5" />
              Bộ lọc
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              <div className="relative">
                <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                <input
                  placeholder="Tìm theo tên hoặc SKU..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-md"
                />
              </div>

              <Select value={classification} onValueChange={setClassification}>
                <SelectTrigger>
                  <SelectValue placeholder="Tất cả phân loại" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả phân loại</SelectItem>
                  <SelectItem value="green">Tuyển chọn (8-10)</SelectItem>
                  <SelectItem value="yellow">Tiềm năng (6-7.9)</SelectItem>
                  <SelectItem value="red">Cần cảnh báo (4-5.9)</SelectItem>
                  <SelectItem value="black">Ngừng KD (&lt;4)</SelectItem>
                </SelectContent>
              </Select>

              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger>
                  <SelectValue placeholder="Tất cả danh mục" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả danh mục</SelectItem>
                  {filters?.categories?.map((cat: string) => (
                    <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger>
                  <SelectValue placeholder="Sắp xếp theo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="totalScore">Tổng điểm</SelectItem>
                  <SelectItem value="stockStatusScore">Trạng thái tồn kho</SelectItem>
                  <SelectItem value="turnoverScore">Vòng quay</SelectItem>
                  <SelectItem value="profitMarginScore">Lợi nhuận</SelectItem>
                  <SelectItem value="expiryWarningScore">Hạn sử dụng</SelectItem>
                  <SelectItem value="calculatedAt">Thời gian tính</SelectItem>
                </SelectContent>
              </Select>

              <Select value={sortOrder} onValueChange={(v) => setSortOrder(v as "asc" | "desc")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="desc">Giảm dần</SelectItem>
                  <SelectItem value="asc">Tăng dần</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Scores Table */}
        <Card className="bg-white border-slate-200">
          <CardHeader>
            <CardTitle>Danh sách điểm sản phẩm</CardTitle>
          </CardHeader>
          <CardContent>
            {scores.length > 0 ? (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">STT</TableHead>
                        <TableHead>SKU</TableHead>
                        <TableHead>Tên sản phẩm</TableHead>
                        <TableHead>Tổng điểm</TableHead>
                        <TableHead>Phân loại</TableHead>
                        <TableHead>Khuyến nghị</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {scores.map((score: ProductScore, index: number) => {
                        const config = classificationConfig[score.classification];
                        const Icon = config.icon;
                        return (
                          <TableRow
                            key={score.id}
                            className="cursor-pointer hover:bg-slate-50"
                            onClick={() => handleRowClick(score)}
                          >
                            <TableCell>{(page - 1) * limit + index + 1}</TableCell>
                            <TableCell className="font-mono text-sm">{score.product.sku}</TableCell>
                            <TableCell className="font-medium">{score.product.name}</TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <div className="w-16 h-2 bg-slate-200 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full ${getScoreBarColor(score.totalScore)}`}
                                    style={{ width: `${score.totalScore * 10}%` }}
                                  />
                                </div>
                                <span className="font-bold">{score.totalScore.toFixed(1)}</span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge className={config.color}>
                                <Icon className="w-3 h-3 mr-1" />
                                {config.label}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <span className="text-sm">{score.recommendation ? recommendationLabels[score.recommendation] || score.recommendation : "-"}</span>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Pagination */}
                <div className="flex items-center justify-between mt-4">
                  <p className="text-sm text-slate-600">
                    Hiển thị {(page - 1) * limit + 1} - {Math.min(page * limit, totalCount)} / {totalCount}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page <= 1}
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      disabled={page >= totalPages}
                    >
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center py-12 text-slate-500">
                <Star className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                <p>Chưa có dữ liệu điểm</p>
                <Button onClick={handleRecalculate} className="mt-4">
                  Tính điểm ngay
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Legend */}
        <Card className="bg-slate-50 border-slate-200">
        <CardHeader>
          <CardTitle className="text-sm">Hướng dẫn</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-slate-600">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="font-medium mb-2">Phân loại theo điểm:</p>
              <ul className="space-y-1">
                <li><span className="text-green-600 font-medium">8-10:</span> Tuyển chọn - Best seller</li>
                <li><span className="text-yellow-600 font-medium">6-7.9:</span> Tiềm năng - Cần tối ưu</li>
                <li><span className="text-red-600 font-medium">4-5.9:</span> Cần cảnh báo - Cần can thiệp</li>
                <li><span className="text-gray-600 font-medium">&lt;4:</span> Ngừng kinh doanh</li>
              </ul>
            </div>
            <div>
              <p className="font-medium mb-2">7 tiêu chí đánh giá:</p>
              <ul className="space-y-1">
                <li><span className="font-medium">20%</span> - Trạng thái tồn kho</li>
                <li><span className="font-medium">20%</span> - Vòng quay hàng</li>
                <li><span className="font-medium">15%</span> - Tỷ lệ mua lại</li>
                <li><span className="font-medium">15%</span> - Hạn sử dụng</li>
                <li><span className="font-medium">15%</span> - Lợi nhuận</li>
                <li><span className="font-medium">10%</span> - Ổn định giá</li>
                <li><span className="font-medium">5%</span> - Xu hướng thị trường</li>
              </ul>
            </div>
          </div>
        </CardContent>
        </Card>

        {/* Product Score Detail Modal */}
        <Dialog open={isDetailModalOpen} onOpenChange={setIsDetailModalOpen}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            {selectedProduct && (
              <>
                <DialogHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <DialogTitle className="text-xl font-bold">{selectedProduct.product.name}</DialogTitle>
                      <DialogDescription className="flex items-center gap-2 mt-1">
                        <span className="font-mono text-sm">{selectedProduct.product.sku}</span>
                        <span>•</span>
                        <span>{selectedProduct.product.category}</span>
                      </DialogDescription>
                    </div>
                    <Badge className={classificationConfig[selectedProduct.classification].color}>
                      {classificationConfig[selectedProduct.classification].label}
                    </Badge>
                  </div>
                </DialogHeader>

                <Separator />

                {/* Tổng quan */}
                <div className="grid grid-cols-3 gap-4">
                  <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
                    <CardContent className="pt-4">
                      <p className="text-sm text-teal-600 font-medium">Tổng điểm</p>
                      <p className={`text-3xl font-bold ${getScoreTextColor(selectedProduct.totalScore)}`}>
                        {selectedProduct.totalScore.toFixed(1)}/10
                      </p>
                      <Progress value={selectedProduct.totalScore * 10} className="mt-2 h-2" />
                    </CardContent>
                  </Card>

                  <Card className="bg-white border-slate-200">
                    <CardContent className="pt-4">
                      <div className="flex items-center gap-2 text-slate-600 mb-1">
                        <Package className="w-4 h-4" />
                        <p className="text-sm font-medium">Tồn kho</p>
                      </div>
                      <p className="text-xl font-bold text-slate-900">
                        {selectedProduct.product.currentStock} {selectedProduct.product.unit}
                      </p>
                      <p className="text-xs text-slate-500">
                        Cảnh báo: {selectedProduct.product.stockWarning} {selectedProduct.product.unit}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="bg-white border-slate-200">
                    <CardContent className="pt-4">
                      <div className="flex items-center gap-2 text-slate-600 mb-1">
                        <DollarSign className="w-4 h-4" />
                        <p className="text-sm font-medium">Giá vốn / Giá bán</p>
                      </div>
                      <p className="text-lg font-bold text-slate-900">
                        {formatCurrency(selectedProduct.product.costPrice)}
                      </p>
                      <p className="text-sm text-slate-600">
                        {formatCurrency(selectedProduct.product.sellPrice)}
                        <span className="ml-2 text-xs text-green-600">
                          (LN: {((selectedProduct.product.sellPrice - selectedProduct.product.costPrice) / selectedProduct.product.sellPrice * 100).toFixed(1)}%)
                        </span>
                      </p>
                    </CardContent>
                  </Card>
                </div>

                {/* Hạn sử dụng */}
                {selectedProduct.product.expiryDate && (() => {
                  const daysUntilExpiry = getDaysUntilExpiry(selectedProduct.product.expiryDate);
                  if (daysUntilExpiry === null) return null;
                  const expiryDate = new Date(selectedProduct.product.expiryDate);
                  return (
                    <Card className={`${daysUntilExpiry < 30 ? "bg-red-50 border-red-200" : "bg-white border-slate-200"}`}>
                      <CardContent className="pt-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-slate-600" />
                            <div>
                              <p className="text-sm font-medium text-slate-600">Hạn sử dụng</p>
                              <p className="text-sm text-slate-900">
                                {expiryDate.toLocaleDateString("vi-VN")}
                              </p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className={`text-lg font-bold ${daysUntilExpiry < 30 ? "text-red-600" : "text-green-600"}`}>
                              {daysUntilExpiry} ngày còn lại
                            </p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })()}

                <Separator />

                {/* Bảng điểm chi tiết */}
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 mb-4">Chi tiết 7 tiêu chí đánh giá</h3>
                  <div className="space-y-3">
                    {/* Trạng thái tồn kho */}
                    <ScoreDetailRow
                      label="Trạng thái tồn kho"
                      code="TK"
                      score={selectedProduct.stockStatusScore}
                      weight="20%"
                      note={getScoreNote(selectedProduct.stockStatusScore, "TK")}
                      getScoreBarColor={getScoreBarColor}
                    />

                    {/* Vòng quay hàng */}
                    <ScoreDetailRow
                      label="Vòng quay hàng"
                      code="VQ"
                      score={selectedProduct.turnoverScore}
                      weight="20%"
                      note={getScoreNote(selectedProduct.turnoverScore, "VQ")}
                      getScoreBarColor={getScoreBarColor}
                    />

                    {/* Tỷ lệ khách hàng */}
                    <ScoreDetailRow
                      label="Tỷ lệ khách hàng mua lại"
                      code="KH"
                      score={selectedProduct.repurchaseRateScore}
                      weight="15%"
                      note={getScoreNote(selectedProduct.repurchaseRateScore, "KH")}
                      getScoreBarColor={getScoreBarColor}
                    />

                    {/* Hạn sử dụng */}
                    <ScoreDetailRow
                      label="Hạn sử dụng"
                      code="HS"
                      score={selectedProduct.expiryWarningScore}
                      weight="15%"
                      note={getScoreNote(selectedProduct.expiryWarningScore, "HS")}
                      getScoreBarColor={getScoreBarColor}
                    />

                    {/* Lợi nhuận */}
                    <ScoreDetailRow
                      label="Lợi nhuận"
                      code="LN"
                      score={selectedProduct.profitMarginScore}
                      weight="15%"
                      note={getScoreNote(selectedProduct.profitMarginScore, "LN")}
                      getScoreBarColor={getScoreBarColor}
                    />

                    {/* Ổn định giá */}
                    <ScoreDetailRow
                      label="Ổn định giá"
                      code="ODG"
                      score={selectedProduct.priceStabilityScore}
                      weight="10%"
                      note={getScoreNote(selectedProduct.priceStabilityScore, "ODG")}
                      getScoreBarColor={getScoreBarColor}
                    />

                    {/* Xu hướng */}
                    <ScoreDetailRow
                      label="Xu hướng thị trường"
                      code="XH"
                      score={selectedProduct.marketTrendScore}
                      weight="5%"
                      note={getScoreNote(selectedProduct.marketTrendScore, "XH")}
                      getScoreBarColor={getScoreBarColor}
                    />
                  </div>
                </div>

                <Separator />

                {/* Khuyến nghị */}
                <Card className="bg-amber-50 border-amber-200">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm text-amber-800 flex items-center gap-2">
                      <Lightbulb className="w-4 h-4" />
                      Khuyến nghị hành động
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="font-medium text-amber-900">
                      {selectedProduct.recommendation
                        ? recommendationLabels[selectedProduct.recommendation] || selectedProduct.recommendation
                        : "Không có khuyến nghị"}
                    </p>
                    {selectedProduct.recommendationReason && (
                      <p className="text-sm text-amber-700 mt-2">{selectedProduct.recommendationReason}</p>
                    )}
                    <p className="text-xs text-amber-600 mt-2">
                      Cập nhật: {new Date(selectedProduct.calculatedAt).toLocaleString("vi-VN")}
                    </p>
                  </CardContent>
                </Card>

                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsDetailModalOpen(false)}>
                    Đóng
                  </Button>
                  <Button
                    onClick={() => {
                      setLocation(`/products?search=${selectedProduct.product.sku}`);
                      setIsDetailModalOpen(false);
                    }}
                  >
                    Xem chi tiết sản phẩm
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}

// Score Detail Row Component
interface ScoreDetailRowProps {
  label: string;
  code: string;
  score: number;
  weight: string;
  note: string;
  getScoreBarColor: (score: number) => string;
}

function ScoreDetailRow({ label, code, score, weight, note, getScoreBarColor }: ScoreDetailRowProps) {
  return (
    <div className="flex items-center gap-4">
      <div className="w-12 text-center">
        <span className="font-mono text-sm font-bold text-slate-700">{code}</span>
      </div>
      <div className="flex-1">
        <div className="flex items-center justify-between mb-1">
          <span className="text-sm font-medium text-slate-700">{label}</span>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500">{weight}</span>
            <span className={`font-bold ${getScoreBarColor(score).replace("bg-", "text-")}`}>
              {score.toFixed(1)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Progress value={score * 10} className="flex-1 h-2" />
          <span className="text-xs text-slate-600 w-32 text-right">{note}</span>
        </div>
      </div>
    </div>
  );
}
