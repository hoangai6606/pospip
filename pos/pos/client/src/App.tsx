import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { OrderProvider } from "@/contexts/OrderContext";
import { SuperAdminLayout } from "@/components/SuperAdminLayout";
import Login from "@/pages/login";
import Dashboard from "@/pages/dashboard";
import Products from "@/pages/products";
import POS from "@/pages/pos";
import Orders from "@/pages/orders";
import Debts from "@/pages/debts";
import StockCheck from "@/pages/stock-check";
import ImportReceipt from "@/pages/import-receipt";
import Receipt from "@/pages/receipt";
import Accounts from "@/pages/accounts";
import Reports from "@/pages/reports";
import BusinessReport from "@/pages/business-report";
import DailyReport from "@/pages/daily-report";
import ReportTopProducts from "@/pages/report-top-products";
import ReportLowStock from "@/pages/report-low-stock";
import ReportExpiring from "@/pages/report-expiring";
import ProductScores from "@/pages/product-scores";
import DailyOperations from "@/pages/daily-operations";
import Campaigns from "@/pages/campaigns";
import Stores from "@/pages/stores";
import NotFound from "@/pages/not-found";
// SuperAdmin pages
import SuperAdminHome from "@/pages/super-admin-home";
import SuperAdminTenants from "@/pages/super-admin-tenants";
import SuperAdminUsers from "@/pages/super-admin-users";
import SuperAdminStores from "@/pages/super-admin-stores";
import SuperAdminDashboard from "@/pages/super-admin-dashboard";

// Regular Store Router - each page wraps its own MainLayout
function StoreRouter() {
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/products" component={Products} />
      <Route path="/pos" component={POS} />
      <Route path="/orders" component={Orders} />
      <Route path="/debts" component={Debts} />
      <Route path="/stock-check" component={StockCheck} />
      <Route path="/import-receipt" component={ImportReceipt} />
      <Route path="/receipt/:orderId" component={Receipt} />
      <Route path="/accounts" component={Accounts} />
      <Route path="/reports" component={Reports} />
      <Route path="/business-report" component={BusinessReport} />
      <Route path="/daily-report" component={DailyReport} />
      <Route path="/report-top-products" component={ReportTopProducts} />
      <Route path="/report-low-stock" component={ReportLowStock} />
      <Route path="/report-expiring" component={ReportExpiring} />
      <Route path="/product-scores" component={ProductScores} />
      <Route path="/daily-operations" component={DailyOperations} />
      <Route path="/campaigns" component={Campaigns} />
      <Route path="/stores" component={Stores} />
      <Route component={NotFound} />
    </Switch>
  );
}

// SuperAdmin Router without Sidebar
function SuperAdminRouter() {
  return (
    <SuperAdminLayout>
      <Switch>
        <Route path="/super-admin" component={SuperAdminHome} />
        <Route path="/super-admin/dashboard" component={SuperAdminDashboard} />
        <Route path="/super-admin/tenants" component={SuperAdminTenants} />
        <Route path="/super-admin/users" component={SuperAdminUsers} />
        <Route path="/super-admin/stores" component={SuperAdminStores} />
        {/* Redirect any other /super-admin/* to home */}
        <Route path="/super-admin/:rest*">
          <SuperAdminHome />
        </Route>
      </Switch>
    </SuperAdminLayout>
  );
}

function Router() {
  const { isAuthenticated, isSuperAdmin, isLoading } = useAuth();

  // Show loading spinner while checking session
  // This prevents flash of login page on initial load
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Đang tải...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  // SuperAdmin gets a completely separate layout
  if (isSuperAdmin) {
    return <SuperAdminRouter />;
  }

  // Regular users get the sidebar layout
  return <StoreRouter />;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <OrderProvider>
            <Router />
            <Toaster />
          </OrderProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
