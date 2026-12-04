import React, { useMemo, useState } from 'react';
import { Download, Eye, Plus, Printer, Search, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/dexieDb';
import { useAuth } from '../../contexts/AuthContext';
import { useDataQuery } from '../../hooks/useDataSync';
import { dataService, emitDbChange, uid } from '../../services/dataService';
import { downloadCsv } from '../../utils/exportUtils';
import { formatMoney } from '../../utils/formatCurrency';
import {
  Modal,
  OrderStatusBadge,
  PageHeader,
  PaymentStatusBadge,
  ReceiptModal,
} from '../../components/common/UiPrimitives';
import type { Order, OrderSource, OrderStatus, OrderType, PaymentMethod, PaymentStatus } from '../../types/domain';

const ALL_STATUSES: OrderStatus[] = [
  'New',
  'Confirmed',
  'Preparing',
  'Ready',
  'Dispatched',
  'Delivered',
  'Cancelled',
];

export function OrdersPage() {
  const { user } = useAuth();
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

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState('');

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [manualOpen, setManualOpen] = useState(false);

  // Manual order state
  const [mName, setMName] = useState('');
  const [mPhone, setMPhone] = useState('');
  const [mAddress, setMAddress] = useState('');
  const [mType, setMType] = useState<OrderType>('Delivery');
  const [mSource, setMSource] = useState<OrderSource>('Manual');
  const [mPayMethod, setMPayMethod] = useState<PaymentMethod>('Cash');
  const [mPayStatus, setMPayStatus] = useState<PaymentStatus>('Pending');
  const [mProductId, setMProductId] = useState('');
  const [mQty, setMQty] = useState(1);
  const [mNotes, setMNotes] = useState('');

  const [driverInput, setDriverInput] = useState('');
  const [internalNoteInput, setInternalNoteInput] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (sourceFilter !== 'all' && o.source !== sourceFilter) return false;
      if (paymentFilter !== 'all' && o.paymentMethod !== paymentFilter) return false;
      if (dateFilter && !o.orderDate.startsWith(dateFilter)) return false;
      if (
        q &&
        !o.orderNumber.toLowerCase().includes(q) &&
        !o.customerName.toLowerCase().includes(q) &&
        !o.customerPhone.includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data.orders, search, statusFilter, sourceFilter, paymentFilter, dateFilter]);

  const activeOrder = useMemo(
    () => (selectedOrder ? data.orders.find((o) => o.id === selectedOrder.id) ?? selectedOrder : null),
    [data.orders, selectedOrder]
  );

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = data.products.find((p) => p.id === (mProductId || data.products[0]?.id));
    if (!prod) return;

    const created = await dataService.createOrder({
      customerName: mName,
      customerPhone: mPhone,
      deliveryAddress: mAddress || `${mType} Counter`,
      orderType: mType,
      items: [
        {
          id: uid('oi'),
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          quantity: mQty,
          unitPrice: prod.sellingPrice,
          unitCost: prod.ingredientCost,
          selectedAddons: [],
          lineTotal: Number((prod.sellingPrice * mQty).toFixed(2)),
        },
      ],
      deliveryFee: mType === 'Delivery' ? (data.settings?.deliveryZones.find((z) => z.enabled)?.fee ?? 250) : 0,
      paymentMethod: mPayMethod,
      paymentStatus: mPayStatus,
      source: mSource,
      deliveryInstructions: mNotes,
      initialStatus: 'Confirmed',
      actorName: user?.fullName ?? 'Staff',
      actorRole: user?.role ?? 'admin',
    });

    toast.success(`Created order ${created.orderNumber}`);
    setManualOpen(false);
    setMName('');
    setMPhone('');
    setMAddress('');
    setMNotes('');
  };

  const handleSaveLogistics = async () => {
    if (!activeOrder) return;
    await db.orders.update(activeOrder.id, {
      assignedDriver: driverInput,
      internalNotes: internalNoteInput,
      updatedAt: new Date().toISOString(),
    });
    emitDbChange('orders');
    toast.success('Order logistics & notes saved.');
  };

  const handleExport = () => {
    downloadCsv(
      'bmania-orders.csv',
      ['Order #', 'Date', 'Customer', 'Phone', 'Source', 'Type', 'Status', 'Payment', 'Payment Status', 'Total'],
      filtered.map((o) => [
        o.orderNumber,
        o.orderDate.slice(0, 16),
        o.customerName,
        o.customerPhone,
        o.source,
        o.orderType,
        o.status,
        o.paymentMethod,
        o.paymentStatus,
        o.finalTotal.toFixed(2),
      ])
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Order Management"
        subtitle="Track website, POS, manual, and phone orders across fulfillment and payments."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setMProductId(data.products[0]?.id ?? '');
                setManualOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Manual Order
            </button>
          </div>
        }
      />

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Order #, Customer..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white"
        >
          <option value="all">All Statuses</option>
          {ALL_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white"
        >
          <option value="all">All Sources</option>
          <option value="Website">Website</option>
          <option value="POS">POS</option>
          <option value="Manual">Manual</option>
          <option value="Phone">Phone</option>
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white"
        >
          <option value="all">All Payment Methods</option>
          <option value="Cash">Cash</option>
          <option value="Card">Card</option>
          <option value="Online (Simulated)">Online (Simulated)</option>
          <option value="Wallet">Wallet</option>
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
        />
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-[#E5E7EB]">
              <tr className="text-left text-xs text-[#64748B]">
                <th className="py-3 px-4 font-medium">Order ID</th>
                <th className="py-3 px-4 font-medium">Customer</th>
                <th className="py-3 px-4 font-medium">Source / Type</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Payment</th>
                <th className="py-3 px-4 font-medium text-right">Total</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <div className="font-mono text-xs font-bold text-[#111827]">{o.orderNumber}</div>
                    <div className="text-[11px] text-[#64748B] font-mono tabular-nums">
                      {new Date(o.orderDate).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-xs font-medium text-[#111827]">{o.customerName}</div>
                    <div className="text-[11px] text-[#64748B]">{o.customerPhone}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#64748B]">
                    {o.source} · {o.orderType}
                  </td>
                  <td className="py-3 px-4">
                    <OrderStatusBadge status={o.status} />
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5">
                      <PaymentStatusBadge status={o.paymentStatus} />
                      <span className="text-[11px] text-[#64748B]">{o.paymentMethod}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                    {formatMoney(o.finalTotal, cur)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedOrder(o);
                          setDriverInput(o.assignedDriver ?? '');
                          setInternalNoteInput(o.internalNotes ?? '');
                        }}
                        className="p-1.5 rounded-lg border border-[#E5E7EB] text-[#111827] hover:bg-slate-100 cursor-pointer"
                        title="View Order Details"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setReceiptOrder(o)}
                        className="p-1.5 rounded-lg border border-[#E5E7EB] text-[#111827] hover:bg-slate-100 cursor-pointer"
                        title="Print Receipt"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Detail Modal */}
      <Modal
        open={Boolean(activeOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Order ${activeOrder?.orderNumber ?? ''}`}
        subtitle={activeOrder ? `${activeOrder.source} · ${activeOrder.orderType} · ${new Date(activeOrder.orderDate).toLocaleString()}` : ''}
        maxWidth="max-w-3xl"
      >
        {activeOrder && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-[#E5E7EB] space-y-1">
                <div className="font-semibold text-[#111827]">Customer &amp; Delivery</div>
                <div>{activeOrder.customerName} ({activeOrder.customerPhone})</div>
                <div className="text-[#64748B]">{activeOrder.deliveryAddress}</div>
                {activeOrder.deliveryInstructions && (
                  <div className="text-[#EA580C]">Instructions: {activeOrder.deliveryInstructions}</div>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-[#E5E7EB] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#111827]">Status Workflow</span>
                  <OrderStatusBadge status={activeOrder.status} />
                </div>
                <select
                  value={activeOrder.status}
                  onChange={async (e) => {
                    await dataService.updateOrderStatus(
                      activeOrder.id,
                      e.target.value as OrderStatus,
                      user?.fullName ?? 'Staff',
                      user?.role ?? 'admin'
                    );
                    toast.success(`Status updated to ${e.target.value}`);
                  }}
                  className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg bg-white"
                >
                  {ALL_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[#64748B]">Payment ({activeOrder.paymentMethod})</span>
                  <select
                    value={activeOrder.paymentStatus}
                    onChange={async (e) => {
                      await dataService.updateOrderPayment(
                        activeOrder.id,
                        e.target.value as PaymentStatus,
                        activeOrder.paymentMethod,
                        user?.fullName ?? 'Staff',
                        user?.role ?? 'admin'
                      );
                      toast.success(`Payment updated to ${e.target.value}`);
                    }}
                    className="px-2 py-1 border border-[#E5E7EB] rounded bg-white"
                  >
                    <option value="Paid">Paid</option>
                    <option value="Pending">Pending</option>
                    <option value="Refunded">Refunded</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Items */}
            <div className="border border-[#E5E7EB] rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-[#E5E7EB]">
                  <tr className="text-left text-[#64748B]">
                    <th className="py-2 px-3">Item</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Price</th>
                    <th className="py-2 px-3 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeOrder.items.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2 px-3">
                        <div className="font-medium text-[#111827]">{it.productName}</div>
                        {(it.selectedVariant || it.selectedAddons.length > 0) && (
                          <div className="text-[11px] text-[#64748B]">
                            {[it.selectedVariant, ...it.selectedAddons].filter(Boolean).join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{it.quantity}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{formatMoney(it.unitPrice, cur)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">{formatMoney(it.lineTotal, cur)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="p-3 bg-slate-50 border-t border-[#E5E7EB] flex flex-wrap justify-between gap-2">
                <span className="text-[#64748B]">
                  Inventory Deducted: {activeOrder.inventoryDeducted ? 'Yes' : 'Pending'}
                </span>
                <div className="font-mono tabular-nums space-x-4">
                  <span>Sub: {formatMoney(activeOrder.subtotal, cur)}</span>
                  <span>Tax: {formatMoney(activeOrder.taxAmount, cur)}</span>
                  <span>Del: {formatMoney(activeOrder.deliveryFee, cur)}</span>
                  <span className="font-bold text-[#111827]">Total: {formatMoney(activeOrder.finalTotal, cur)}</span>
                </div>
              </div>
            </div>

            {/* Delivery Assignment & Notes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Assign Delivery Rider</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={driverInput}
                    onChange={(e) => setDriverInput(e.target.value)}
                    placeholder="Rider name / vehicle"
                    className="flex-1 px-3 py-1.5 border border-[#E5E7EB] rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Internal Notes</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={internalNoteInput}
                    onChange={(e) => setInternalNoteInput(e.target.value)}
                    placeholder="Staff note..."
                    className="flex-1 px-3 py-1.5 border border-[#E5E7EB] rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={handleSaveLogistics}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#111827] text-white font-medium"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    Save
                  </button>
                </div>
              </div>
            </div>

            {/* Order Timeline */}
            <div>
              <div className="font-semibold text-[#111827] mb-2">Order Timeline</div>
              <div className="space-y-1.5">
                {activeOrder.timeline.map((ev, i) => (
                  <div key={i} className="flex items-center justify-between py-1 border-b border-slate-100">
                    <div>
                      <span className="font-medium text-[#111827]">{ev.status}</span>
                      <span className="text-[#64748B] ml-2">by {ev.actor}</span>
                      {ev.note && <span className="text-[#64748B] ml-1">({ev.note})</span>}
                    </div>
                    <span className="font-mono text-[11px] text-[#64748B]">
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Create Manual Order Modal */}
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Create Manual / Phone Order"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateManual} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Customer Name</label>
              <input
                type="text"
                required
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Phone Number</label>
              <input
                type="tel"
                required
                value={mPhone}
                onChange={(e) => setMPhone(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Order Source</label>
              <select
                value={mSource}
                onChange={(e) => setMSource(e.target.value as OrderSource)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="Manual">Manual</option>
                <option value="Phone">Phone</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Order Type</label>
              <select
                value={mType}
                onChange={(e) => setMType(e.target.value as OrderType)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="Delivery">Delivery</option>
                <option value="Takeaway">Takeaway</option>
                <option value="Dine-In">Dine-In</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Delivery Address / Table</label>
            <input
              type="text"
              value={mAddress}
              onChange={(e) => setMAddress(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block font-medium mb-1">Product</label>
              <select
                value={mProductId}
                onChange={(e) => setMProductId(e.target.value)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                {data.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatMoney(p.sellingPrice, cur)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Qty</label>
              <input
                type="number"
                min={1}
                value={mQty}
                onChange={(e) => setMQty(Math.max(1, Number(e.target.value)))}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Payment Method</label>
              <select
                value={mPayMethod}
                onChange={(e) => setMPayMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Online (Simulated)">Online (Simulated)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Payment Status</label>
              <select
                value={mPayStatus}
                onChange={(e) => setMPayStatus(e.target.value as PaymentStatus)}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="Pending">Pending</option>
                <option value="Paid">Paid</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Delivery / Kitchen Notes</label>
            <input
              type="text"
              value={mNotes}
              onChange={(e) => setMNotes(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setManualOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#E5E7EB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold"
            >
              Submit Order
            </button>
          </div>
        </form>
      </Modal>

      <ReceiptModal order={receiptOrder} currency={cur} onClose={() => setReceiptOrder(null)} />
    </div>
  );
}
