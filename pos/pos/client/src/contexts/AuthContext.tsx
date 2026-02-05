import { createContext, useContext, useState, ReactNode, useEffect } from "react";

interface TenantInfo {
  id: string;
  name: string;
  type: "single_store" | "multi_store";
  status: string;
}

interface StoreInfo {
  id: string;
  name: string;
}

interface AuthUser {
  id: string;
  username: string;
  name: string;
  email: string;
  role: "AdminPip" | "StaffPip" | "StaffPipCustom" | "SuperAdmin";
  memberCode?: string;
  permissions?: string[];
  isSuperAdmin?: boolean;
  tenantId?: string;
  tenant?: TenantInfo;
  storeId?: string;
  store?: StoreInfo;
  assignedStores?: string[];
}

interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;  // Expose loading state so components can wait for auth to be ready
  isAdmin: boolean;
  isSuperAdmin: boolean;
  tenantType: "single_store" | "multi_store" | null;
  currentStoreId: string | null;
  hasPermission: (permission: string) => boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  register: (username: string, email: string, name: string, password: string, role?: string, expiresAt?: string | null) => Promise<void>;
  setCurrentStore: (storeId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Check session on mount
  useEffect(() => {
    const checkSession = async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

      try {
        const res = await fetch("/api/auth/me", {
          method: "GET",
          credentials: "include",
          signal: controller.signal,
        });

        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
        } else {
          setUser(null);
        }
      } catch (error: any) {
        if (error.name === 'AbortError') {
          console.error("[AUTH] Session check timeout after 10s");
        } else {
          console.error("[AUTH] Session check error:", error);
        }
        setUser(null);
      } finally {
        clearTimeout(timeoutId);
        setIsLoading(false);
      }
    };

    checkSession();
  }, []);

  const login = async (username: string, password: string) => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username, password }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Đăng nhập thất bại");
      }

      const data = await res.json();
      setUser(data.user);
    } catch (error) {
      throw error;
    }
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch (error) {
      console.error("Logout error:", error);
    }
    setUser(null);
  };

  const register = async (username: string, email: string, name: string, password: string, role?: string, expiresAt?: string | null) => {
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ username, email, name, password, role, expiresAt }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Tạo tài khoản thất bại");
      }

      const data = await res.json();
      // Don't auto-login after registration, just return success
      return data;
    } catch (error) {
      throw error;
    }
  };

  const setCurrentStore = async (storeId: string) => {
    try {
      const res = await fetch(`/api/stores/${storeId}/set-default`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || "Không thể thay đổi cửa hàng");
      }

      // Update user state with new store
      if (user) {
        setUser({
          ...user,
          storeId,
          store: user.assignedStores?.find(s => {
            // This would need to fetch store info, for now just update the ID
            return true;
          }) || { id: storeId, name: `Store ${storeId}` },
        });
      }
    } catch (error) {
      throw error;
    }
  };

  // Don't render children until we've checked the session
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Đang tải...</p>
        </div>
      </div>
    );
  }

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,  // Expose loading state
    isAdmin: user?.role === "AdminPip",
    isSuperAdmin: user?.isSuperAdmin || user?.role === "SuperAdmin" || false,
    tenantType: user?.tenant?.type || null,
    currentStoreId: user?.storeId || null,
    hasPermission: (permission: string) => {
      if (!user) return false;
      if (user.isSuperAdmin || user.role === "SuperAdmin") return true;
      if (user.role === "AdminPip") return true;
      if (user.role === "StaffPip") return !permission.startsWith("accounts.");
      if (user.role === "StaffPipCustom") return user.permissions?.includes(permission) || false;
      return false;
    },
    login,
    logout,
    register,
    setCurrentStore,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
