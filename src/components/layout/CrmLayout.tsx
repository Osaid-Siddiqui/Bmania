import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Boxes,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  ExternalLink,
  Flame,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Package,
  Receipt,
  Search,
  Settings,
  ShoppingBag,
  Truck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { db } from '../../db/dexieDb';
import { useDataQuery } from '../../hooks/useDataSync';

interface NavItem {
  key: string;
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function CrmLayout() {
  const { user, logout, canAccess, getRoleHome } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [clock, setClock] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const { data: searchBundle } = useDataQuery(async () => {
    const [notifications, customers, orders, products, suppliers, employees] = await Promise.all([
      db.notifications.orderBy('createdAt').reverse().toArray(),
      db.customers.toArray(),
      db.orders.toArray(),
      db.products.toArray(),
      db.suppliers.toArray(),
      db.employees.toArray(),
    ]);
    return { notifications, customers, orders, products, suppliers, employees };
  }, { notifications: [], customers: [], orders: [], products: [], suppliers: [], employees: [] });

  const unreadCount = useMemo(
    () => searchBundle.notifications.filter((n) => !n.read).length,
    [searchBundle.notifications]
  );

  const navItems: NavItem[] = useMemo(() => {
    const dashTo = user?.role === 'manager' ? '/crm/manager' : '/crm/admin';
    const items: NavItem[] = [
      { key: 'dashboard', label: 'Dashboard', to: dashTo, icon: LayoutDashboard },
      { key: 'orders', label: 'Orders', to: '/crm/orders', icon: ShoppingBag },
      { key: 'pos', label: user?.role === 'cashier' ? 'Cashier POS' : 'POS', to: user?.role === 'cashier' ? '/crm/cashier' : '/crm/pos', icon: CreditCard },
      { key: 'kitchen', label: 'Kitchen Display', to: '/crm/kitchen', icon: ChefHat },
      { key: 'customers', label: 'Customers', to: '/crm/customers', icon: Users },
      { key: 'products', label: 'Products & Menu', to: '/crm/products', icon: Package },
      { key: 'inventory', label: 'Inventory', to: '/crm/inventory', icon: Boxes },
      { key: 'suppliers', label: 'Suppliers & Purchases', to: '/crm/suppliers', icon: Truck },
      { key: 'sales', label: 'Sales & Reports', to: '/crm/sales', icon: BarChart3 },
      { key: 'accounts', label: 'Accounts & Expenses', to: '/crm/accounts', icon: Receipt },
      { key: 'employees', label: 'Employees', to: '/crm/employees', icon: UserCheck },
      { key: 'marketing', label: 'Marketing & Loyalty', to: '/crm/marketing', icon: Megaphone },
      { key: 'feedback', label: 'Feedback', to: '/crm/feedback', icon: MessageSquare },
      { key: 'notifications', label: 'Notifications', to: '/crm/notifications', icon: Bell },
      { key: 'activity', label: 'Activity Logs', to: '/crm/activity', icon: Activity },
      { key: 'settings', label: 'Settings', to: '/crm/settings', icon: Settings },
    ];
    return items.filter((it) => canAccess(it.key));
  }, [canAccess, user?.role]);

  const currentTitle = useMemo(() => {
    const match = navItems.find((item) => location.pathname.startsWith(item.to));
    return match?.label ?? 'Management';
  }, [location.pathname, navItems]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const results: { type: string; title: string; subtitle: string; to: string }[] = [];

    for (const o of searchBundle.orders) {
      if (o.orderNumber.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q)) {
        results.push({ type: 'Order', title: o.orderNumber, subtitle: `${o.customerName} · PKR ${o.finalTotal.toLocaleString()} (${o.status})`, to: '/crm/orders' });
      }
    }
    for (const c of searchBundle.customers) {
      if (c.fullName.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)) {
        results.push({ type: 'Customer', title: c.fullName, subtitle: `${c.phone} · ${c.customerType}`, to: '/crm/customers' });
      }
    }
    for (const p of searchBundle.products) {
      if (p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)) {
        results.push({ type: 'Product', title: p.name, subtitle: `${p.sku} · PKR ${p.sellingPrice.toLocaleString()}`, to: '/crm/products' });
      }
    }
    for (const s of searchBundle.suppliers) {
      if (s.companyName.toLowerCase().includes(q)) {
        results.push({ type: 'Supplier', title: s.companyName, subtitle: s.contactPerson, to: '/crm/suppliers' });
      }
    }
    for (const e of searchBundle.employees) {
      if (e.fullName.toLowerCase().includes(q) || e.jobTitle.toLowerCase().includes(q)) {
        results.push({ type: 'Employee', title: e.fullName, subtitle: e.jobTitle, to: '/crm/employees' });
      }
    }

    return results.slice(0, 8);
  }, [searchQuery, searchBundle]);

  const handleLogout = () => {
    logout();
    navigate('/crm/login', { replace: true });
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#111827] text-slate-300">
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <Link to={getRoleHome()} className="flex items-center gap-2.5 overflow-hidden">
          <div className="w-8 h-8 rounded-lg bg-[#F97316] flex items-center justify-center text-white shrink-0">
            <Flame className="w-4 h-4" />
          </div>
          {!collapsed && (
            <span className="font-display font-bold text-base tracking-tight text-white whitespace-nowrap">
              B MANIA
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Toggle sidebar"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.key}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#F97316] text-white'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
              {!collapsed && item.key === 'notifications' && unreadCount > 0 && (
                <span className="ml-auto text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-white/15 text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-2 shrink-0">
        {!collapsed && (
          <Link
            to="/order"
            target="_blank"
            className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
          >
            <span>Storefront Preview</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 no-print ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-3 z-20 p-1.5 rounded-lg text-slate-300 hover:text-white"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-[#E5E7EB] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#64748B] hover:text-[#111827] hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-[#64748B] hidden sm:inline">B MANIA</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-[#111827] truncate">{currentTitle}</span>
            </div>
          </div>

          {/* Global Search */}
          <div className="relative flex-1 max-w-md hidden md:block">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search orders, customers, products, suppliers..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-[#F8FAFC] border border-[#E5E7EB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
              />
            </div>
            {searchFocused && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white border border-[#E5E7EB] rounded-xl shadow-lg overflow-hidden z-50">
                {searchResults.map((res, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onMouseDown={() => {
                      navigate(res.to);
                      setSearchQuery('');
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 border-b last:border-b-0 border-[#E5E7EB] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#111827] truncate">{res.title}</div>
                      <div className="text-xs text-[#64748B] truncate">{res.subtitle}</div>
                    </div>
                    <span className="text-[11px] font-medium text-[#EA580C] shrink-0">
                      {res.type}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <span className="hidden xl:inline text-xs font-mono tabular-nums text-[#64748B]">
              {clock.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ·{' '}
              {clock.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
            </span>

            <Link
              to="/crm/notifications"
              className="relative p-2 rounded-lg text-[#64748B] hover:text-[#111827] hover:bg-slate-100 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#F97316] text-white text-[10px] font-mono flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </Link>

            <div className="flex items-center gap-2.5 pl-2 border-l border-[#E5E7EB]">
              <div className="text-right hidden sm:block">
                <div className="text-xs font-semibold text-[#111827] leading-tight">
                  {user?.fullName}
                </div>
                <div className="text-[11px] text-[#EA580C] font-medium capitalize">
                  {user?.role}
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                className="p-2 rounded-lg text-[#64748B] hover:text-[#DC2626] hover:bg-red-50 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
