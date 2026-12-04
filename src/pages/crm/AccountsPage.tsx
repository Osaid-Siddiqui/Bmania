import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/dexieDb';
import { useAuth } from '../../contexts/AuthContext';
import { useDataQuery } from '../../hooks/useDataSync';
import { dataService, emitDbChange } from '../../services/dataService';
import { downloadCsv } from '../../utils/exportUtils';
import { formatMoney } from '../../utils/formatCurrency';
import { Modal, PageHeader } from '../../components/common/UiPrimitives';
import type { ExpenseCategory } from '../../types/domain';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Rent',
  'Salaries',
  'Electricity',
  'Gas',
  'Water',
  'Packaging',
  'Delivery',
  'Maintenance',
  'Marketing',
  'Miscellaneous',
];

const COLORS = ['#F97316', '#0F172A', '#16A34A', '#3B82F6', '#EAB308', '#EC4899', '#8B5CF6', '#14B8A6'];

export function AccountsPage() {
  const { user } = useAuth();
  const { data } = useDataQuery(
    async () => {
      const [orders, expenses, suppliers, cashSessions, settings] = await Promise.all([
        db.orders.toArray(),
        db.expenses.orderBy('date').reverse().toArray(),
        db.suppliers.toArray(),
        db.cashRegisterSessions.orderBy('openedAt').reverse().toArray(),
        db.settings.get('singleton'),
      ]);
      return { orders, expenses, suppliers, cashSessions, settings };
    },
    { orders: [], expenses: [], suppliers: [], cashSessions: [], settings: undefined }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';
  const [period, setPeriod] = useState<'all' | 'month' | 'week' | 'today'>('all');
  const [expenseModal, setExpenseModal] = useState(false);

  const [eCat, setECat] = useState<ExpenseCategory>('Electricity');
  const [eDesc, setEDesc] = useState('');
  const [eAmt, setEAmt] = useState('');
  const [eDate, setEDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [eMethod, setEMethod] = useState<'Cash' | 'Bank Transfer' | 'Card'>('Bank Transfer');
  const [eRef, setERef] = useState('');

  const pnl = useMemo(() => {
    const now = new Date();
    const inRange = (isoDate: string) => {
      if (period === 'all') return true;
      const d = new Date(isoDate);
      if (period === 'today') return isoDate.startsWith(now.toISOString().split('T')[0]);
      if (period === 'week') return (now.getTime() - d.getTime()) <= 7 * 86400000;
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    };

    const paidOrders = data.orders.filter((o) => o.status !== 'Cancelled' && o.paymentStatus === 'Paid' && inRange(o.orderDate));
    const refundedOrders = data.orders.filter((o) => o.paymentStatus === 'Refunded' && inRange(o.orderDate));

    const grossSales = paidOrders.reduce((s, o) => s + o.subtotal + o.taxAmount + o.deliveryFee, 0);
    const discounts = paidOrders.reduce((s, o) => s + o.discount, 0);
    const refunds = refundedOrders.reduce((s, o) => s + o.finalTotal, 0);
    const netSales = grossSales - discounts - refunds;
    const cogs = paidOrders.reduce((s, o) => s + o.cogsTotal, 0);
    const grossProfit = netSales - cogs;

    const filteredExpenses = data.expenses.filter((e) => inRange(e.date + 'T12:00:00'));
    const operatingExpenses = filteredExpenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = grossProfit - operatingExpenses;

    const supplierPayables = data.suppliers.reduce((s, sup) => s + sup.outstandingBalance, 0);
    const cashSales = paidOrders.filter((o) => o.paymentMethod === 'Cash').reduce((s, o) => s + o.finalTotal, 0);
    const cashExpenses = filteredExpenses.filter((e) => e.paymentMethod === 'Cash').reduce((s, e) => s + e.amount, 0);
    const cashBalance = cashSales - cashExpenses;

    const byCategoryMap = new Map<string, number>();
    for (const e of filteredExpenses) {
      byCategoryMap.set(e.category, Number(((byCategoryMap.get(e.category) ?? 0) + e.amount).toFixed(2)));
    }
    const expenseBreakdown = [...byCategoryMap.entries()].map(([name, value]) => ({ name, value }));

    const cashFlowChart = [
      { label: 'Net Sales', amount: Number(netSales.toFixed(2)) },
      { label: 'COGS', amount: Number(cogs.toFixed(2)) },
      { label: 'Expenses', amount: Number(operatingExpenses.toFixed(2)) },
      { label: 'Net Profit', amount: Number(netProfit.toFixed(2)) },
    ];

    return {
      netSales,
      cogs,
      grossProfit,
      operatingExpenses,
      netProfit,
      supplierPayables,
      refunds,
      cashBalance,
      filteredExpenses,
      expenseBreakdown,
      cashFlowChart,
    };
  }, [data, period]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(eAmt) || 0;
    if (amt <= 0) return;
    await dataService.createExpense(
      {
        category: eCat,
        description: eDesc.trim(),
        amount: amt,
        date: eDate,
        paymentMethod: eMethod,
        receiptReference: eRef.trim(),
        notes: '',
      },
      user?.fullName ?? 'Staff',
      user?.role ?? 'admin'
    );
    toast.success('Expense recorded.');
    setExpenseModal(false);
    setEDesc('');
    setEAmt('');
    setERef('');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Accounts, Expenses & Profit/Loss"
        subtitle="Real-time P&L calculations, COGS tracking, cash register closing, and expense ledger."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-lg">
              {(['all', 'month', 'week', 'today'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                    period === p ? 'bg-[#111827] text-white' : 'text-[#64748B]'
                  }`}
                >
                  {p === 'all' ? 'All Time' : p === 'month' ? 'This Month' : p === 'week' ? '7 Days' : 'Today'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'bmania-expenses.csv',
                  ['Date', 'Category', 'Description', 'Payment Method', 'Amount'],
                  pnl.filteredExpenses.map((e) => [e.date, e.category, e.description, e.paymentMethod, e.amount.toFixed(2)])
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export P&amp;L
            </button>
            <button
              type="button"
              onClick={() => setExpenseModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Record Expense
            </button>
          </div>
        }
      />

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Net Sales (Collected)', val: pnl.netSales, tone: 'text-[#111827]' },
          { label: 'Cost of Goods Sold (COGS)', val: pnl.cogs, tone: 'text-[#64748B]' },
          { label: 'Gross Profit', val: pnl.grossProfit, tone: 'text-[#16A34A]' },
          { label: 'Operating Expenses', val: pnl.operatingExpenses, tone: 'text-[#DC2626]' },
          { label: 'Net Profit', val: pnl.netProfit, tone: pnl.netProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]' },
          { label: 'Supplier Payables', val: pnl.supplierPayables, tone: 'text-[#EA580C]' },
          { label: 'Refunds Issued', val: pnl.refunds, tone: 'text-[#DC2626]' },
          { label: 'Net Cash Balance', val: pnl.cashBalance, tone: 'text-[#111827]' },
        ].map((card) => (
          <div key={card.label} className="bg-white rounded-xl border border-[#E5E7EB] p-4">
            <div className="text-xs text-[#64748B]">{card.label}</div>
            <div className={`font-display text-xl font-bold mt-2 tabular-nums ${card.tone}`}>
              {formatMoney(card.val, cur)}
            </div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
          <h3 className="font-display text-sm font-semibold text-[#111827] mb-4">P&amp;L Breakdown</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pnl.cashFlowChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="amount" fill="#F97316" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E5E7EB] p-5">
          <h3 className="font-display text-sm font-semibold text-[#111827] mb-4">Expense Breakdown by Category</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pnl.expenseBreakdown} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80} paddingAngle={2}>
                  {pnl.expenseBreakdown.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Expense Ledger + Cash Register Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E7EB] font-display text-sm font-semibold text-[#111827]">
            Expense Ledger
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-[#E5E7EB]">
                <tr className="text-left text-[#64748B]">
                  <th className="py-2.5 px-4 font-medium">Date</th>
                  <th className="py-2.5 px-4 font-medium">Category</th>
                  <th className="py-2.5 px-4 font-medium">Description</th>
                  <th className="py-2.5 px-4 font-medium">Method</th>
                  <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                  <th className="py-2.5 px-4 font-medium text-right">Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pnl.filteredExpenses.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#64748B]">{e.date}</td>
                    <td className="py-2.5 px-4 font-medium text-[#111827]">{e.category}</td>
                    <td className="py-2.5 px-4 text-[#64748B]">{e.description}</td>
                    <td className="py-2.5 px-4 text-[#64748B]">{e.paymentMethod}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#DC2626] tabular-nums">
                      {formatMoney(e.amount, cur)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await db.expenses.delete(e.id);
                          emitDbChange('expenses');
                          toast.success('Expense deleted.');
                        }}
                        className="p-1 text-[#DC2626] hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-[#111827]">Cash Register Closings</h3>
          <div className="space-y-2.5">
            {data.cashSessions.map((cs) => (
              <div key={cs.id} className="p-3 rounded-lg bg-slate-50 border border-[#E5E7EB] text-xs space-y-1">
                <div className="flex justify-between font-semibold text-[#111827]">
                  <span>{cs.openedBy}</span>
                  <span className={cs.status === 'Open' ? 'text-[#16A34A]' : 'text-[#64748B]'}>{cs.status}</span>
                </div>
                <div className="flex justify-between text-[#64748B]">
                  <span>Opening: {formatMoney(cs.openingCash, cur)}</span>
                  <span>Sales: +{formatMoney(cs.cashSales, cur)}</span>
                </div>
                <div className="flex justify-between font-mono font-semibold text-[#111827]">
                  <span>Expected: {formatMoney(cs.expectedCash, cur)}</span>
                  {cs.actualCash !== undefined && <span>Diff: {formatMoney(cs.difference ?? 0, cur)}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Add Expense Modal */}
      <Modal open={expenseModal} onClose={() => setExpenseModal(false)} title="Record Operating Expense" maxWidth="max-w-md">
        <form onSubmit={handleAddExpense} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium mb-1">Category</label>
              <select value={eCat} onChange={(e) => setECat(e.target.value as ExpenseCategory)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Date</label>
              <input type="date" required value={eDate} onChange={(e) => setEDate(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Description</label>
            <input type="text" required value={eDesc} onChange={(e) => setEDesc(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium mb-1">Amount ({cur.trim()})</label>
              <input type="number" step="1" required value={eAmt} onChange={(e) => setEAmt(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium mb-1">Payment Method</label>
              <select value={eMethod} onChange={(e) => setEMethod(e.target.value as 'Cash' | 'Bank Transfer' | 'Card')} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Receipt Ref #</label>
            <input type="text" value={eRef} onChange={(e) => setERef(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setExpenseModal(false)} className="px-4 py-2 rounded-lg border border-[#E5E7EB]">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold">Save Expense</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
