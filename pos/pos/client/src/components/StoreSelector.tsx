/**
 * StoreSelector Component
 *
 * Displays a dropdown to select the current store.
 * Only visible for multi-store tenants.
 *
 * Usage:
 *   <StoreSelector />
 */

import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Building2, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface Store {
  id: string;
  name: string;
  isActive: boolean;
}

export function StoreSelector() {
  const { user, tenantType, currentStoreId, setCurrentStore } = useAuth();
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentStoreName, setCurrentStoreName] = useState<string>("");

  // Only show for multi-store tenants
  const isVisible = tenantType === "multi_store" && !user?.isSuperAdmin;

  useEffect(() => {
    if (!isVisible) return;

    const fetchStores = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/stores", {
          credentials: "include",
        });

        if (res.ok) {
          const data = await res.json();
          setStores(data.stores || []);

          // Set current store name
          if (currentStoreId) {
            const current = data.stores?.find((s: Store) => s.id === currentStoreId);
            setCurrentStoreName(current?.name || "");
          }
        }
      } catch (error) {
        console.error("Error fetching stores:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchStores();
  }, [isVisible, currentStoreId]);

  const handleSelectStore = async (storeId: string) => {
    try {
      await setCurrentStore(storeId);
      // Refresh to update UI
      window.location.reload();
    } catch (error) {
      console.error("Error switching store:", error);
    }
  };

  if (!isVisible) return null;

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-slate-800 text-slate-400">
        <Building2 className="w-4 h-4" />
        <span className="text-sm">Đang tải...</span>
      </div>
    );
  }

  if (stores.length === 0) {
    return null;
  }

  const currentStore = stores.find((s) => s.id === currentStoreId);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="bg-slate-800 border-slate-700 text-white hover:bg-slate-700"
        >
          <Building2 className="w-4 h-4 mr-2" />
          <span className="truncate max-w-[150px]">
            {currentStore?.name || "Chọn cửa hàng"}
          </span>
          <ChevronDown className="w-4 h-4 ml-2" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {stores.map((store) => (
          <DropdownMenuItem
            key={store.id}
            onClick={() => handleSelectStore(store.id)}
            className={store.id === currentStoreId ? "bg-teal-500/20" : ""}
          >
            <Building2 className="w-4 h-4 mr-2" />
            <span className="flex-1">{store.name}</span>
            {store.id === currentStoreId && (
              <span className="text-xs text-blue-400">Hiện tại</span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
