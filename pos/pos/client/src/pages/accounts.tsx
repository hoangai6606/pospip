import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertCircle, Plus, Users, Crown, User, Calendar, Edit2, Trash2, Check } from "lucide-react";
import { queryClient } from "@/lib/queryClient";
import { useLocation } from "wouter";
import { PERMISSIONS } from "@/../../shared/schema";

interface Account {
  id: string;
  username: string;
  email: string;
  name: string;
  role: "AdminPip" | "StaffPip" | "StaffPipCustom";
  memberCode: string;
  expiresAt: string | null;
  permissions?: string[];
  createdAt: string;
}

export default function Accounts() {
  const [, setLocation] = useLocation();
  const { isAdmin, register, user: currentUser } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);
  const [selectedAccountForPermissions, setSelectedAccountForPermissions] = useState<Account | null>(null);
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [selectedRole, setSelectedRole] = useState<"AdminPip" | "StaffPip" | "StaffPipCustom">("StaffPip");
  const [formData, setFormData] = useState({
    username: "",
    email: "",
    name: "",
    password: "",
    confirmPassword: "",
    role: "StaffPip" as "AdminPip" | "StaffPip" | "StaffPipCustom",
    expiresAt: "",
  });
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // Redirect non-admin users
  if (!isAdmin) {
    setLocation("/");
    return null;
  }

  const { data: accountsData, refetch } = useQuery<{ accounts: Account[] }>({
    queryKey: ["/api/auth/accounts"],
  });

  const accounts = accountsData?.accounts || [];

  const updateExpirationMutation = useMutation({
    mutationFn: async ({ id, expiresAt }: { id: string; expiresAt: string | null }) => {
      const res = await fetch(`/api/auth/accounts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ expiresAt }),
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Cập nhật thất bại");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/accounts"] });
      setEditingAccount(null);
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/auth/accounts/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Xóa tài khoản thất bại");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/accounts"] });
    },
  });

  const updatePermissionsMutation = useMutation({
    mutationFn: async ({ id, role, permissions }: { id: string; role: string; permissions: string[] }) => {
      const res = await fetch(`/api/users/${id}/permissions`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ role, permissions }),
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Cập nhật quyền thất bại");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/accounts"] });
      setShowPermissionsModal(false);
      setSelectedAccountForPermissions(null);
    },
  });

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (formData.password !== formData.confirmPassword) {
      setError("Mật khẩu không khớp");
      return;
    }

    setIsLoading(true);
    try {
      await register(
        formData.username,
        formData.email,
        formData.name,
        formData.password,
        formData.role,
        (formData.role === "StaffPip" || formData.role === "StaffPipCustom") && formData.expiresAt ? formData.expiresAt : null
      );

      // Refresh accounts list
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/accounts"] });

      // Reset form
      setFormData({
        username: "",
        email: "",
        name: "",
        password: "",
        confirmPassword: "",
        role: "StaffPip",
        expiresAt: "",
      });
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tạo tài khoản thất bại");
    } finally {
      setIsLoading(false);
    }
  };

  const openPermissionsModal = (account: Account) => {
    setSelectedAccountForPermissions(account);
    setSelectedPermissions(account.permissions || []);
    setSelectedRole(account.role);
    setShowPermissionsModal(true);
  };

  const handleSavePermissions = async () => {
    if (!selectedAccountForPermissions) return;
    try {
      await updatePermissionsMutation.mutateAsync({
        id: selectedAccountForPermissions.id,
        role: selectedRole,
        permissions: selectedRole === "StaffPipCustom" ? selectedPermissions : [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cập nhật quyền thất bại");
    }
  };

  const togglePermission = (code: string) => {
    setSelectedPermissions(prev =>
      prev.includes(code)
        ? prev.filter(p => p !== code)
        : [...prev, code]
    );
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "Không giới hạn";
    const date = new Date(dateString);
    return date.toLocaleDateString("vi-VN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  };

  const isExpired = (expiresAt: string | null) => {
    if (!expiresAt) return false;
    return new Date(expiresAt) < new Date();
  };

  return (
    <div className="p-8 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-3 mb-2">
          <Users className="w-8 h-8 text-teal-600" />
          Quản lý Tài khoản
        </h1>
        <p className="text-slate-600">Tạo và quản lý các tài khoản AdminPip và MemberPip</p>
      </div>

      {/* Create Account Button */}
      {!showForm && (
        <Button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2"
          data-testid="button-create-account"
        >
          <Plus className="w-4 h-4" />
          Tạo Tài khoản Mới
        </Button>
      )}

      {/* Create Account Form */}
      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>Tạo Tài khoản Mới</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateAccount} className="space-y-4">
              {error && (
                <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-md">
                  <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0" />
                  <span className="text-sm text-red-600">{error}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="name">Tên Hiển thị</Label>
                  <Input
                    id="name"
                    type="text"
                    placeholder="Nhập tên hiển thị"
                    value={formData.name}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                    disabled={isLoading}
                    data-testid="input-name"
                    required
                  />
                </div>

                <div>
                  <Label htmlFor="username">Tên Đăng nhập</Label>
                  <Input
                    id="username"
                    type="text"
                    placeholder="Nhập tên đăng nhập"
                    value={formData.username}
                    onChange={(e) =>
                      setFormData({ ...formData, username: e.target.value })
                    }
                    disabled={isLoading}
                    data-testid="input-username"
                    required
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="Nhập địa chỉ email"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                  disabled={isLoading}
                  data-testid="input-email"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="password">Mật Khẩu</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="Nhập mật khẩu (tối thiểu 6 ký tự)"
                    value={formData.password}
                    onChange={(e) =>
                      setFormData({ ...formData, password: e.target.value })
                    }
                    disabled={isLoading}
                    data-testid="input-password"
                    required
                  />
                </div>

                <div>
                  <Label htmlFor="confirmPassword">Xác Nhận Mật Khẩu</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    placeholder="Nhập lại mật khẩu"
                    value={formData.confirmPassword}
                    onChange={(e) =>
                      setFormData({ ...formData, confirmPassword: e.target.value })
                    }
                    disabled={isLoading}
                    data-testid="input-confirm-password"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="role">Loại Tài khoản</Label>
                  <Select
                    value={formData.role}
                    onValueChange={(value: "AdminPip" | "StaffPip" | "StaffPipCustom") =>
                      setFormData({ ...formData, role: value })
                    }
                    disabled={isLoading}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="StaffPip">
                        <div className="flex items-center gap-2">
                          <User className="w-4 h-4" />
                          Staff (Toàn quyền)
                        </div>
                      </SelectItem>
                      <SelectItem value="StaffPipCustom">
                        <div className="flex items-center gap-2">
                          <User className="w-4 h-4" />
                          Staff* (Tùy chỉnh)
                        </div>
                      </SelectItem>
                      <SelectItem value="AdminPip">
                        <div className="flex items-center gap-2">
                          <Crown className="w-4 h-4" />
                          Admin
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {(formData.role === "StaffPip" || formData.role === "StaffPipCustom") && (
                  <div>
                    <Label htmlFor="expiresAt">Thời hạn (tuỳ chọn)</Label>
                    <Input
                      id="expiresAt"
                      type="date"
                      value={formData.expiresAt}
                      onChange={(e) =>
                        setFormData({ ...formData, expiresAt: e.target.value })
                      }
                      disabled={isLoading}
                      data-testid="input-expires-at"
                    />
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-4">
                <Button
                  type="submit"
                  disabled={isLoading}
                  data-testid="button-submit"
                >
                  {isLoading ? "Đang tạo..." : "Tạo Tài khoản"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowForm(false)}
                  disabled={isLoading}
                  data-testid="button-cancel"
                >
                  Hủy
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Accounts List */}
      <div>
        <h2 className="text-xl font-semibold text-slate-900 mb-4">
          Danh sách Tài khoản ({accounts.length})
        </h2>
        {accounts.length === 0 ? (
          <Card>
            <CardContent className="pt-6 text-center text-slate-600">
              Chưa có tài khoản nào. Tạo tài khoản mới để bắt đầu.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {accounts.map((account) => (
              <Card key={account.id} className={isExpired(account.expiresAt) ? "border-red-300 bg-red-50" : ""}>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      {/* Member Code Badge */}
                      <div className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-sm font-mono font-bold">
                        {account.memberCode}
                      </div>
                      
                      {/* User Info */}
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-slate-900" data-testid={`text-name-${account.id}`}>
                            {account.name}
                          </p>
                          {/* Role Badge */}
                          {account.role === "AdminPip" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                              <Crown className="w-3 h-3" />
                              Admin
                            </span>
                          ) : account.role === "StaffPipCustom" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                              <User className="w-3 h-3" />
                              Staff*
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                              <User className="w-3 h-3" />
                              Staff
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-600" data-testid={`text-username-${account.id}`}>
                          @{account.username}
                        </p>
                        <p className="text-xs text-slate-500" data-testid={`text-email-${account.id}`}>
                          {account.email}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      {/* Expiration Info for StaffPip and StaffPipCustom */}
                      {(account.role === "StaffPip" || account.role === "StaffPipCustom") && (
                        <div className="mb-2">
                          {editingAccount?.id === account.id ? (
                            <div className="flex items-center gap-2">
                              <Input
                                type="date"
                                className="w-40"
                                defaultValue={account.expiresAt ? new Date(account.expiresAt).toISOString().split('T')[0] : ""}
                                onChange={(e) => setEditingAccount({ ...editingAccount, expiresAt: e.target.value || null })}
                              />
                              <Button
                                size="sm"
                                onClick={() => updateExpirationMutation.mutate({ 
                                  id: account.id, 
                                  expiresAt: editingAccount.expiresAt 
                                })}
                                disabled={updateExpirationMutation.isPending}
                              >
                                Lưu
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setEditingAccount(null)}
                              >
                                Hủy
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className={`text-sm ${isExpired(account.expiresAt) ? "text-red-600 font-medium" : "text-slate-600"}`}>
                                <Calendar className="w-3 h-3 inline mr-1" />
                                {isExpired(account.expiresAt) ? "Hết hạn: " : "Hạn đến: "}
                                {formatDate(account.expiresAt)}
                              </span>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0"
                                onClick={() => setEditingAccount(account)}
                              >
                                <Edit2 className="w-3 h-3" />
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                      <p className="text-xs text-slate-500" data-testid={`text-created-${account.id}`}>
                        Tạo: {formatDate(account.createdAt)}
                      </p>
                      <div className="flex gap-1">
                        {(account.role === "StaffPipCustom" || account.role === "StaffPip") && account.id !== currentUser?.id && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-purple-600 hover:text-purple-700 hover:bg-purple-50"
                            onClick={() => openPermissionsModal(account)}
                          >
                            <Edit2 className="w-3 h-3 mr-1" />
                            Quyền
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-red-600 hover:text-red-700 hover:bg-red-50"
                          onClick={() => {
                            if (confirm(`Xóa tài khoản ${account.name} (${account.username})?`)) {
                              deleteAccountMutation.mutate(account.id);
                            }
                          }}
                          disabled={deleteAccountMutation.isPending}
                        >
                          <Trash2 className="w-3 h-3 mr-1" />
                          Xóa
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Permissions Modal */}
      {showPermissionsModal && selectedAccountForPermissions && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <Card className="w-full max-w-2xl max-h-[80vh] overflow-hidden flex flex-col mx-4">
            <CardHeader className="border-b">
              <CardTitle className="flex items-center gap-2">
                <Edit2 className="w-5 h-5" />
                Phân quyền - {selectedAccountForPermissions.name}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
              <div>
                <Label>Loại tài khoản</Label>
                <Select value={selectedRole} onValueChange={(value: any) => setSelectedRole(value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="StaffPip">
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4" />
                        Staff (Toàn quyền trừ Accounts)
                      </div>
                    </SelectItem>
                    <SelectItem value="StaffPipCustom">
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4" />
                        Staff* (Tùy chỉnh quyền)
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {selectedRole === "StaffPipCustom" && (
                <div className="space-y-4">
                  <p className="text-sm text-slate-600">Chọn quyền cho user:</p>
                  {PERMISSIONS.map((category) => (
                    <div key={category.category} className="border rounded-lg p-3">
                      <h3 className="font-medium text-sm text-slate-700 mb-2">{category.name}</h3>
                      <div className="grid grid-cols-2 gap-2">
                        {category.items.map((perm) => (
                          <label
                            key={perm.code}
                            className="flex items-center gap-2 p-2 rounded hover:bg-slate-50 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={selectedPermissions.includes(perm.code)}
                              onChange={() => togglePermission(perm.code)}
                              className="rounded"
                            />
                            <span className="text-sm">{perm.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
            <div className="border-t p-4 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowPermissionsModal(false)}
                disabled={updatePermissionsMutation.isPending}
              >
                Hủy
              </Button>
              <Button
                onClick={handleSavePermissions}
                disabled={updatePermissionsMutation.isPending}
              >
                {updatePermissionsMutation.isPending ? "Đang lưu..." : "Lưu"}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
