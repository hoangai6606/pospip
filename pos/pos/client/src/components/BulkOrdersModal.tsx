import { useState } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Upload, Download, Check, AlertCircle, X } from "lucide-react";
import { queryClient } from "@/lib/queryClient";
import type { BulkOrderItem, BulkOrderResult } from "@/shared/schema";

interface BulkOrdersModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ImportResult {
  success: boolean;
  importedCount: number;
  failedCount: number;
  errors: Array<{ row: number; message: string; sku: string }>;
  importedOrders: Array<{
    orderId: string;
    externalOrderId?: string;
    itemCount: number;
    total: number;
  }>;
}

export default function BulkOrdersModal({ isOpen, onClose }: BulkOrdersModalProps) {
  const { toast } = useToast();
  const [items, setItems] = useState<BulkOrderItem[]>([]);
  const [fileName, setFileName] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setImportResult(null);

    const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');

    if (isExcel) {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const data = event.target?.result;
          const workbook = XLSX.read(data, { type: 'binary' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const jsonData = XLSX.utils.sheet_to_json(worksheet, { raw: false }) as any[];

          const parsedItems = parseExcelData(jsonData);
          setItems(parsedItems);

          toast({
            title: "Thành công",
            description: `Đã đọc ${parsedItems.length} dòng từ file Excel`,
          });
        } catch (error: any) {
          toast({
            title: "Lỗi",
            description: `Không thể đọc file Excel: ${error.message}`,
            variant: "destructive",
          });
        }
      };
      reader.readAsBinaryString(file);
    } else {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          const parsedItems = parseExcelData(results.data as any[]);
          setItems(parsedItems);
          toast({
            title: "Thành công",
            description: `Đã đọc ${parsedItems.length} dòng từ file CSV`,
          });
        },
        error: (error: any) => {
          toast({
            title: "Lỗi",
            description: `Không thể đọc file: ${error.message}`,
            variant: "destructive",
          });
        },
      });
    }
  };

  const parseExcelData = (data: any[]): BulkOrderItem[] => {
    return data.map((row, idx) => {
      // Normalize column names (handle Vietnamese/English variations)
      const normalizeKey = (key: string) => key?.toLowerCase().replace(/[_-]/g, ' ').trim();

      const findValue = (keys: string[]) => {
        for (const k of keys) {
          for (const rowKey of Object.keys(row)) {
            if (normalizeKey(rowKey) === normalizeKey(k)) {
              return row[rowKey];
            }
          }
        }
        return undefined;
      };

      // Parse quantity and price as numbers
      const parseNum = (val: any) => {
        if (typeof val === 'number') return val;
        if (!val) return 0;
        const parsed = parseFloat(String(val).replace(/[,\s]/g, ''));
        return isNaN(parsed) ? 0 : parsed;
      };

      // Get values with flexible column name matching
      const orderId = findValue(['ma don', 'mã đơn', 'order id', 'orderid', 'order_id']);
      const sku = findValue(['sku', 'ma sp', 'mã sp']) || '';
      const quantity = parseNum(findValue(['so luong', 'số lượng', 'quantity', 'qty', 'sl'])) || 1;
      const price = parseNum(findValue(['don gia', 'đơn giá', 'price', 'gia'])) || 0;
      const customerName = findValue(['ten khach', 'tên khách', 'customer name', 'customer', 'khach hang']);
      const customerPhone = findValue(['sdt', 'dien thoai', 'điện thoại', 'phone', 'telephone']);
      const paymentMethod = findValue(['phuong thuc thanh toan', 'phương thức thanh toán', 'payment method', 'payment', 'pttt']);
      const notes = findValue(['ghi chu', 'ghi chú', 'notes', 'note']);
      
      // New fields: orderDate, source, paidAmount
      const orderDate = findValue(['ngay dat', 'ngày đặt', 'ngay', 'ngày', 'date', 'order date', 'created_at']);
      const sourceRaw = findValue(['kenh ban', 'kênh bán', 'nguon', 'nguồn', 'source', 'channel']);
      const paidAmountRaw = findValue(['da thanh toan', 'đã thanh toán', 'paid', 'paid amount', 'tien tra', 'tiền trả']);

      // Normalize payment method
      let normalizedPaymentMethod: "cash" | "card" | "transfer" | "debt" | "cod" | undefined = undefined;
      if (paymentMethod) {
        const pm = String(paymentMethod).toLowerCase();
        if (pm.includes('tien mat') || pm.includes('tiền mặt') || pm.includes('cash')) {
          normalizedPaymentMethod = 'cash';
        } else if (pm.includes('the') || pm.includes('thẻ') || pm.includes('card')) {
          normalizedPaymentMethod = 'card';
        } else if (pm.includes('chuyen khoan') || pm.includes('chuyển khoản') || pm.includes('transfer') || pm.includes('banking')) {
          normalizedPaymentMethod = 'transfer';
        } else if (pm.includes('cong no') || pm.includes('công nợ') || pm.includes('debt') || pm.includes('no')) {
          normalizedPaymentMethod = 'debt';
        } else if (pm.includes('cod')) {
          normalizedPaymentMethod = 'cod';
        }
      }
      
      // Normalize source
      let normalizedSource: "POS" | "Shopee" | "Website" | "Other" | undefined = undefined;
      if (sourceRaw) {
        const src = String(sourceRaw).toLowerCase();
        if (src.includes('shopee')) {
          normalizedSource = 'Shopee';
        } else if (src.includes('website') || src.includes('web')) {
          normalizedSource = 'Website';
        } else if (src.includes('pos')) {
          normalizedSource = 'POS';
        } else {
          normalizedSource = 'Other';
        }
      }

      return {
        orderId: orderId ? String(orderId).trim() : undefined,
        sku: String(sku).trim(),
        quantity: Math.max(1, Math.floor(quantity)),
        price: Math.max(0, Math.floor(price)),
        customerName: customerName ? String(customerName).trim() : undefined,
        customerPhone: customerPhone ? String(customerPhone).trim() : undefined,
        paymentMethod: normalizedPaymentMethod,
        notes: notes ? String(notes).trim() : undefined,
        orderDate: orderDate ? String(orderDate).trim() : undefined,
        source: normalizedSource,
        paidAmount: paidAmountRaw ? parseNum(paidAmountRaw) : undefined,
      };
    }).filter(item => item.sku); // Filter out rows without SKU
  };

  const handleImport = async () => {
    if (items.length === 0) {
      toast({
        title: "Lỗi",
        description: "Vui lòng chọn file để import",
        variant: "destructive",
      });
      return;
    }

    setIsImporting(true);

    try {
      const response = await fetch("/api/orders/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ items }),
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.message || "Import thất bại");
      }

      const result: ImportResult = await response.json();
      setImportResult(result);

      // Refresh queries
      await queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/products"] });

      if (result.failedCount === 0) {
        toast({
          title: "✓ Import thành công",
          description: `Đã tạo ${result.importedOrders.length} đơn hàng`,
        });
      } else {
        toast({
          title: "⚠ Import hoàn thành (có lỗi)",
          description: `${result.importedCount} thành công, ${result.failedCount} lỗi`,
          variant: "destructive",
        });
      }
    } catch (error: any) {
      console.error("[Bulk Orders Import] Error:", error);
      toast({
        title: "✗ Lỗi",
        description: error.message || "Import thất bại",
        variant: "destructive",
      });
    } finally {
      setIsImporting(false);
    }
  };

  const downloadTemplate = () => {
    const sampleData = [
      {
        "Mã đơn": "DH001",
        "SKU": "SKU001",
        "Số lượng": 2,
        "Đơn giá": 100000,
        "Tên khách": "Nguyễn Văn A",
        "SĐT": "0901234567",
        "Ngày đặt": "25/12/2024",
        "Kênh bán": "Shopee",
        "Phương thức thanh toán": "transfer",
        "Đã thanh toán": 200000,
        "Ghi chú": "Giao nhanh",
      },
      {
        "Mã đơn": "DH001",
        "SKU": "SKU002",
        "Số lượng": 1,
        "Đơn giá": 150000,
        "Tên khách": "Nguyễn Văn A",
        "SĐT": "0901234567",
        "Ngày đặt": "25/12/2024",
        "Kênh bán": "Shopee",
        "Phương thức thanh toán": "transfer",
        "Đã thanh toán": "",
        "Ghi chú": "",
      },
      {
        "Mã đơn": "DH002",
        "SKU": "SKU003",
        "Số lượng": 3,
        "Đơn giá": 50000,
        "Tên khách": "Trần Thị B",
        "SĐT": "0987654321",
        "Ngày đặt": "26/12/2024",
        "Kênh bán": "Website",
        "Phương thức thanh toán": "debt",
        "Đã thanh toán": 100000,
        "Ghi chú": "Công nợ",
      },
    ];

    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "DonHang");
    XLSX.writeFile(wb, "template-don-hang-loat.xlsx");
  };

  const reset = () => {
    setItems([]);
    setFileName("");
    setImportResult(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  // Preview grouped orders
  const groupedOrders = items.reduce((acc, item) => {
    const key = item.orderId || `__auto_${items.indexOf(item)}`;
    if (!acc.has(key)) acc.set(key, []);
    acc.get(key)!.push(item);
    return acc;
  }, new Map<string, BulkOrderItem[]>());

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">Bán Hàng Loạt - Import Đơn Hàng</DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4 py-4">
          {/* File Upload Section */}
          {!importResult && (
            <>
              <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center hover:border-slate-400 transition">
                <Upload className="w-10 h-10 mx-auto text-slate-400 mb-2" />
                <p className="text-sm text-slate-600 mb-3">Chọn file Excel/CSV chứa đơn hàng</p>
                <Input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={handleFileSelect}
                  className="hidden"
                  id="bulk-order-upload"
                />
                <label htmlFor="bulk-order-upload">
                  <Button asChild variant="outline" className="cursor-pointer">
                    <span>Chọn File</span>
                  </Button>
                </label>
              </div>

              {/* Template Download */}
              <div className="flex justify-center">
                <Button
                  onClick={downloadTemplate}
                  variant="outline"
                  className="flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Tải Template Excel
                </Button>
              </div>

              {/* File Info */}
              {fileName && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-sm font-medium text-blue-900">
                    File: {fileName} ({items.length} dòng)
                  </p>
                  <p className="text-xs text-teal-700 mt-1">
                    {groupedOrders.size} đơn hàng sẽ được tạo
                  </p>
                </div>
              )}

              {/* Preview */}
              {items.length > 0 && (
                <div className="border rounded-lg">
                  <div className="bg-slate-100 px-3 py-2 border-b font-medium text-sm">
                    Xem trước dữ liệu ({items.length} dòng)
                  </div>
                  <div className="max-h-64 overflow-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 sticky top-0">
                        <tr>
                          <th className="px-2 py-1 text-left border">Mã đơn</th>
                          <th className="px-2 py-1 text-left border">SKU</th>
                          <th className="px-2 py-1 text-right border">SL</th>
                          <th className="px-2 py-1 text-right border">Đơn giá</th>
                          <th className="px-2 py-1 text-left border">Ngày đặt</th>
                          <th className="px-2 py-1 text-left border">Kênh</th>
                          <th className="px-2 py-1 text-left border">Thanh toán</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.slice(0, 20).map((item, idx) => (
                          <tr key={idx} className="hover:bg-slate-50">
                            <td className="px-2 py-1 border">{item.orderId || '-'}</td>
                            <td className="px-2 py-1 border">{item.sku}</td>
                            <td className="px-2 py-1 border text-right">{item.quantity}</td>
                            <td className="px-2 py-1 border text-right">{item.price.toLocaleString('vi-VN')}đ</td>
                            <td className="px-2 py-1 border">{item.orderDate || '-'}</td>
                            <td className="px-2 py-1 border">{item.source || '-'}</td>
                            <td className="px-2 py-1 border">{item.paymentMethod || '-'}</td>
                          </tr>
                        ))}
                        {items.length > 20 && (
                          <tr>
                            <td colSpan={7} className="px-2 py-1 text-center text-slate-500 italic">
                              ... và {items.length - 20} dòng khác
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Instructions */}
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-xs text-yellow-900">
                <p className="font-semibold mb-1">Hướng dẫn:</p>
                <ul className="space-y-1 ml-4 list-disc">
                  <li><strong>Mã đơn:</strong> Cùng mã đơn = gộp thành 1 đơn hàng nhiều sản phẩm</li>
                  <li><strong>SKU:</strong> Phải tồn tại trong hệ thống</li>
                  <li><strong>Số lượng, Đơn giá:</strong> Phải là số nguyên dương</li>
                  <li><strong>Ngày đặt:</strong> Định dạng dd/mm/yyyy hoặc DDMMYYYY (VD: 25/12/2024 hoặc 25122024)</li>
                  <li><strong>Kênh bán:</strong> Shopee, Website, POS, hoặc Other</li>
                  <li><strong>Thanh toán:</strong> cash, card, transfer, debt (công nợ), cod</li>
                  <li><strong>Đã thanh toán:</strong> Số tiền đã trả (cho đơn công nợ)</li>
                  <li>Hệ thống sẽ tự động trừ tồn kho sau khi import</li>
                </ul>
              </div>
            </>
          )}

          {/* Import Result */}
          {importResult && (
            <div className={`border-2 rounded-lg ${
              importResult.failedCount === 0 ? "border-green-200 bg-green-50" : "border-orange-200 bg-orange-50"
            }`}>
              <div className="px-4 py-3 border-b">
                <div className="flex items-center gap-2">
                  {importResult.failedCount === 0 ? (
                    <>
                      <Check className="w-5 h-5 text-green-600" />
                      <span className="font-bold text-green-700">Import Thành Công</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-5 h-5 text-orange-600" />
                      <span className="font-bold text-orange-700">Import Hoàn Thành (Có Lỗi)</span>
                    </>
                  )}
                </div>
              </div>
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-green-100 rounded p-3 text-center">
                    <p className="text-xs text-slate-600">Thành công</p>
                    <p className="text-xl font-bold text-green-600">{importResult.importedCount}</p>
                  </div>
                  <div className="bg-orange-100 rounded p-3 text-center">
                    <p className="text-xs text-slate-600">Lỗi</p>
                    <p className="text-xl font-bold text-orange-600">{importResult.failedCount}</p>
                  </div>
                  <div className="bg-blue-100 rounded p-3 text-center">
                    <p className="text-xs text-slate-600">Đơn hàng</p>
                    <p className="text-xl font-bold text-teal-600">{importResult.importedOrders.length}</p>
                  </div>
                </div>

                {/* Imported Orders List */}
                {importResult.importedOrders.length > 0 && (
                  <div>
                    <p className="text-sm font-medium mb-2">Đơn hàng đã tạo:</p>
                    <div className="max-h-32 overflow-auto bg-white rounded border p-2 text-xs">
                      {importResult.importedOrders.map((order, idx) => (
                        <div key={idx} className="flex justify-between py-1 border-b last:border-0">
                          <span>{order.orderId} {order.externalOrderId ? `(${order.externalOrderId})` : ''}</span>
                          <span>{order.itemCount} sp - {order.total.toLocaleString('vi-VN')}đ</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Errors */}
                {importResult.errors.length > 0 && (
                  <div className="bg-red-50 border border-red-200 rounded p-2 max-h-32 overflow-auto">
                    <p className="text-sm font-medium text-red-900 mb-1">Lỗi chi tiết:</p>
                    <ul className="space-y-1">
                      {importResult.errors.slice(0, 20).map((err, idx) => (
                        <li key={idx} className="text-xs text-red-800">
                          Dòng {err.row}: {err.message}
                        </li>
                      ))}
                      {importResult.errors.length > 20 && (
                        <li className="text-xs text-red-700">
                          ... và {importResult.errors.length - 20} lỗi khác
                        </li>
                      )}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          {importResult ? (
            <>
              <Button onClick={reset} variant="outline">
                Import File Khác
              </Button>
              <Button onClick={handleClose}>
                Đóng
              </Button>
            </>
          ) : (
            <>
              <Button onClick={handleClose} variant="outline" disabled={isImporting}>
                Hủy
              </Button>
              <Button
                onClick={handleImport}
                disabled={items.length === 0 || isImporting}
              >
                {isImporting ? "Đang import..." : `Import ${items.length} dòng`}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
