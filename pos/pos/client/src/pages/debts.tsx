import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import MainLayout from "@/components/MainLayout";
import DebtPaymentModal from "@/components/DebtPaymentModal";
import DebtHistoryModal from "@/components/DebtHistoryModal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search, DollarSign, History, FileText } from "lucide-react";

export default function Debts() {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  // Fetch customers with debt
  const { data: customers = [], refetch } = useQuery({
    queryKey: ["/api/customers", { debtOnly: true, q: searchTerm }],
    queryFn: async () => {
      const params = new URLSearchParams({ debtOnly: "true" });
      if (searchTerm) params.append("q", searchTerm);
      const res = await fetch(`/api/customers?${params}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch customers");
      return await res.json();
    },
  });

  // Calculate totals
  const customersWithDebt = customers.filter((c: any) => (c.totalDebt || 0) > (c.totalPaid || 0));
  const totalDebt = customersWithDebt.reduce((sum: number, c: any) => sum + ((c.totalDebt || 0) - (c.totalPaid || 0)), 0);
  const totalPaid = customersWithDebt.reduce((sum: number, c: any) => sum + (c.totalPaid || 0), 0);

  const handlePaymentSuccess = () => {
    refetch();
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3">
            <FileText className="w-8 h-8 text-orange-600" />
            Quản lý công nợ
          </h1>
          <p className="text-slate-600 mt-1">Theo dõi và thu hồi công nợ khách hàng</p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-3 gap-6">
          <Card className="bg-white border-slate-200">
            <CardContent className="pt-6">
              <p className="text-sm text-slate-600 mb-2">Tổng khách nợ</p>
              <p className="text-3xl font-bold text-slate-900">
                {customersWithDebt.length}
              </p>
            </CardContent>
          </Card>
          <Card className="bg-white border-slate-200">
            <CardContent className="pt-6">
              <p className="text-sm text-slate-600 mb-2">Tổng công nợ</p>
              <p className="text-3xl font-bold text-orange-600">
                {totalDebt.toLocaleString("vi-VN")}đ
              </p>
            </CardContent>
          </Card>
          <Card className="bg-white border-slate-200">
            <CardContent className="pt-6">
              <p className="text-sm text-slate-600 mb-2">Đã thu hồi</p>
              <p className="text-3xl font-bold text-green-600">
                {totalPaid.toLocaleString("vi-VN")}đ
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Search */}
        <Card className="bg-white border-slate-200">
          <CardContent className="pt-6">
            <div className="relative">
              <Search className="absolute left-3 top-3 w-5 h-5 text-slate-400" />
              <Input
                placeholder="Tìm theo tên hoặc SĐT khách hàng..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </CardContent>
        </Card>

        {/* Debts Table */}
        <Card className="bg-white border-slate-200">
          <CardHeader>
            <CardTitle>Danh sách công nợ</CardTitle>
          </CardHeader>
          <CardContent>
            {customersWithDebt.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Khách hàng</TableHead>
                    <TableHead>SĐT</TableHead>
                    <TableHead className="text-right">Tổng nợ</TableHead>
                    <TableHead className="text-right">Đã trả</TableHead>
                    <TableHead className="text-right">Còn nợ</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customersWithDebt.map((customer: any) => {
                    const remainingDebt = (customer.totalDebt || 0) - (customer.totalPaid || 0);
                    return (
                      <TableRow key={customer.id}>
                        <TableCell className="font-medium">{customer.name}</TableCell>
                        <TableCell>{customer.phone || "-"}</TableCell>
                        <TableCell className="text-right">
                          {(customer.totalDebt || 0).toLocaleString("vi-VN")}đ
                        </TableCell>
                        <TableCell className="text-right text-green-600">
                          {(customer.totalPaid || 0).toLocaleString("vi-VN")}đ
                        </TableCell>
                        <TableCell className="text-right font-bold text-orange-600">
                          {remainingDebt.toLocaleString("vi-VN")}đ
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            onClick={() => {
                              setSelectedCustomer(customer);
                              setIsPaymentModalOpen(true);
                            }}
                          >
                            <DollarSign className="w-4 h-4 mr-1" />
                            Trả nợ
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="ml-2"
                            onClick={() => {
                              setSelectedCustomer(customer);
                              setIsHistoryModalOpen(true);
                            }}
                          >
                            <History className="w-4 h-4 mr-1" />
                            Lịch sử
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-slate-500">
                <FileText className="w-12 h-12 mb-4 text-slate-300" />
                <p>Không có khách hàng nào có công nợ</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modals */}
      <DebtPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false);
          setSelectedCustomer(null);
        }}
        customer={selectedCustomer}
        onSuccess={handlePaymentSuccess}
      />

      <DebtHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => {
          setIsHistoryModalOpen(false);
          setSelectedCustomer(null);
        }}
        customer={selectedCustomer}
      />
    </MainLayout>
  );
}
