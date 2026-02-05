/**
 * Super Admin - Users Management Page
 * Quản lý các tài khoản Super Admin
 */

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Shield, Plus, Key, Trash2 } from "lucide-react";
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
import { Card } from "@/components/ui/card";

interface SuperAdminAccount {
  id: string;
  username: string;
  name: string;
  email: string;
  createdAt: string;
}

export default function SuperAdminUsers() {
  const { isSuperAdmin, user: currentUser } = useAuth();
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

  useEffect(() => {
    if (!isSuperAdmin) return;
    fetchAccounts();
  }, [isSuperAdmin]);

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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Quản lý Tài khoản Super Admin</h1>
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
    </div>
  );
}
