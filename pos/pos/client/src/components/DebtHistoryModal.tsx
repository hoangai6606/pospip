import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface DebtHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: {
    id: number;
    name: string;
    phone: string | null;
  } | null;
}

export default function DebtHistoryModal({ isOpen, onClose, customer }: DebtHistoryModalProps) {
  const { data } = useQuery({
    queryKey: ["/api/customers", customer?.id],
    queryFn: async () => {
      if (!customer?.id) return null;
      const res = await fetch(`/api/customers/${customer.id}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch customer details");
      return await res.json();
    },
    enabled: !!customer?.id,
  });

  if (!customer) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Lịch sử công nợ</DialogTitle>
          <DialogDescription>
            {customer.name} {customer.phone && `- ${customer.phone}`}
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="orders" className="mt-4">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="orders">Đơn hàng công nợ</TabsTrigger>
            <TabsTrigger value="payments">Lịch sử trả nợ</TabsTrigger>
          </TabsList>

          <TabsContent value="orders" className="mt-4">
            {data?.debtOrders?.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mã đơn</TableHead>
                    <TableHead>Ngày tạo</TableHead>
                    <TableHead className="text-right">Tổng tiền</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.debtOrders.map((order: any) => (
                    <TableRow key={order.id}>
                      <TableCell className="font-medium">{order.id}</TableCell>
                      <TableCell>{new Date(order.createdAt).toLocaleDateString("vi-VN")}</TableCell>
                      <TableCell className="text-right font-bold">
                        {order.total.toLocaleString("vi-VN")}đ
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-slate-50 font-semibold">
                    <TableCell colSpan={2} className="text-right">Tổng:</TableCell>
                    <TableCell className="text-right text-teal-600">
                      {data.debtOrders.reduce((sum: number, o: any) => sum + o.total, 0).toLocaleString("vi-VN")}đ
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            ) : (
              <p className="text-slate-500 text-center py-4">Chưa có đơn hàng công nợ</p>
            )}
          </TabsContent>

          <TabsContent value="payments" className="mt-4">
            {data?.paymentHistory?.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ngày trả</TableHead>
                    <TableHead>Số tiền</TableHead>
                    <TableHead>Ghi chú</TableHead>
                    <TableHead>Người tạo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.paymentHistory.map((payment: any) => (
                    <TableRow key={payment.id}>
                      <TableCell>{new Date(payment.createdAt).toLocaleString("vi-VN")}</TableCell>
                      <TableCell className="text-right font-bold text-green-600">
                        {payment.amount.toLocaleString("vi-VN")}đ
                      </TableCell>
                      <TableCell className="text-slate-600">{payment.note || "-"}</TableCell>
                      <TableCell className="text-slate-600">{payment.createdByName || "-"}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-slate-50 font-semibold">
                    <TableCell colSpan={1} className="text-right">Tổng đã trả:</TableCell>
                    <TableCell className="text-right text-green-600">
                      {data.paymentHistory.reduce((sum: number, p: any) => sum + p.amount, 0).toLocaleString("vi-VN")}đ
                    </TableCell>
                    <TableCell colSpan={2}></TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            ) : (
              <p className="text-slate-500 text-center py-4">Chưa có lịch sử trả nợ</p>
            )}
          </TabsContent>
        </Tabs>

        {data && (
          <div className="mt-4 p-3 bg-blue-50 rounded-lg">
            <div className="flex justify-between items-center">
              <span className="text-slate-700">Còn nợ:</span>
              <span className="text-lg font-bold text-orange-600">
                {(data.remainingDebt || 0).toLocaleString("vi-VN")}đ
              </span>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
