import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ChefHat,
  Clock,
  CreditCard,
  PackageCheck,
  ShoppingBag,
  Truck,
  UserCheck,
} from 'lucide-react';
import { db } from '../../db/dexieDb';
import { useDataQuery } from '../../hooks/useDataSync';
import { formatMoney } from '../../utils/formatCurrency';
import { OrderStatusBadge, PageHeader } from '../../components/common/UiPrimitives';

export function ManagerDashboardPage() {
  const { data } = useDataQuery(
    async () => {
      const today = new Date().toISOString().split('T')[0];
      const [orders, inventory, purchases, attendance, employees, settings] = await Promise.all([
        db.orders.orderBy('orderDate').reverse().toArray(),
        db.inventoryItems.toArray(),
        db.purchases.where('status').equals('Pending').toArray(),
        db.attendance.where('date').equals(today).toArray(),
        db.employees.where('status').equals('Active').toArray(),
        db.settings.get('singleton'),
      ]);
      return { orders, inventory, purchases, attendance, employees, settings };
    },
    { orders: [], inventory: [], purchases: [], attendance: [], employees: [], settings: undefined }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';

  const ops = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const todaysOrders = data.orders.filter((o) => o.orderDate.startsWith(today) && o.status !== 'Cancelled');
    const todaysRevenue = todaysOrders.reduce((s, o) => s + o.finalTotal, 0);
    const activeKitchen = data.orders.filter((o) => ['New', 'Confirmed', 'Preparing'].includes(o.status));
    const readyQueue = data.orders.filter((o) => o.status === 'Ready');
    const lowStock = data.inventory.filter((i) => i.currentStock <= i.minStock);
    const expiringSoon = data.inventory.filter((i) => {
      const diff = (new Date(i.expiryDate).getTime() - Date.now()) / 86400000;
      return diff <= 5;
    });
    return { todaysOrders, todaysRevenue, activeKitchen, readyQueue, lowStock, expiringSoon };
  }, [data]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manager Operations Console"
        subtitle="Floor supervision, kitchen throughput, stock replenishment, and daily staff shift coverage."
        actions={
          <div className="flex items-center gap-2.5">
            <Link
              to="/crm/pos"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-[#E5E7EB] bg-white hover:bg-slate-50 text-[#111827]"
            >
              <CreditCard className="w-4 h-4 text-[#F97316]" />
              Open POS
            </Link>
            <Link
              to="/crm/kitchen"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white"
            >
              <ChefHat className="w-4 h-4" />
              Live Kitchen Display
            </Link>
          </div>
        }
      />

      {/* Operations KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#E5E7EB] p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Today&apos;s Revenue</span>
            <ShoppingBag className="w-4 h-4 text-[#F97316]" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-[#111827] tabular-nums">
            {formatMoney(ops.todaysRevenue, cur)}
          </div>
          <div className="text-xs text-[#64748B] mt-1">{ops.todaysOrders.length} orders today</div>
        </div>

        <div className="bg-white rounded-xl border border-[#E5E7EB] p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Kitchen Queue</span>
            <Clock className="w-4 h-4 text-[#EAB308]" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-[#111827] tabular-nums">
            {ops.activeKitchen.length}
          </div>
          <div className="text-xs text-[#16A34A] mt-1">{ops.readyQueue.length} ready for pickup/dispatch</div>
        </div>

        <div className="bg-white rounded-xl border border-[#E5E7EB] p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Stock &amp; Expiry Alerts</span>
            <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-[#111827] tabular-nums">
            {ops.lowStock.length}
          </div>
          <div className="text-xs text-[#64748B] mt-1">{ops.expiringSoon.length} expiring within 5 days</div>
        </div>

        <div className="bg-white rounded-xl border border-[#E5E7EB] p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Staff On Shift Today</span>
            <UserCheck className="w-4 h-4 text-[#16A34A]" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-[#111827] tabular-nums">
            {data.attendance.length} / {data.employees.length}
          </div>
          <div className="text-xs text-[#64748B] mt-1">{data.purchases.length} pending supplier POs</div>
        </div>
      </div>

      {/* Floor Operations Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-xl border border-[#E5E7EB] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold text-[#111827]">
              Active Service Queue
            </h2>
            <Link to="/crm/orders" className="text-xs font-medium text-[#EA580C] hover:underline">
              Manage All Orders →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-[#E5E7EB]">
                  <th className="pb-2.5 font-medium">Order</th>
                  <th className="pb-2.5 font-medium">Customer</th>
                  <th className="pb-2.5 font-medium">Type</th>
                  <th className="pb-2.5 font-medium">Status</th>
                  <th className="pb-2.5 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ops.activeKitchen.concat(ops.readyQueue).slice(0, 7).map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50">
                    <td className="py-2.5 font-mono text-xs font-semibold">{o.orderNumber}</td>
                    <td className="py-2.5 text-xs text-[#111827]">{o.customerName}</td>
                    <td className="py-2.5 text-xs text-[#64748B]">{o.orderType} · {o.source}</td>
                    <td className="py-2.5"><OrderStatusBadge status={o.status} /></td>
                    <td className="py-2.5 text-right font-mono text-xs tabular-nums">{formatMoney(o.finalTotal, cur)}</td>
                  </tr>
                ))}
                {ops.activeKitchen.length === 0 && ops.readyQueue.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-[#64748B]">
                      No active orders in queue right now.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          {/* Pending Purchases */}
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-semibold text-[#111827] flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#F97316]" />
                Pending Supplier Deliveries
              </h2>
              <Link to="/crm/suppliers" className="text-xs font-medium text-[#EA580C] hover:underline">
                Receive POs →
              </Link>
            </div>
            {data.purchases.length === 0 ? (
              <p className="text-xs text-[#64748B]">All purchase orders have been received.</p>
            ) : (
              <div className="space-y-2.5">
                {data.purchases.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-50 border border-[#E5E7EB]">
                    <div>
                      <div className="font-semibold text-[#111827]">{p.purchaseNumber} · {p.supplierName}</div>
                      <div className="text-[#64748B]">{p.items.length} items · Invoice {p.invoiceNumber}</div>
                    </div>
                    <span className="font-mono font-semibold tabular-nums">{formatMoney(p.totalAmount, cur)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Stock Watchlist */}
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-semibold text-[#111827] flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-[#F97316]" />
                Inventory Reorder &amp; Expiry Watch
              </h2>
              <Link to="/crm/inventory" className="text-xs font-medium text-[#EA580C] hover:underline">
                Inventory →
              </Link>
            </div>
            <div className="space-y-2">
              {ops.lowStock.map((i) => (
                <div key={i.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100">
                  <span className="font-medium text-[#111827]">{i.name}</span>
                  <span className="font-mono text-[#DC2626] tabular-nums">
                    {i.currentStock} {i.unit} (min {i.minStock})
                  </span>
                </div>
              ))}
              {ops.expiringSoon.map((i) => (
                <div key={`exp_${i.id}`} className="flex items-center justify-between text-xs py-1.5 border-b last:border-b-0 border-slate-100">
                  <span className="text-[#64748B]">{i.name}</span>
                  <span className="font-mono text-[#EAB308]">Expires {i.expiryDate}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
