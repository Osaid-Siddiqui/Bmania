import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { db } from '../../db/dexieDb';
import { useDataQuery } from '../../hooks/useDataSync';
import { downloadCsv, downloadExcelSpreadsheet } from '../../utils/exportUtils';
import { formatMoney } from '../../utils/formatCurrency';
import { PageHeader } from '../../components/common/UiPrimitives';

const COLORS = ['#F97316', '#0F172A', '#16A34A', '#3B82F6', '#EAB308'];

export function SalesReportsPage() {
  const { data } = useDataQuery(
    async () => {
      const [orders, products, settings] = await Promise.all([
        db.orders.orderBy('orderDate').reverse().toArray(),
        db.products.toArray(),
        db.settings.get('singleton'),
      ]);
      return { orders, products, settings };
    },
    { orders: [], products: [], settings: undefined }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';
  const [range, setRange] = useState<'all' | 'today' | '7d' | '30d'>('all');

  const analytics = useMemo(() => {
    const now = Date.now();
    const todayStr = new Date().toISOString().split('T')[0];
    const scoped = data.orders.filter((o) => {
      if (range === 'all') return true;
      if (range === 'today') return o.orderDate.startsWith(todayStr);
      const days = range === '7d' ? 7 : 30;
      return now - new Date(o.orderDate).getTime() <= days * 86400000;
    });

    const valid = scoped.filter((o) => o.status !== 'Cancelled');
    const cancelled = scoped.filter((o) => o.status === 'Cancelled');
    const refunded = scoped.filter((o) => o.paymentStatus === 'Refunded');

    const totalRevenue = valid.reduce((s, o) => s + o.finalTotal, 0);
    const totalItems = valid.reduce((s, o) => s + o.items.reduce((a, b) => a + b.quantity, 0), 0);
    const aov = valid.length > 0 ? totalRevenue / valid.length : 0;
    const cashSales = valid.filter((o) => o.paymentMethod === 'Cash').reduce((s, o) => s + o.finalTotal, 0);
    const onlineSales = valid.filter((o) => o.paymentMethod !== 'Cash').reduce((s, o) => s + o.finalTotal, 0);
    const discounts = valid.reduce((s, o) => s + o.discount, 0);
    const refundTotal = refunded.reduce((s, o) => s + o.finalTotal, 0);

    const sourceMap = new Map<string, number>();
    const payMap = new Map<string, number>();
    const prodMap = new Map<string, { name: string; category: string; qty: number; revenue: number }>();
    const prodCatLookup = new Map(data.products.map((p) => [p.id, p.categoryName]));

    for (const o of valid) {
      sourceMap.set(o.source, Number(((sourceMap.get(o.source) ?? 0) + o.finalTotal).toFixed(2)));
      payMap.set(o.paymentMethod, Number(((payMap.get(o.paymentMethod) ?? 0) + o.finalTotal).toFixed(2)));
      for (const it of o.items) {
        const curP = prodMap.get(it.productName) ?? {
          name: it.productName,
          category: prodCatLookup.get(it.productId) ?? 'Menu',
          qty: 0,
          revenue: 0,
        };
        curP.qty += it.quantity;
        curP.revenue = Number((curP.revenue + it.lineTotal).toFixed(2));
        prodMap.set(it.productName, curP);
      }
    }

    const byProduct = [...prodMap.values()].sort((a, b) => b.revenue - a.revenue);
    const bySource = [...sourceMap.entries()].map(([name, value]) => ({ name, value }));
    const byPayment = [...payMap.entries()].map(([name, value]) => ({ name, value }));

    return {
      totalRevenue,
      totalOrders: valid.length,
      totalItems,
      aov,
      cashSales,
      onlineSales,
      discounts,
      refundTotal,
      cancelledCount: cancelled.length,
      byProduct,
      bySource,
      byPayment,
    };
  }, [data, range]);

  const exportCsvReport = () => {
    downloadCsv(
      `bmania-sales-${range}.csv`,
      ['Product', 'Category', 'Quantity Sold', 'Revenue'],
      analytics.byProduct.map((p) => [p.name, p.category, p.qty, p.revenue.toFixed(2)])
    );
  };

  const exportExcelReport = () => {
    downloadExcelSpreadsheet(
      `bmania-sales-${range}.xls`,
      'Sales Report',
      ['Product', 'Category', 'Quantity Sold', 'Revenue'],
      analytics.byProduct.map((p) => [p.name, p.category, p.qty, Number(p.revenue.toFixed(2))])
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales & Revenue Analytics"
        subtitle="Product, category, payment method, and order source breakdowns with CSV, Excel, and PDF export."
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-lg">
              {(['all', 'today', '7d', '30d'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    range === r ? 'bg-[#F97316] text-white' : 'text-[#64748B]'
                  }`}
                >
                  {r === 'all' ? 'All' : r === 'today' ? 'Today' : r.toUpperCase()}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={exportCsvReport}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              CSV
            </button>
            <button
              type="button"
              onClick={exportExcelReport}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white hover:bg-slate-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#111827] text-white cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print PDF
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Revenue', val: formatMoney(analytics.totalRevenue, cur) },
          { label: 'Total Orders', val: String(analytics.totalOrders) },
          { label: 'Items Sold', val: String(analytics.totalItems) },
          { label: 'Avg Order Value', val: formatMoney(analytics.aov, cur) },
          { label: 'Cash vs Card/Online', val: `${formatMoney(analytics.cashSales, cur)} / ${formatMoney(analytics.onlineSales, cur)}` },
        ].map((card) => (
          <div key={card.label} className="bg-white rounded-xl border border-[#E5E7EB] p-4">
            <div className="text-xs text-[#64748B]">{card.label}</div>
            <div className="font-display text-lg font-bold text-[#111827] mt-1.5 tabular-nums">{card.val}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
          <h3 className="font-display text-sm font-semibold text-[#111827] mb-4">Order Source Breakdown</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.bySource}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="value" fill="#F97316" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
          <h3 className="font-display text-sm font-semibold text-[#111827] mb-4">Payment Method Breakdown</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={analytics.byPayment} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80} paddingAngle={3}>
                  {analytics.byPayment.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Product-wise Sales Table */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between text-xs">
          <span className="font-display text-sm font-semibold text-[#111827]">Product-Wise Sales Performance</span>
          <span className="text-[#64748B]">
            Discounts: {formatMoney(analytics.discounts, cur)} · Refunds: {formatMoney(analytics.refundTotal, cur)} · Cancelled: {analytics.cancelledCount}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E7EB]">
              <tr className="text-left text-[#64748B]">
                <th className="py-3 px-4 font-medium">Product</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium text-right">Units Sold</th>
                <th className="py-3 px-4 font-medium text-right">Gross Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.byProduct.map((p) => (
                <tr key={p.name} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-semibold text-[#111827]">{p.name}</td>
                  <td className="py-2.5 px-4 text-[#64748B]">{p.category}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{p.qty}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                    {formatMoney(p.revenue, cur)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
