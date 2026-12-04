import React, { useMemo, useState } from 'react';
import { Download, Edit3, Eye, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/dexieDb';
import { useAuth } from '../../contexts/AuthContext';
import { useDataQuery } from '../../hooks/useDataSync';
import { dataService, emitDbChange, uid } from '../../services/dataService';
import { downloadCsv } from '../../utils/exportUtils';
import { formatMoney } from '../../utils/formatCurrency';
import {
  ConfirmDialog,
  Modal,
  OrderStatusBadge,
  PageHeader,
  SegmentBadge,
} from '../../components/common/UiPrimitives';
import type { Customer, CustomerSegment } from '../../types/domain';

const SEGMENTS: ('All' | CustomerSegment)[] = ['All', 'VIP', 'Regular', 'Returning', 'New', 'Inactive'];

export function CustomersPage() {
  const { user } = useAuth();
  const { data } = useDataQuery(
    async () => {
      const [customers, orders, feedback, loyalty, settings] = await Promise.all([
        db.customers.toArray(),
        db.orders.orderBy('orderDate').reverse().toArray(),
        db.customerFeedback.toArray(),
        db.loyaltyTransactions.orderBy('createdAt').reverse().toArray(),
        db.settings.get('singleton'),
      ]);
      return { customers, orders, feedback, loyalty, settings };
    },
    { customers: [], orders: [], feedback: [], loyalty: [], settings: undefined }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';

  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'All' | CustomerSegment>('All');
  const [sortBy, setSortBy] = useState<'spending' | 'orders' | 'recent'>('spending');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [detailCustomer, setDetailCustomer] = useState<Customer | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  const [fName, setFName] = useState('');
  const [fPhone, setFPhone] = useState('');
  const [fEmail, setFEmail] = useState('');
  const [fAddress, setFAddress] = useState('');
  const [fCity, setFCity] = useState('DHA Phase 6');
  const [fNotes, setFNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.customers
      .filter((c) => {
        if (segmentFilter !== 'All' && c.customerType !== segmentFilter) return false;
        if (q && !c.fullName.toLowerCase().includes(q) && !c.phone.includes(q) && !c.email.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'spending') return b.totalSpending - a.totalSpending;
        if (sortBy === 'orders') return b.totalOrders - a.totalOrders;
        return new Date(b.lastOrderDate ?? 0).getTime() - new Date(a.lastOrderDate ?? 0).getTime();
      });
  }, [data.customers, search, segmentFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openAdd = () => {
    setEditingCustomer(null);
    setFName('');
    setFPhone('');
    setFEmail('');
    setFAddress('');
    setFCity('DHA Phase 6');
    setFNotes('');
    setFormOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditingCustomer(c);
    setFName(c.fullName);
    setFPhone(c.phone);
    setFEmail(c.email);
    setFAddress(c.address);
    setFCity(c.cityArea);
    setFNotes(c.notes);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    if (editingCustomer) {
      await db.customers.update(editingCustomer.id, {
        fullName: fName.trim(),
        phone: fPhone.trim(),
        email: fEmail.trim(),
        address: fAddress.trim(),
        cityArea: fCity.trim(),
        notes: fNotes.trim(),
      });
      await dataService.logActivity(user?.fullName ?? 'Staff', user?.role ?? 'admin', 'Updated Customer', 'Customer', editingCustomer.id, fName);
      toast.success('Customer updated.');
    } else {
      const id = uid('cus');
      await db.customers.put({
        id,
        fullName: fName.trim(),
        phone: fPhone.trim(),
        email: fEmail.trim(),
        address: fAddress.trim(),
        cityArea: fCity.trim(),
        registrationDate: now.split('T')[0],
        customerType: 'New',
        totalOrders: 0,
        totalSpending: 0,
        averageOrderValue: 0,
        lastOrderDate: null,
        preferredProducts: [],
        loyaltyPoints: 0,
        notes: fNotes.trim(),
        createdAt: now,
      });
      await dataService.logActivity(user?.fullName ?? 'Staff', user?.role ?? 'admin', 'Created Customer', 'Customer', id, fName);
      toast.success('Customer added.');
    }
    emitDbChange('customers');
    setFormOpen(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await db.customers.delete(deleteTarget.id);
    emitDbChange('customers');
    toast.success(`${deleteTarget.fullName} deleted.`);
    setDeleteTarget(null);
  };

  const detailBundle = useMemo(() => {
    if (!detailCustomer) return null;
    const custOrders = data.orders.filter((o) => o.customerId === detailCustomer.id);
    const custFeedback = data.feedback.filter((f) => f.customerId === detailCustomer.id);
    const custLoyalty = data.loyalty.filter((l) => l.customerId === detailCustomer.id);
    return { custOrders, custFeedback, custLoyalty };
  }, [detailCustomer, data]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer CRM"
        subtitle="Manage customer profiles, automatic segmentation, lifetime value, and order timelines."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'bmania-customers.csv',
                  ['Name', 'Phone', 'Email', 'Area', 'Segment', 'Orders', 'Total Spend', 'Loyalty Points'],
                  filtered.map((c) => [
                    c.fullName,
                    c.phone,
                    c.email,
                    c.cityArea,
                    c.customerType,
                    c.totalOrders,
                    c.totalSpending.toFixed(2),
                    c.loyaltyPoints,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Customer
            </button>
          </div>
        }
      />

      {/* Segment Tabs & Controls */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {SEGMENTS.map((seg) => (
            <button
              key={seg}
              type="button"
              onClick={() => {
                setSegmentFilter(seg);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                segmentFilter === seg ? 'bg-white text-[#111827] shadow-sm' : 'text-[#64748B]'
              }`}
            >
              {seg}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, phone..."
              className="pl-9 pr-3 py-1.5 text-xs border border-[#E5E7EB] rounded-lg"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'spending' | 'orders' | 'recent')}
            className="px-3 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white"
          >
            <option value="spending">Sort: Highest Spend</option>
            <option value="orders">Sort: Most Orders</option>
            <option value="recent">Sort: Most Recent</option>
          </select>
        </div>
      </div>

      {/* Customer Data Table */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-[#E5E7EB]">
              <tr className="text-left text-xs text-[#64748B]">
                <th className="py-3 px-4 font-medium">Customer</th>
                <th className="py-3 px-4 font-medium">Phone</th>
                <th className="py-3 px-4 font-medium text-right">Total Orders</th>
                <th className="py-3 px-4 font-medium text-right">Total Spending</th>
                <th className="py-3 px-4 font-medium">Last Order</th>
                <th className="py-3 px-4 font-medium">Segment</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginated.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <div className="text-xs font-semibold text-[#111827]">{c.fullName}</div>
                    <div className="text-[11px] text-[#64748B]">{c.cityArea}</div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[#111827]">{c.phone}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{c.totalOrders}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                    {formatMoney(c.totalSpending, cur)}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#64748B] font-mono tabular-nums">
                    {c.lastOrderDate ? new Date(c.lastOrderDate).toLocaleDateString() : '—'}
                  </td>
                  <td className="py-3 px-4">
                    <SegmentBadge segment={c.customerType} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setDetailCustomer(c)}
                        className="p-1.5 rounded-lg border border-[#E5E7EB] hover:bg-slate-100 cursor-pointer"
                        title="Customer Profile"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="p-1.5 rounded-lg border border-[#E5E7EB] hover:bg-slate-100 cursor-pointer"
                        title="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        className="p-1.5 rounded-lg border border-[#E5E7EB] text-[#DC2626] hover:bg-red-50 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[#E5E7EB] flex items-center justify-between text-xs text-[#64748B]">
          <span>
            Showing {paginated.length} of {filtered.length} customers
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1 rounded border border-[#E5E7EB] disabled:opacity-40"
            >
              Prev
            </button>
            <span className="font-mono tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 rounded border border-[#E5E7EB] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Customer Detail Modal */}
      <Modal
        open={Boolean(detailCustomer)}
        onClose={() => setDetailCustomer(null)}
        title={detailCustomer?.fullName ?? ''}
        subtitle={detailCustomer ? `${detailCustomer.phone} · ${detailCustomer.cityArea} · Member since ${detailCustomer.registrationDate}` : ''}
        maxWidth="max-w-3xl"
      >
        {detailCustomer && detailBundle && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 border border-[#E5E7EB]">
                <div className="text-[#64748B]">Total Orders</div>
                <div className="font-display text-lg font-bold mt-1 tabular-nums">{detailCustomer.totalOrders}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-[#E5E7EB]">
                <div className="text-[#64748B]">Lifetime Spend</div>
                <div className="font-display text-lg font-bold mt-1 tabular-nums">{formatMoney(detailCustomer.totalSpending, cur)}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-[#E5E7EB]">
                <div className="text-[#64748B]">Avg Order Value</div>
                <div className="font-display text-lg font-bold mt-1 tabular-nums">{formatMoney(detailCustomer.averageOrderValue, cur)}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-[#E5E7EB]">
                <div className="text-[#64748B]">Loyalty Points</div>
                <div className="font-display text-lg font-bold text-[#EA580C] mt-1 tabular-nums">{detailCustomer.loyaltyPoints} pts</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-lg border border-[#E5E7EB] space-y-1">
                <div className="font-semibold text-[#111827]">Profile &amp; Preferences</div>
                <div>Email: {detailCustomer.email || '—'}</div>
                <div>Address: {detailCustomer.address}</div>
                <div>Favorites: {detailCustomer.preferredProducts.join(', ') || 'None yet'}</div>
                <div>Notes: {detailCustomer.notes || '—'}</div>
              </div>
              <div className="p-3.5 rounded-lg border border-[#E5E7EB] space-y-1">
                <div className="font-semibold text-[#111827]">Feedback &amp; Loyalty Ledger</div>
                {detailBundle.custFeedback.length === 0 ? (
                  <div className="text-[#64748B]">No feedback recorded yet.</div>
                ) : (
                  detailBundle.custFeedback.map((fb) => (
                    <div key={fb.id} className="text-[#111827]">
                      ★ {fb.rating}/5 ({fb.orderNumber}): {fb.message}
                    </div>
                  ))
                )}
                {detailBundle.custLoyalty.slice(0, 3).map((lt) => (
                  <div key={lt.id} className="text-[#64748B]">
                    {lt.type}: {lt.points > 0 ? `+${lt.points}` : lt.points} pts · {lt.description}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="font-semibold text-[#111827] mb-2">Order &amp; Interaction Timeline</div>
              <div className="divide-y divide-slate-100 border border-[#E5E7EB] rounded-lg">
                {detailBundle.custOrders.length === 0 ? (
                  <div className="p-4 text-center text-[#64748B]">No orders placed yet.</div>
                ) : (
                  detailBundle.custOrders.map((o) => (
                    <div key={o.id} className="p-3 flex items-center justify-between gap-3">
                      <div>
                        <span className="font-mono font-semibold text-[#111827]">{o.orderNumber}</span>
                        <span className="text-[#64748B] ml-2">
                          {o.items.map((i) => `${i.quantity}x ${i.productName}`).join(', ')}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <OrderStatusBadge status={o.status} />
                        <span className="font-mono font-semibold tabular-nums">
                          {formatMoney(o.finalTotal, cur)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Add/Edit Customer Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingCustomer ? 'Edit Customer' : 'Add Customer'}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Full Name</label>
            <input type="text" required value={fName} onChange={(e) => setFName(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label className="block font-medium mb-1">Phone Number</label>
            <input type="tel" required value={fPhone} onChange={(e) => setFPhone(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label className="block font-medium mb-1">Email</label>
            <input type="email" value={fEmail} onChange={(e) => setFEmail(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium mb-1">City / Area</label>
              <input type="text" value={fCity} onChange={(e) => setFCity(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            </div>
            <div>
              <label className="block font-medium mb-1">Address</label>
              <input type="text" value={fAddress} onChange={(e) => setFAddress(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Customer Notes</label>
            <textarea value={fNotes} onChange={(e) => setFNotes(e.target.value)} rows={2} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg border border-[#E5E7EB]">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold">
              Save Customer
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Customer"
        message={`Are you sure you want to delete ${deleteTarget?.fullName}? Historical orders will remain in the ledger.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
