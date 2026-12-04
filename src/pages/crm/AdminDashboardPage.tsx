import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  Clock,
  DollarSign,
  ShoppingBag,
  Star,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { db } from '../../db/dexieDb';
import { useDataQuery } from '../../hooks/useDataSync';
import { formatMoney } from '../../utils/formatCurrency';
import { PageHeader, OrderStatusBadge } from '../../components/common/UiPrimitives';

type DateRangePreset = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'custom';

const CHART_COLORS = ['#F97316', '#0F172A', '#16A34A', '#3B82F6', '#EAB308', '#8B5CF6'];

function getRangeBounds(preset: DateRangePreset, customFrom: string, customTo: string): { start: Date; end: Date; prevStart: Date; prevEnd: Date } {
  const now = new Date();
  const start = new Date(now);
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);

  if (preset === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (preset === 'yesterday') {
    start.setDate(start.getDate() - 1);
    start.setHours(0, 0, 0, 0);
    end.setDate(end.getDate() - 1);
    end.setHours(23, 59, 59, 999);
  } else if (preset === '7d') {
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
  } else if (preset === '30d') {
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
  } else if (preset === 'month') {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
  } else {
    const f = customFrom ? new Date(customFrom + 'T00:00:00') : new Date(now.getTime() - 7 * 86400000);
    const t = customTo ? new Date(customTo + 'T23:59:59') : end;
    start.setTime(f.getTime());
    end.setTime(t.getTime());
  }

  const spanMs = Math.max(86400000, end.getTime() - start.getTime());
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - spanMs);
  return { start, end, prevStart, prevEnd };
}

function pctChange(curr: number, prev: number): string {
  if (prev === 0) return curr > 0 ? '+100%' : '0%';
  const diff = ((curr - prev) / prev) * 100;
  return `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%`;
}

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const [preset, setPreset] = useState<DateRangePreset>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const { data } = useDataQuery(
    async () => {
      const [orders, customers, expenses, inventory, purchases, products, feedback, activity, settings] =
        await Promise.all([
          db.orders.orderBy('orderDate').reverse().toArray(),
          db.customers.toArray(),
          db.expenses.toArray(),
          db.inventoryItems.toArray(),
          db.purchases.toArray(),
          db.products.toArray(),
          db.customerFeedback.toArray(),
          db.activityLogs.orderBy('createdAt').reverse().limit(6).toArray(),
          db.settings.get('singleton'),
        ]);
      return { orders, customers, expenses, inventory, purchases, products, feedback, activity, settings };
    },
    {
      orders: [],
      customers: [],
      expenses: [],
      inventory: [],
      purchases: [],
      products: [],
      feedback: [],
      activity: [],
      settings: undefined,
    }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';

  const metrics = useMemo(() => {
    const { start, end, prevStart, prevEnd } = getRangeBounds(preset, customFrom, customTo);
    const inPeriod = (iso: string) => {
      const t = new Date(iso).getTime();
      return t >= start.getTime() && t <= end.getTime();
    };
    const inPrev = (iso: string) => {
      const t = new Date(iso).getTime();
      return t >= prevStart.getTime() && t <= prevEnd.getTime();
    };

    const validOrders = data.orders.filter((o) => o.status !== 'Cancelled' && inPeriod(o.orderDate));
    const prevOrders = data.orders.filter((o) => o.status !== 'Cancelled' && inPrev(o.orderDate));

    const paidOrders = validOrders.filter((o) => o.paymentStatus === 'Paid');
    const prevPaidOrders = prevOrders.filter((o) => o.paymentStatus === 'Paid');

    const sales = paidOrders.reduce((s, o) => s + o.finalTotal, 0);
    const prevSales = prevPaidOrders.reduce((s, o) => s + o.finalTotal, 0);

    const cogs = validOrders.reduce((s, o) => s + o.cogsTotal, 0);
    const grossProfit = sales - cogs;
    const prevGrossProfit = prevSales - prevOrders.reduce((s, o) => s + o.cogsTotal, 0);

    const periodExpenses = data.expenses
      .filter((e) => inPeriod(e.date + 'T12:00:00'))
      .reduce((s, e) => s + e.amount, 0);
    const prevExpenses = data.expenses
      .filter((e) => inPrev(e.date + 'T12:00:00'))
      .reduce((s, e) => s + e.amount, 0);

    const netProfit = grossProfit - periodExpenses;
    const prevNetProfit = prevGrossProfit - prevExpenses;

    const newCustomers = data.customers.filter((c) => inPeriod(c.registrationDate + 'T12:00:00')).length;
    const returningCustomers = data.customers.filter((c) => c.totalOrders >= 2).length;
    const inventoryValue = data.inventory.reduce((s, i) => s + i.currentStock * i.purchaseCost, 0);
    const pendingOrders = data.orders.filter((o) => ['New', 'Confirmed', 'Preparing'].includes(o.status)).length;

    // Daily sales overview (last 14 days)
    const dailyMap = new Map<string, { day: string; sales: number; orders: number; expenses: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      dailyMap.set(key, { day: label, sales: 0, orders: 0, expenses: 0 });
    }
    for (const o of data.orders) {
      if (o.status === 'Cancelled') continue;
      const key = o.orderDate.split('T')[0];
      const slot = dailyMap.get(key);
      if (slot) {
        slot.sales = Number((slot.sales + o.finalTotal).toFixed(2));
        slot.orders += 1;
      }
    }
    for (const e of data.expenses) {
      const slot = dailyMap.get(e.date);
      if (slot) slot.expenses = Number((slot.expenses + e.amount).toFixed(2));
    }

    // Weekly revenue (last 4 weeks)
    const weeklyData = [0, 1, 2, 3].reverse().map((wk) => {
      const wkEnd = new Date();
      wkEnd.setDate(wkEnd.getDate() - wk * 7);
      const wkStart = new Date(wkEnd);
      wkStart.setDate(wkStart.getDate() - 6);
      const total = data.orders
        .filter((o) => o.status !== 'Cancelled' && new Date(o.orderDate) >= wkStart && new Date(o.orderDate) <= wkEnd)
        .reduce((s, o) => s + o.finalTotal, 0);
      return { week: `Wk ${4 - wk}`, revenue: Number(total.toFixed(2)) };
    });

    // Monthly revenue (by month label)
    const monthlyMap = new Map<string, { month: string; revenue: number; profit: number }>();
    for (const o of data.orders) {
      if (o.status === 'Cancelled') continue;
      const d = new Date(o.orderDate);
      const label = d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
      const curSlot = monthlyMap.get(label) ?? { month: label, revenue: 0, profit: 0 };
      curSlot.revenue = Number((curSlot.revenue + o.finalTotal).toFixed(2));
      curSlot.profit = Number((curSlot.profit + (o.finalTotal - o.cogsTotal)).toFixed(2));
      monthlyMap.set(label, curSlot);
    }

    // Orders by Status
    const statusMap = new Map<string, number>();
    for (const o of data.orders) {
      statusMap.set(o.status, (statusMap.get(o.status) ?? 0) + 1);
    }
    const statusData = [...statusMap.entries()].map(([status, count]) => ({ status, count }));

    // Sales by Payment Method
    const payMap = new Map<string, number>();
    for (const o of paidOrders) {
      payMap.set(o.paymentMethod, Number(((payMap.get(o.paymentMethod) ?? 0) + o.finalTotal).toFixed(2)));
    }
    const paymentData = [...payMap.entries()].map(([name, value]) => ({ name, value }));

    // Top Selling & Most Profitable Products + Category Performance
    const prodMap = new Map<string, { name: string; qty: number; revenue: number; profit: number }>();
    const catMap = new Map<string, number>();
    const prodLookup = new Map(data.products.map((p) => [p.id, p]));
    for (const o of validOrders) {
      for (const it of o.items) {
        const prev = prodMap.get(it.productName) ?? { name: it.productName, qty: 0, revenue: 0, profit: 0 };
        prev.qty += it.quantity;
        prev.revenue = Number((prev.revenue + it.lineTotal).toFixed(2));
        prev.profit = Number((prev.profit + (it.lineTotal - it.unitCost * it.quantity)).toFixed(2));
        prodMap.set(it.productName, prev);

        const cat = prodLookup.get(it.productId)?.categoryName ?? 'Other';
        catMap.set(cat, Number(((catMap.get(cat) ?? 0) + it.lineTotal).toFixed(2)));
      }
    }

    const topProducts = [...prodMap.values()].sort((a, b) => b.qty - a.qty).slice(0, 6);
    const mostProfitable = [...prodMap.values()].sort((a, b) => b.profit - a.profit).slice(0, 5);
    const categoryPerf = [...catMap.entries()].map(([category, revenue]) => ({ category, revenue }));

    // Customer acquisition by month
    const acqMap = new Map<string, number>();
    for (const c of data.customers) {
      const m = new Date(c.registrationDate).toLocaleDateString(undefined, { month: 'short' });
      acqMap.set(m, (acqMap.get(m) ?? 0) + 1);
    }
    const customerAcq = [...acqMap.entries()].map(([month, count]) => ({ month, count }));

    const lowStock = data.inventory.filter((i) => i.currentStock <= i.minStock);
    const pendingPurchases = data.purchases.filter((p) => p.status === 'Pending');
    const avgRating =
      data.feedback.length > 0
        ? (data.feedback.reduce((s, f) => s + f.rating, 0) / data.feedback.length).toFixed(1)
        : '5.0';

    return {
      sales,
      prevSales,
      orderCount: validOrders.length,
      prevOrderCount: prevOrders.length,
      totalCustomers: data.customers.length,
      newCustomers,
      returningCustomers,
      periodExpenses,
      prevExpenses,
      grossProfit,
      prevGrossProfit,
      netProfit,
      prevNetProfit,
      inventoryValue,
      pendingOrders,
      dailySeries: [...dailyMap.values()],
      weeklyData,
      monthlySeries: [...monthlyMap.values()],
      statusData,
      paymentData,
      topProducts,
      mostProfitable,
      categoryPerf,
      customerAcq,
      lowStock,
      pendingPurchases,
      avgRating,
    };
  }, [data, preset, customFrom, customTo]);

  const kpiCards = [
    { label: 'Total Sales (Paid)', value: formatMoney(metrics.sales, cur), delta: pctChange(metrics.sales, metrics.prevSales), icon: DollarSign, positive: metrics.sales >= metrics.prevSales },
    { label: 'Total Orders', value: String(metrics.orderCount), delta: pctChange(metrics.orderCount, metrics.prevOrderCount), icon: ShoppingBag, positive: metrics.orderCount >= metrics.prevOrderCount },
    { label: 'Total Customers', value: String(metrics.totalCustomers), delta: `${metrics.newCustomers} new`, icon: Users, positive: true },
    { label: 'New Customers', value: String(metrics.newCustomers), delta: 'Selected period', icon: UserPlus, positive: true },
    { label: 'Returning Customers', value: String(metrics.returningCustomers), delta: '2+ orders', icon: Users, positive: true },
    { label: 'Total Expenses', value: formatMoney(metrics.periodExpenses, cur), delta: pctChange(metrics.periodExpenses, metrics.prevExpenses), icon: TrendingDown, positive: metrics.periodExpenses <= metrics.prevExpenses },
    { label: 'Gross Profit', value: formatMoney(metrics.grossProfit, cur), delta: pctChange(metrics.grossProfit, metrics.prevGrossProfit), icon: TrendingUp, positive: metrics.grossProfit >= metrics.prevGrossProfit },
    { label: 'Net Profit', value: formatMoney(metrics.netProfit, cur), delta: pctChange(metrics.netProfit, metrics.prevNetProfit), icon: DollarSign, positive: metrics.netProfit >= 0 },
    { label: 'Inventory Value', value: formatMoney(metrics.inventoryValue, cur), delta: `${metrics.lowStock.length} low stock`, icon: Boxes, positive: metrics.lowStock.length === 0 },
    { label: 'Pending Orders', value: String(metrics.pendingOrders), delta: 'Active queue', icon: Clock, positive: true },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administrator Dashboard"
        subtitle="Real-time financial, operational, and customer metrics computed from centralized records."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-lg">
              {(
                [
                  ['today', 'Today'],
                  ['yesterday', 'Yesterday'],
                  ['7d', 'Last 7D'],
                  ['30d', 'Last 30D'],
                  ['month', 'This Month'],
                  ['custom', 'Custom'],
                ] as [DateRangePreset, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPreset(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    preset === key
                      ? 'bg-[#F97316] text-white'
                      : 'text-[#64748B] hover:text-[#111827]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {preset === 'custom' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="px-2 py-1 text-xs bg-white border border-[#E5E7EB] rounded-lg"
                />
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="px-2 py-1 text-xs bg-white border border-[#E5E7EB] rounded-lg"
                />
              </div>
            )}
          </div>
        }
      />

      {/* 10 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white rounded-xl border border-[#E5E7EB] p-4 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#64748B] truncate">{kpi.label}</span>
                <div className="w-8 h-8 rounded-lg bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <span className="font-display text-lg font-bold text-[#111827] tabular-nums">
                  {kpi.value}
                </span>
                <span
                  className={`text-[11px] font-medium tabular-nums ${
                    kpi.positive ? 'text-[#16A34A]' : 'text-[#DC2626]'
                  }`}
                >
                  {kpi.delta}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row 1: Daily Sales Overview + Gross Profit vs Expenses + Weekly Revenue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#E5E7EB] p-5">
          <h3 className="font-display text-sm font-semibold text-[#111827] mb-4">
            1. Daily Sales Overview (14 Days)
          </h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={metrics.dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Area type="monotone" dataKey="sales" stroke="#F97316" fill="#F97316" fillOpacity={0.15} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-[#E5E7EB] p-5">
          <h3 className="font-display text-sm font-semibold text-[#111827] mb-4">
            9. Sales vs Expenses (14 Days)
          </h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={metrics.dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="sales" name="Sales" fill="#16A34A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-3 bg-white rounded-xl border border-[#E5E7EB] p-5">
          <h3 className="font-display text-sm font-semibold text-[#111827] mb-4">
            2. Weekly Revenue
          </h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.weeklyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#F97316" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Monthly Revenue, Orders by Status, Payment Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 bg-white rounded-xl border border-[#E5E7EB] p-5">
          <h3 className="font-display text-sm font-semibold text-[#111827] mb-4">
            3. Monthly Revenue &amp; Gross Margin
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={metrics.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="revenue" stroke="#F97316" strokeWidth={2} />
                <Line type="monotone" dataKey="profit" stroke="#16A34A" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-[#E5E7EB] p-5">
          <h3 className="font-display text-sm font-semibold text-[#111827] mb-4">
            4. Orders by Status
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.statusData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="status" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#111827" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-[#E5E7EB] p-5">
          <h3 className="font-display text-sm font-semibold text-[#111827] mb-4">
            5. Sales by Payment Method
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={metrics.paymentData} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={3}>
                  {metrics.paymentData.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 3: Top Products, Category Performance, Customer Acquisition */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 bg-white rounded-xl border border-[#E5E7EB] p-5">
          <h3 className="font-display text-sm font-semibold text-[#111827] mb-4">
            6. Top Selling Products (Qty)
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.topProducts} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis type="category" dataKey="name" width={115} tick={{ fontSize: 10, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="qty" fill="#F97316" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-[#E5E7EB] p-5">
          <h3 className="font-display text-sm font-semibold text-[#111827] mb-4">
            7. Product Category Performance
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.categoryPerf}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#EA580C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-[#E5E7EB] p-5">
          <h3 className="font-display text-sm font-semibold text-[#111827] mb-4">
            8. Customer Acquisition
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={metrics.customerAcq}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Area type="monotone" dataKey="count" stroke="#16A34A" fill="#16A34A" fillOpacity={0.15} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Actionable Clickable Widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Recent Orders */}
        <div
          onClick={() => navigate('/crm/orders')}
          className="bg-white rounded-xl border border-[#E5E7EB] p-5 hover:border-[#F97316] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold text-[#111827]">Recent Orders</h3>
            <ArrowUpRight className="w-4 h-4 text-[#64748B]" />
          </div>
          <div className="space-y-2.5">
            {data.orders.slice(0, 5).map((o) => (
              <div key={o.id} className="flex items-center justify-between text-xs py-1.5 border-b last:border-b-0 border-slate-100">
                <div>
                  <span className="font-mono font-semibold text-[#111827]">{o.orderNumber}</span>
                  <span className="text-[#64748B] ml-2">{o.customerName}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono tabular-nums font-medium">{formatMoney(o.finalTotal, cur)}</span>
                  <OrderStatusBadge status={o.status} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Low Stock Alerts & Pending Purchases */}
        <div
          onClick={() => navigate('/crm/inventory')}
          className="bg-white rounded-xl border border-[#E5E7EB] p-5 hover:border-[#F97316] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold text-[#111827]">Low Stock &amp; Purchases</h3>
            <AlertTriangle className="w-4 h-4 text-[#EAB308]" />
          </div>
          <div className="space-y-2">
            {metrics.lowStock.length === 0 ? (
              <p className="text-xs text-[#64748B]">All inventory levels above minimum threshold.</p>
            ) : (
              metrics.lowStock.map((item) => (
                <div key={item.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100">
                  <span className="font-medium text-[#111827]">{item.name}</span>
                  <span className="font-mono tabular-nums text-[#DC2626]">
                    {item.currentStock} / {item.minStock} {item.unit}
                  </span>
                </div>
              ))
            )}
            {metrics.pendingPurchases.map((p) => (
              <div key={p.id} className="flex items-center justify-between text-xs pt-2 text-[#EA580C]">
                <span>Pending PO: {p.purchaseNumber} ({p.supplierName})</span>
                <span className="font-mono tabular-nums">{formatMoney(p.totalAmount, cur)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Most Profitable Products + Rating + Activity */}
        <div
          onClick={() => navigate('/crm/sales')}
          className="bg-white rounded-xl border border-[#E5E7EB] p-5 hover:border-[#F97316] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold text-[#111827]">
              Most Profitable &amp; Guest Rating
            </h3>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C]">
              <Star className="w-3.5 h-3.5 fill-[#F97316] text-[#F97316]" />
              {metrics.avgRating} / 5.0
            </span>
          </div>
          <div className="space-y-2">
            {metrics.mostProfitable.map((p) => (
              <div key={p.name} className="flex items-center justify-between text-xs py-1.5 border-b last:border-b-0 border-slate-100">
                <span className="text-[#111827] font-medium truncate pr-2">{p.name}</span>
                <span className="font-mono tabular-nums text-[#16A34A] shrink-0">
                  +{formatMoney(p.profit, cur)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Latest Customers & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div
          onClick={() => navigate('/crm/customers')}
          className="bg-white rounded-xl border border-[#E5E7EB] p-5 hover:border-[#F97316] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold text-[#111827]">Latest Customers</h3>
            <ArrowUpRight className="w-4 h-4 text-[#64748B]" />
          </div>
          <div className="space-y-2">
            {data.customers.slice(0, 5).map((c) => (
              <div key={c.id} className="flex items-center justify-between text-xs py-1.5 border-b last:border-b-0 border-slate-100">
                <div>
                  <span className="font-medium text-[#111827]">{c.fullName}</span>
                  <span className="text-[#64748B] ml-2">{c.cityArea}</span>
                </div>
                <span className="font-mono tabular-nums text-[#111827]">
                  {c.totalOrders} orders · {formatMoney(c.totalSpending, cur)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div
          onClick={() => navigate('/crm/activity')}
          className="bg-white rounded-xl border border-[#E5E7EB] p-5 hover:border-[#F97316] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold text-[#111827]">Recent Activity</h3>
            <ArrowUpRight className="w-4 h-4 text-[#64748B]" />
          </div>
          <div className="space-y-2">
            {data.activity.map((act) => (
              <div key={act.id} className="flex items-center justify-between text-xs py-1.5 border-b last:border-b-0 border-slate-100 gap-3">
                <div className="truncate">
                  <span className="font-medium text-[#111827]">{act.actorName}</span>{' '}
                  <span className="text-[#64748B]">{act.action} · {act.entityId}</span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#64748B] shrink-0">
                  {new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
