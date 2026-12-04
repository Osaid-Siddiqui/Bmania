import { Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import { db } from './db/dexieDb';
import { useDataQuery } from './hooks/useDataSync';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { CrmLayout } from './components/layout/CrmLayout';
import { StorefrontLayout } from './components/layout/StorefrontLayout';
import { ComingSoonPage } from './pages/public/ComingSoonPage';
import {
  StorefrontCartPage,
  StorefrontCheckoutPage,
  StorefrontHomePage,
  StorefrontMenuPage,
  StorefrontOrderStatusPage,
} from './pages/public/StorefrontPages';
import { CrmLoginPage } from './pages/crm/CrmLoginPage';
import { AdminDashboardPage } from './pages/crm/AdminDashboardPage';
import { ManagerDashboardPage } from './pages/crm/ManagerDashboardPage';
import { PosPage } from './pages/crm/PosPage';
import { KitchenDisplayPage } from './pages/crm/KitchenDisplayPage';
import { OrdersPage } from './pages/crm/OrdersPage';
import { CustomersPage } from './pages/crm/CustomersPage';
import { ProductsPage } from './pages/crm/ProductsPage';
import { InventoryPage } from './pages/crm/InventoryPage';
import { SuppliersPage } from './pages/crm/SuppliersPage';
import { SalesReportsPage } from './pages/crm/SalesReportsPage';
import { AccountsPage } from './pages/crm/AccountsPage';
import { EmployeesPage } from './pages/crm/EmployeesPage';
import { MarketingPage } from './pages/crm/MarketingPage';
import { FeedbackPage } from './pages/crm/FeedbackPage';
import { ActivityLogsPage, NotificationsPage } from './pages/crm/NotificationsActivityPage';
import { SettingsPage } from './pages/crm/SettingsPage';

function LandingWrapper() {
  const { data: settings, loading } = useDataQuery(() => db.settings.get('singleton'), undefined);
  if (loading) {
    return <div className="min-h-screen bg-[#0B0F17]" />;
  }
  if (settings?.publicWebsiteEnabled) {
    return <StorefrontLayout />;
  }
  return <ComingSoonPage />;
}

function LandingIndex() {
  const { data: settings, loading } = useDataQuery(() => db.settings.get('singleton'), undefined);
  if (loading || !settings?.publicWebsiteEnabled) return null;
  return <StorefrontHomePage />;
}

function CrmRootRedirect() {
  const { user, getRoleHome } = useAuth();
  if (!user) return <Navigate to="/crm/login" replace />;
  return <Navigate to={getRoleHome(user.role)} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <Toaster position="top-right" richColors closeButton />
        <Routes>
          <Route path="/" element={<LandingWrapper />}>
            <Route index element={<LandingIndex />} />
          </Route>

          <Route path="/order" element={<StorefrontLayout />}>
            <Route index element={<StorefrontHomePage />} />
            <Route path="menu" element={<StorefrontMenuPage />} />
            <Route path="cart" element={<StorefrontCartPage />} />
            <Route path="checkout" element={<StorefrontCheckoutPage />} />
            <Route path="confirmation/:orderId" element={<StorefrontOrderStatusPage />} />
            <Route path="track/:orderId" element={<StorefrontOrderStatusPage />} />
          </Route>

          <Route path="/crm/login" element={<CrmLoginPage />} />

          <Route
            path="/crm"
            element={
              <ProtectedRoute>
                <CrmLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<CrmRootRedirect />} />
            <Route
              path="admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="manager"
              element={
                <ProtectedRoute allowedRoles={['admin', 'manager']}>
                  <ManagerDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="cashier"
              element={
                <ProtectedRoute requiredModule="pos">
                  <PosPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="pos"
              element={
                <ProtectedRoute requiredModule="pos">
                  <PosPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="kitchen"
              element={
                <ProtectedRoute requiredModule="kitchen">
                  <KitchenDisplayPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="orders"
              element={
                <ProtectedRoute requiredModule="orders">
                  <OrdersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="customers"
              element={
                <ProtectedRoute requiredModule="customers">
                  <CustomersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="products"
              element={
                <ProtectedRoute requiredModule="products">
                  <ProductsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="inventory"
              element={
                <ProtectedRoute requiredModule="inventory">
                  <InventoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="suppliers"
              element={
                <ProtectedRoute requiredModule="suppliers">
                  <SuppliersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="sales"
              element={
                <ProtectedRoute requiredModule="sales">
                  <SalesReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="accounts"
              element={
                <ProtectedRoute requiredModule="accounts">
                  <AccountsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="employees"
              element={
                <ProtectedRoute requiredModule="employees">
                  <EmployeesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="marketing"
              element={
                <ProtectedRoute requiredModule="marketing">
                  <MarketingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="feedback"
              element={
                <ProtectedRoute requiredModule="feedback">
                  <FeedbackPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="notifications"
              element={
                <ProtectedRoute requiredModule="notifications">
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="activity"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <ActivityLogsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="settings"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </CartProvider>
    </AuthProvider>
  );
}
