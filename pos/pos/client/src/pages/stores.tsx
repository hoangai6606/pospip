/**
 * Stores Management Page
 *
 * Allows tenant admins to manage their stores.
 * Only accessible for multi-store tenants.
 */

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Building2, Plus, Pencil, Trash2, MapPin, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Store {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  isActive: boolean;
  orderCount: number;
  productCount: number;
  createdAt: string;
}

export default function StoresPage() {
  const { isAdmin, tenantType } = useAuth();
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    address: "",
    phone: "",
  });

  useEffect(() => {
    if (tenantType !== "multi_store") return;
    fetchStores();
  }, [tenantType]);

  const fetchStores = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/stores", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setStores(data.stores || []);
      }
    } catch (error) {
      console.error("Error fetching stores:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = () => {
    setEditingStore(null);
    setFormData({ name: "", address: "", phone: "" });
    setDialogOpen(true);
  };

  const handleEdit = (store: Store) => {
    setEditingStore(store);
    setFormData({
      name: store.name,
      address: store.address || "",
      phone: store.phone || "",
    });
    setDialogOpen(true);
  };

  const handleDelete = async (storeId: string) => {
    if (!confirm("Bạn có chắc chắn muốn xóa cửa hàng này?")) return;

    try {
      const res = await fetch(`/api/stores/${storeId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (res.ok) {
        fetchStores();
      } else {
        const data = await res.json();
        alert(data.message || "Không thể xóa cửa hàng");
      }
    } catch (error) {
      console.error("Error deleting store:", error);
    }
  };

  const handleSubmit = async () => {
    try {
      const url = editingStore
        ? `/api/stores/${editingStore.id}`
        : "/api/stores";

      const res = await fetch(url, {
        method: editingStore ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(formData),
      });

      if (res.ok) {
        setDialogOpen(false);
        fetchStores();
      } else {
        const data = await res.json();
        alert(data.message || "Không thể lưu cửa hàng");
      }
    } catch (error) {
      console.error("Error saving store:", error);
    }
  };

  if (tenantType !== "multi_store") {
    return (
      <div className="p-8">
        <h1 className="text-2xl font-bold text-gray-800">Quản lý cửa hàng</h1>
        <p className="mt-4 text-gray-600">
          Tính năng này chỉ dành cho gói Multi-Store.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="p-8">
        <div className="animate-pulse">Đang tải...</div>
      </div>
    );
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Quản lý cửa hàng</h1>
          <p className="text-gray-600">Quản lý các chi nhánh của bạn</p>
        </div>
        {isAdmin && (
          <Button onClick={handleCreate} className="bg-teal-500 hover:bg-teal-600">
            <Plus className="w-4 h-4 mr-2" />
            Thêm cửa hàng
          </Button>
        )}
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tên cửa hàng</TableHead>
              <TableHead>Địa chỉ</TableHead>
              <TableHead>Điện thoại</TableHead>
              <TableHead className="text-center">Đơn hàng</TableHead>
              <TableHead className="text-center">Sản phẩm</TableHead>
              <TableHead className="text-center">Trạng thái</TableHead>
              {isAdmin && <TableHead className="text-right">Thao tác</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {stores.length === 0 ? (
              <TableRow>
                <TableCell colSpan={isAdmin ? 7 : 6} className="text-center text-gray-500 py-8">
                  Chưa có cửa hàng nào.{" "}
                  {isAdmin && "Nhấn 'Thêm cửa hàng' để tạo chi nhánh đầu tiên."}
                </TableCell>
              </TableRow>
            ) : (
              stores.map((store) => (
                <TableRow key={store.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-teal-600" />
                      {store.name}
                    </div>
                  </TableCell>
                  <TableCell>
                    {store.address ? (
                      <div className="flex items-center gap-1 text-sm text-gray-600">
                        <MapPin className="w-3 h-3" />
                        {store.address}
                      </div>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {store.phone ? (
                      <div className="flex items-center gap-1 text-sm text-gray-600">
                        <Phone className="w-3 h-3" />
                        {store.phone}
                      </div>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </TableCell>
                  <TableCell className="text-center">{store.orderCount}</TableCell>
                  <TableCell className="text-center">{store.productCount}</TableCell>
                  <TableCell className="text-center">
                    <span
                      className={`inline-flex px-2 py-1 text-xs rounded-full ${
                        store.isActive
                          ? "bg-green-100 text-green-800"
                          : "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {store.isActive ? "Hoạt động" : "Ngừng hoạt động"}
                    </span>
                  </TableCell>
                  {isAdmin && (
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(store)}
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        {stores.length > 1 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(store.id)}
                            className="text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingStore ? "Sửa cửa hàng" : "Thêm cửa hàng mới"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="name">Tên cửa hàng *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                placeholder="VD: Chi nhánh Quận 1"
              />
            </div>
            <div>
              <Label htmlFor="address">Địa chỉ</Label>
              <Input
                id="address"
                value={formData.address}
                onChange={(e) =>
                  setFormData({ ...formData, address: e.target.value })
                }
                placeholder="Địa chỉ cửa hàng"
              />
            </div>
            <div>
              <Label htmlFor="phone">Điện thoại</Label>
              <Input
                id="phone"
                value={formData.phone}
                onChange={(e) =>
                  setFormData({ ...formData, phone: e.target.value })
                }
                placeholder="Số điện thoại"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Hủy
            </Button>
            <Button onClick={handleSubmit} disabled={!formData.name}>
              {editingStore ? "Lưu" : "Tạo"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
