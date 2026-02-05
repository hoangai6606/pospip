/**
 * Super Admin Portal Page
 *
 * This page is only accessible to Super Admin users (software owner).
 * It has two tabs:
 * 1. "Tài khoản" - Manage Super Admin accounts
 * 2. "Quản trị viên" - Manage tenants (customers who purchased PosPip packages)
 */

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Shield, Plus, Building2, Users, Package, TrendingUp, AlertCircle, CheckCircle, XCircle, Key, Trash2, UserCircle } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";

interface Tenant {
  id: string;
  name: string;
  type: "single_store" | "multi_store";
  status: "active" | "suspended" | "expired";
  maxStores: number;
  maxUsers: number;
  expiresAt: string | null;
  createdAt: string;
  storeCount: number;
  userCount: number;
}

interface Store {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
}

interface TenantDetail {
  tenant: Tenant;
  settings: any;
  stores: Store[];
  users: any[];
}

interface SuperAdminAccount {
  id: string;
  username: string;
  name: string;
  email: string;
  createdAt: string;
}

type TabType = "accounts" | "administrators";

export default function SuperAdminPage() {
  const { isSuperAdmin, user: currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>("accounts");

  // Accounts Tab State
  const [accounts, setAccounts] = useState<SuperAdminAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [createAccountDialogOpen, setCreateAccountDialogOpen] = useState(false);
  const [changePasswordDialogOpen, setChangePasswordDialogOpen] = useState(false);
  const [selectedAccountForPassword, setSelectedAccountForPassword] = useState<SuperAdminAccount | null>(null);
  const [newAccountForm, setNewAccountForm] = useState({
    username: "",
    password: "",
    name: "",
    email: "",
  });
  const [newPasswordForm, setNewPasswordForm] = useState({ newPassword: "", confirmPassword: "" });
  const [accountError, setAccountError] = useState("");

  // Administrators Tab State (Tenants)
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [tenantsLoading, setTenantsLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);
  const [tenantDetail, setTenantDetail] = useState<TenantDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [summary, setSummary] = useState({
    totalTenants: 0,
    activeTenants: 0,
    suspendedTenants: 0,
    singleStoreTenants: 0,
    multiStoreTenants: 0,
    totalStores: 0,
    totalUsers: 0,
  });
  const [changeTenantPasswordDialogOpen, setChangeTenantPasswordDialogOpen] = useState(false);
  const [tenantPasswordForm, setTenantPasswordForm] = useState({ newPassword: "", confirmPassword: "" });
  const [tenantPasswordError, setTenantPasswordError] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    type: "single_store" as "single_store" | "multi_store",
    maxUsers: "5",
    adminUsername: "",
    adminPassword: "",
    adminEmail: "",
    adminName: "",
  });

  useEffect(() => {
    if (!isSuperAdmin) return;
    if (activeTab === "accounts") {
      fetchAccounts();
    } else {
      fetchSummary();
      fetchTenants();
    }
  }, [isSuperAdmin, activeTab]);

  // ==================== ACCOUNTS TAB ====================

  const fetchAccounts = async () => {
    setAccountsLoading(true);
    try {
      const res = await fetch("/api/super-admin/accounts", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setAccounts(data.accounts || []);
      }
    } catch (error) {
      console.error("Error fetching accounts:", error);
    } finally {
      setAccountsLoading(false);
    }
  };

  const handleCreateAccount = async () => {
    setAccountError("");
    if (!newAccountForm.username || !newAccountForm.password) {
      setAccountError("Vui lòng nhập tên đăng nhập và mật khẩu");
      return;
    }
    if (newAccountForm.password.length < 6) {
      setAccountError("Mật khẩu phải có ít nhất 6 ký tự");
      return;
    }

    try {
      const res = await fetch("/api/super-admin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          username: newAccountForm.username,
          password: newAccountForm.password,
          name: newAccountForm.name,
          email: newAccountForm.email,
        }),
      });

      if (res.ok) {
        setCreateAccountDialogOpen(false);
        setNewAccountForm({ username: "", password: "", name: "", email: "" });
        fetchAccounts();
      } else {
        const data = await res.json();
        setAccountError(data.message || "Không thể tạo tài khoản");
      }
    } catch (error) {
      console.error("Error creating account:", error);
      setAccountError("Lỗi khi tạo tài khoản");
    }
  };

  const handleDeleteAccount = async (id: string, username: string) => {
    if (!confirm(`Xóa tài khoản Super Admin "${username}"?`)) return;

    try {
      const res = await fetch(`/api/super-admin/accounts/${id}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (res.ok) {
        fetchAccounts();
      } else {
        const data = await res.json();
        alert(data.message || "Không thể xóa tài khoản");
      }
    } catch (error) {
      console.error("Error deleting account:", error);
    }
  };

  const openChangePasswordDialog = (account: SuperAdminAccount) => {
    setSelectedAccountForPassword(account);
    setNewPasswordForm({ newPassword: "", confirmPassword: "" });
    setAccountError("");
    setChangePasswordDialogOpen(true);
  };

  const handleChangePassword = async () => {
    setAccountError("");
    if (!newPasswordForm.newPassword || !newPasswordForm.confirmPassword) {
      setAccountError("Vui lòng nhập mật khẩu mới và xác nhận");
      return;
    }
    if (newPasswordForm.newPassword.length < 6) {
      setAccountError("Mật khẩu phải có ít nhất 6 ký tự");
      return;
    }
    if (newPasswordForm.newPassword !== newPasswordForm.confirmPassword) {
      setAccountError("Mật khẩu không khớp");
      return;
    }

    try {
      const res = await fetch(`/api/super-admin/accounts/${selectedAccountForPassword?.id}/password`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ newPassword: newPasswordForm.newPassword }),
      });

      if (res.ok) {
        setChangePasswordDialogOpen(false);
        setSelectedAccountForPassword(null);
        alert("Đổi mật khẩu thành công!");
      } else {
        const data = await res.json();
        setAccountError(data.message || "Không thể đổi mật khẩu");
      }
    } catch (error) {
      console.error("Error changing password:", error);
      setAccountError("Lỗi khi đổi mật khẩu");
    }
  };

  // ==================== ADMINISTRATORS TAB (TENANTS) ====================

  const fetchSummary = async () => {
    try {
      const res = await fetch("/api/super-admin/summary", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setSummary(data.summary);
      }
    } catch (error) {
      console.error("Error fetching summary:", error);
    }
  };

  const fetchTenants = async () => {
    setTenantsLoading(true);
    try {
      const res = await fetch("/api/super-admin/tenants", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setTenants(data.tenants || []);
      }
    } catch (error) {
      console.error("Error fetching tenants:", error);
    } finally {
      setTenantsLoading(false);
    }
  };

  const fetchTenantDetails = async (tenantId: string) => {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenantId}`, {
        credentials: "include"
      });
      if (res.ok) {
        const data = await res.json();
        setTenantDetail(data);
        setSelectedTenant(data.tenant);
        setDetailDialogOpen(true);
      }
    } catch (error) {
      console.error("Error fetching tenant details:", error);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleCreate = () => {
    setFormData({
      name: "",
      type: "single_store",
      maxUsers: "5",
      adminUsername: "",
      adminPassword: "",
      adminEmail: "",
      adminName: "",
    });
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    try {
      const res = await fetch("/api/super-admin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: formData.name,
          type: formData.type,
          maxUsers: parseInt(formData.maxUsers),
          adminUser: {
            username: formData.adminUsername,
            password: formData.adminPassword,
            email: formData.adminEmail,
            name: formData.adminName,
          },
        }),
      });

      if (res.ok) {
        setDialogOpen(false);
        fetchTenants();
        fetchSummary();
      } else {
        const data = await res.json();
        alert(data.message || "Không thể tạo tenant");
      }
    } catch (error) {
      console.error("Error creating tenant:", error);
    }
  };

  const handleSuspend = async (tenantId: string) => {
    if (!confirm("Bạn có chắc chắn muốn ngưng hoạt động tenant này?")) return;

    try {
      const res = await fetch(`/api/super-admin/tenants/${tenantId}/suspend`, {
        method: "POST",
        credentials: "include",
      });

      if (res.ok) {
        fetchTenants();
        fetchSummary();
      }
    } catch (error) {
      console.error("Error suspending tenant:", error);
    }
  };

  const handleActivate = async (tenantId: string) => {
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenantId}/activate`, {
        method: "POST",
        credentials: "include",
      });

      if (res.ok) {
        fetchTenants();
        fetchSummary();
      }
    } catch (error) {
      console.error("Error activating tenant:", error);
    }
  };

  const handleUpgrade = async (tenantId: string) => {
    if (!confirm("Nâng cấp lên gói Multi-Store? Hành động này không thể hoàn tác.")) return;

    try {
      const res = await fetch(`/api/super-admin/tenants/${tenantId}/upgrade`, {
        method: "PUT",
        credentials: "include",
      });

      if (res.ok) {
        fetchTenants();
        fetchSummary();
      } else {
        const data = await res.json();
        alert(data.message || "Không thể nâng cấp");
      }
    } catch (error) {
      console.error("Error upgrading tenant:", error);
    }
  };

  const openChangeTenantPasswordDialog = (tenant: Tenant) => {
    setSelectedTenant(tenant);
    setTenantPasswordForm({ newPassword: "", confirmPassword: "" });
    setTenantPasswordError("");
    setChangeTenantPasswordDialogOpen(true);
  };

  const handleChangeTenantPassword = async () => {
    setTenantPasswordError("");
    if (!tenantPasswordForm.newPassword || !tenantPasswordForm.confirmPassword) {
      setTenantPasswordError("Vui lòng nhập mật khẩu mới và xác nhận");
      return;
    }
    if (tenantPasswordForm.newPassword.length < 6) {
      setTenantPasswordError("Mật khẩu phải có ít nhất 6 ký tự");
      return;
    }
    if (tenantPasswordForm.newPassword !== tenantPasswordForm.confirmPassword) {
      setTenantPasswordError("Mật khẩu không khớp");
      return;
    }

    try {
      const res = await fetch(`/api/super-admin/tenants/${selectedTenant?.id}/admin-password`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ newPassword: tenantPasswordForm.newPassword }),
      });

      if (res.ok) {
        setChangeTenantPasswordDialogOpen(false);
        setSelectedTenant(null);
        alert("Đổi mật khẩu admin thành công!");
      } else {
        const data = await res.json();
        setTenantPasswordError(data.message || "Không thể đổi mật khẩu");
      }
    } catch (error) {
      console.error("Error changing tenant admin password:", error);
      setTenantPasswordError("Lỗi khi đổi mật khẩu");
    }
  };

  // ==================== RENDER ====================

  if (!isSuperAdmin) {
    return (
      <div className="p-8">
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <Shield className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-800">Truy cập bị từ chối</h1>
            <p className="text-gray-600 mt-2">
              Trang này chỉ dành cho Super Admin (Quản trị viên hệ thống).
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Shield className="w-8 h-8 text-teal-600" />
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Quản Trị Hệ Thống</h1>
          <p className="text-gray-600">PosPip Super Admin Portal</p>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 mb-6 border-b">
        <button
          onClick={() => setActiveTab("accounts")}
          className={`px-6 py-3 font-medium transition-colors ${
            activeTab === "accounts"
              ? "border-b-2 border-teal-500 text-teal-600"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          Tài khoản
        </button>
        <button
          onClick={() => setActiveTab("administrators")}
          className={`px-6 py-3 font-medium transition-colors ${
            activeTab === "administrators"
              ? "border-b-2 border-teal-500 text-teal-600"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          Quản trị viên
        </button>
      </div>

      {/* ==================== ACCOUNTS TAB ==================== */}
      {activeTab === "accounts" && (
        <div className="space-y-6">
          {/* Header with Create Button */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold">Tài khoản Super Admin</h2>
              <p className="text-gray-600 text-sm">Quản lý các tài khoản truy cập trang quản trị hệ thống</p>
            </div>
            <Button onClick={() => setCreateAccountDialogOpen(true)} className="bg-teal-500 hover:bg-teal-600">
              <Plus className="w-4 h-4 mr-2" />
              Tạo Tài khoản
            </Button>
          </div>

          {/* Accounts Table */}
          <Card className="overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Username</TableHead>
                  <TableHead>Tên hiển thị</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Ngày tạo</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accountsLoading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8">Đang tải...</TableCell>
                  </TableRow>
                ) : accounts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-gray-500">
                      Chưa có tài khoản Super Admin nào
                    </TableCell>
                  </TableRow>
                ) : (
                  accounts.map((account) => (
                    <TableRow key={account.id}>
                      <TableCell className="font-medium">{account.username}</TableCell>
                      <TableCell>{account.name || "-"}</TableCell>
                      <TableCell>{account.email || "-"}</TableCell>
                      <TableCell>
                        {new Date(account.createdAt).toLocaleDateString("vi-VN")}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openChangePasswordDialog(account)}
                            className="text-teal-600 hover:text-teal-700"
                          >
                            <Key className="w-3 h-3 mr-1" />
                            Đổi mật khẩu
                          </Button>
                          {account.id !== currentUser?.id && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteAccount(account.id, account.username)}
                              className="text-red-600 hover:text-red-700"
                            >
                              <Trash2 className="w-3 h-3 mr-1" />
                              Xóa
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </div>
      )}

      {/* ==================== ADMINISTRATORS TAB (TENANTS) ==================== */}
      {activeTab === "administrators" && (
        <div className="space-y-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-lg shadow border-l-4 border-teal-500">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm">Tổng Tenants</p>
                  <p className="text-2xl font-bold">{summary.totalTenants}</p>
                </div>
                <Building2 className="w-8 h-8 text-teal-600" />
              </div>
            </div>
            <div className="bg-white p-4 rounded-lg shadow border-l-4 border-green-600">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm">Đang hoạt động</p>
                  <p className="text-2xl font-bold">{summary.activeTenants}</p>
                </div>
                <CheckCircle className="w-8 h-8 text-green-600" />
              </div>
            </div>
            <div className="bg-white p-4 rounded-lg shadow border-l-4 border-orange-600">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm">Tổng cửa hàng</p>
                  <p className="text-2xl font-bold">{summary.totalStores}</p>
                </div>
                <Package className="w-8 h-8 text-orange-600" />
              </div>
            </div>
            <div className="bg-white p-4 rounded-lg shadow border-l-4 border-purple-600">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm">Tổng người dùng</p>
                  <p className="text-2xl font-bold">{summary.totalUsers}</p>
                </div>
                <Users className="w-8 h-8 text-purple-600" />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold">Danh sách Tenants</h2>
              <p className="text-gray-600 text-sm">Quản lý các khách hàng mua gói dịch vụ PosPip</p>
            </div>
            <Button onClick={handleCreate} className="bg-teal-500 hover:bg-teal-600">
              <Plus className="w-4 h-4 mr-2" />
              Tạo Tenant mới
            </Button>
          </div>

          {/* Tenants Table */}
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tên doanh nghiệp</TableHead>
                  <TableHead>Loại gói</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-center">Cửa hàng</TableHead>
                  <TableHead className="text-center">Người dùng</TableHead>
                  <TableHead>Hạn dùng</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tenantsLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8">
                      Đang tải...
                    </TableCell>
                  </TableRow>
                ) : tenants.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-gray-500">
                      Chưa có tenant nào
                    </TableCell>
                  </TableRow>
                ) : (
                  tenants.map((tenant) => (
                    <TableRow
                      key={tenant.id}
                      className="cursor-pointer hover:bg-gray-50"
                      onClick={(e) => {
                        if ((e.target as HTMLElement).closest('button')) return;
                        fetchTenantDetails(tenant.id);
                      }}
                    >
                      <TableCell className="font-medium">{tenant.name}</TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex px-2 py-1 text-xs rounded-full ${
                            tenant.type === "multi_store"
                              ? "bg-purple-100 text-purple-800"
                              : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {tenant.type === "multi_store" ? "Multi-Store" : "Single-Store"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {tenant.status === "active" && (
                            <CheckCircle className="w-4 h-4 text-green-600" />
                          )}
                          {tenant.status === "suspended" && (
                            <XCircle className="w-4 h-4 text-red-600" />
                          )}
                          {tenant.status === "expired" && (
                            <AlertCircle className="w-4 h-4 text-orange-600" />
                          )}
                          <span className="capitalize">{tenant.status}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-center">{tenant.storeCount}</TableCell>
                      <TableCell className="text-center">{tenant.userCount}</TableCell>
                      <TableCell>
                        {tenant.expiresAt
                          ? new Date(tenant.expiresAt).toLocaleDateString("vi-VN")
                          : "Vĩnh viễn"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => fetchTenantDetails(tenant.id)}
                            className="text-teal-600 hover:text-teal-700"
                          >
                            Xem chi tiết
                          </Button>
                          {tenant.type === "single_store" && tenant.status === "active" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleUpgrade(tenant.id)}
                              className="text-purple-600 border-purple-600"
                            >
                              <TrendingUp className="w-3 h-3 mr-1" />
                              Nâng cấp
                            </Button>
                          )}
                          {tenant.status === "active" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleSuspend(tenant.id)}
                              className="text-orange-600 border-orange-600"
                            >
                              Ngưng
                            </Button>
                          )}
                          {tenant.status === "suspended" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleActivate(tenant.id)}
                              className="text-green-600 border-green-600"
                            >
                              Kích hoạt
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* ==================== DIALOGS ==================== */}

      {/* Create Super Admin Account Dialog */}
      <Dialog open={createAccountDialogOpen} onOpenChange={setCreateAccountDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tạo Tài khoản Super Admin</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {accountError && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-600">
                {accountError}
              </div>
            )}
            <div>
              <Label htmlFor="acc-username">Tên đăng nhập *</Label>
              <Input
                id="acc-username"
                value={newAccountForm.username}
                onChange={(e) => setNewAccountForm({ ...newAccountForm, username: e.target.value })}
                placeholder="admin"
              />
            </div>
            <div>
              <Label htmlFor="acc-password">Mật khẩu *</Label>
              <Input
                id="acc-password"
                type="password"
                value={newAccountForm.password}
                onChange={(e) => setNewAccountForm({ ...newAccountForm, password: e.target.value })}
                placeholder="••••••••"
              />
            </div>
            <div>
              <Label htmlFor="acc-name">Tên hiển thị</Label>
              <Input
                id="acc-name"
                value={newAccountForm.name}
                onChange={(e) => setNewAccountForm({ ...newAccountForm, name: e.target.value })}
                placeholder="Admin User"
              />
            </div>
            <div>
              <Label htmlFor="acc-email">Email</Label>
              <Input
                id="acc-email"
                type="email"
                value={newAccountForm.email}
                onChange={(e) => setNewAccountForm({ ...newAccountForm, email: e.target.value })}
                placeholder="admin@example.com"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateAccountDialogOpen(false)}>
              Hủy
            </Button>
            <Button
              onClick={handleCreateAccount}
              disabled={!newAccountForm.username || !newAccountForm.password}
            >
              Tạo Tài khoản
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change Super Admin Password Dialog */}
      <Dialog open={changePasswordDialogOpen} onOpenChange={setChangePasswordDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Đổi Mật Khẩu</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <p className="text-sm text-gray-600">
              Tài khoản: <strong>{selectedAccountForPassword?.username}</strong>
            </p>
            {accountError && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-600">
                {accountError}
              </div>
            )}
            <div>
              <Label htmlFor="new-password">Mật khẩu mới *</Label>
              <Input
                id="new-password"
                type="password"
                value={newPasswordForm.newPassword}
                onChange={(e) => setNewPasswordForm({ ...newPasswordForm, newPassword: e.target.value })}
                placeholder="••••••••"
              />
            </div>
            <div>
              <Label htmlFor="confirm-password">Xác nhận mật khẩu *</Label>
              <Input
                id="confirm-password"
                type="password"
                value={newPasswordForm.confirmPassword}
                onChange={(e) => setNewPasswordForm({ ...newPasswordForm, confirmPassword: e.target.value })}
                placeholder="••••••••"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangePasswordDialogOpen(false)}>
              Hủy
            </Button>
            <Button onClick={handleChangePassword}>
              Đổi Mật Khẩu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change Tenant Admin Password Dialog */}
      <Dialog open={changeTenantPasswordDialogOpen} onOpenChange={setChangeTenantPasswordDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Đổi Mật Khẩu Admin Tenant</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <p className="text-sm text-gray-600">
              Tenant: <strong>{selectedTenant?.name}</strong>
            </p>
            {tenantPasswordError && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-600">
                {tenantPasswordError}
              </div>
            )}
            <div>
              <Label htmlFor="tenant-new-password">Mật khẩu mới *</Label>
              <Input
                id="tenant-new-password"
                type="password"
                value={tenantPasswordForm.newPassword}
                onChange={(e) => setTenantPasswordForm({ ...tenantPasswordForm, newPassword: e.target.value })}
                placeholder="••••••••"
              />
            </div>
            <div>
              <Label htmlFor="tenant-confirm-password">Xác nhận mật khẩu *</Label>
              <Input
                id="tenant-confirm-password"
                type="password"
                value={tenantPasswordForm.confirmPassword}
                onChange={(e) => setTenantPasswordForm({ ...tenantPasswordForm, confirmPassword: e.target.value })}
                placeholder="••••••••"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangeTenantPasswordDialogOpen(false)}>
              Hủy
            </Button>
            <Button onClick={handleChangeTenantPassword}>
              Đổi Mật Khẩu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Tenant Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tạo Tenant mới</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="name">Tên doanh nghiệp *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="VD: Công ty ABC"
              />
            </div>
            <div>
              <Label htmlFor="type">Loại gói *</Label>
              <Select
                value={formData.type}
                onValueChange={(value) =>
                  setFormData({ ...formData, type: value as "single_store" | "multi_store" })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="single_store">Single-Store (1 cửa hàng)</SelectItem>
                  <SelectItem value="multi_store">Multi-Store (Nhiều cửa hàng)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="maxUsers">Số người dùng tối đa</Label>
              <Input
                id="maxUsers"
                type="number"
                value={formData.maxUsers}
                onChange={(e) => setFormData({ ...formData, maxUsers: e.target.value })}
                min="1"
              />
            </div>
            <div className="border-t pt-4">
              <p className="text-sm font-medium mb-3">Tài khoản Admin</p>
              <div className="space-y-3">
                <div>
                  <Label htmlFor="adminUsername">Username *</Label>
                  <Input
                    id="adminUsername"
                    value={formData.adminUsername}
                    onChange={(e) => setFormData({ ...formData, adminUsername: e.target.value })}
                    placeholder="admin"
                  />
                </div>
                <div>
                  <Label htmlFor="adminPassword">Mật khẩu *</Label>
                  <Input
                    id="adminPassword"
                    type="password"
                    value={formData.adminPassword}
                    onChange={(e) => setFormData({ ...formData, adminPassword: e.target.value })}
                    placeholder="••••••••"
                  />
                </div>
                <div>
                  <Label htmlFor="adminEmail">Email</Label>
                  <Input
                    id="adminEmail"
                    type="email"
                    value={formData.adminEmail}
                    onChange={(e) => setFormData({ ...formData, adminEmail: e.target.value })}
                    placeholder="admin@example.com"
                  />
                </div>
                <div>
                  <Label htmlFor="adminName">Tên hiển thị</Label>
                  <Input
                    id="adminName"
                    value={formData.adminName}
                    onChange={(e) => setFormData({ ...formData, adminName: e.target.value })}
                    placeholder="Admin User"
                  />
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Hủy
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={!formData.name || !formData.adminUsername || !formData.adminPassword}
            >
              Tạo Tenant
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Tenant Detail Dialog */}
      <Dialog open={detailDialogOpen} onOpenChange={setDetailDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Chi tiết Tenant</DialogTitle>
          </DialogHeader>
          {loadingDetail ? (
            <div className="py-8 text-center text-gray-500">Đang tải...</div>
          ) : tenantDetail ? (
            <div className="space-y-6">
              {/* Tenant Info */}
              <div className="grid grid-cols-2 gap-4 p-4 bg-gray-50 rounded-lg">
                <div>
                  <p className="text-sm text-gray-600">Tên doanh nghiệp</p>
                  <p className="font-semibold">{tenantDetail.tenant.name}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Loại gói</p>
                  <p className="font-semibold">
                    {tenantDetail.tenant.type === "multi_store" ? "Multi-Store" : "Single-Store"}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Trạng thái</p>
                  <p className="font-semibold capitalize">{tenantDetail.tenant.status}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Hạn dùng</p>
                  <p className="font-semibold">
                    {tenantDetail.tenant.expiresAt
                      ? new Date(tenantDetail.tenant.expiresAt).toLocaleDateString("vi-VN")
                      : "Vĩnh viễn"}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Số cửa hàng tối đa</p>
                  <p className="font-semibold">{tenantDetail.tenant.maxStores === -1 ? "Không giới hạn" : tenantDetail.tenant.maxStores}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Số người dùng tối đa</p>
                  <p className="font-semibold">{tenantDetail.tenant.maxUsers}</p>
                </div>
              </div>

              {/* Change Admin Password Button */}
              <div className="flex justify-end">
                <Button
                  variant="outline"
                  onClick={() => openChangeTenantPasswordDialog(tenantDetail.tenant)}
                  className="text-teal-600 border-teal-500"
                >
                  <Key className="w-4 h-4 mr-2" />
                  Đổi mật khẩu Admin
                </Button>
              </div>

              {/* Stores List */}
              <div>
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <Package className="w-4 h-4" />
                  Danh sách cửa hàng ({tenantDetail.stores.length})
                </h3>
                {tenantDetail.stores.length === 0 ? (
                  <div className="text-center py-4 text-gray-500 bg-gray-50 rounded-lg">
                    Chưa có cửa hàng nào
                  </div>
                ) : (
                  <div className="border rounded-lg overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Tên cửa hàng</TableHead>
                          <TableHead>Địa chỉ</TableHead>
                          <TableHead>Số điện thoại</TableHead>
                          <TableHead>Trạng thái</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {tenantDetail.stores.map((store) => (
                          <TableRow key={store.id}>
                            <TableCell className="font-medium">{store.name}</TableCell>
                            <TableCell>{store.address || "-"}</TableCell>
                            <TableCell>{store.phone || "-"}</TableCell>
                            <TableCell>
                              {store.isActive ? (
                                <span className="inline-flex items-center gap-1 text-green-600">
                                  <CheckCircle className="w-3 h-3" />
                                  Hoạt động
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-gray-500">
                                  <XCircle className="w-3 h-3" />
                                  Ngưng hoạt động
                                </span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>

              {/* Users List */}
              <div>
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <UserCircle className="w-4 h-4" />
                  Danh sách người dùng ({tenantDetail.users.length})
                </h3>
                {tenantDetail.users.length === 0 ? (
                  <div className="text-center py-4 text-gray-500 bg-gray-50 rounded-lg">
                    Chưa có người dùng nào
                  </div>
                ) : (
                  <div className="border rounded-lg overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Username</TableHead>
                          <TableHead>Tên hiển thị</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Vai trò</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {tenantDetail.users.map((user) => (
                          <TableRow key={user.id}>
                            <TableCell className="font-medium">{user.username}</TableCell>
                            <TableCell>{user.name || "-"}</TableCell>
                            <TableCell>{user.email || "-"}</TableCell>
                            <TableCell>
                              <span
                                className={`inline-flex px-2 py-1 text-xs rounded-full ${
                                  user.role === "AdminPip"
                                    ? "bg-purple-100 text-purple-800"
                                    : "bg-gray-100 text-gray-800"
                                }`}
                              >
                                {user.role}
                              </span>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button onClick={() => setDetailDialogOpen(false)}>Đóng</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
