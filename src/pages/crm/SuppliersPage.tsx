import React, { useState } from 'react';
import { CheckCircle2, DollarSign, Edit3, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/dexieDb';
import { useAuth } from '../../contexts/AuthContext';
import { useDataQuery } from '../../hooks/useDataSync';
import { dataService, emitDbChange, uid } from '../../services/dataService';
import { formatMoney } from '../../utils/formatCurrency';
import { Modal, PageHeader } from '../../components/common/UiPrimitives';
import type { PurchaseItem, Supplier } from '../../types/domain';

export function SuppliersPage() {
  const { user } = useAuth();
  const { data } = useDataQuery(
    async () => {
      const [suppliers, purchases, inventory, settings] = await Promise.all([
        db.suppliers.toArray(),
        db.purchases.orderBy('createdAt').reverse().toArray(),
        db.inventoryItems.toArray(),
        db.settings.get('singleton'),
      ]);
      return { suppliers, purchases, inventory, settings };
    },
    { suppliers: [], purchases: [], inventory: [], settings: undefined }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';
  const [tab, setTab] = useState<'purchases' | 'suppliers'>('purchases');

  const [supModalOpen, setSupModalOpen] = useState(false);
  const [editingSup, setEditingSup] = useState<Supplier | null>(null);
  const [sName, setSName] = useState('');
  const [sContact, setSContact] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sAddress, setSAddress] = useState('');
  const [sTerms, setSTerms] = useState('Net 15');

  const [paySup, setPaySup] = useState<Supplier | null>(null);
  const [payAmt, setPayAmt] = useState('0');

  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poSupId, setPoSupId] = useState('');
  const [poInvId, setPoInvId] = useState('');
  const [poQty, setPoQty] = useState('50');
  const [poCost, setPoCost] = useState('180');
  const [poInvoice, setPoInvoice] = useState('');
  const [poPayStatus, setPoPayStatus] = useState<'Paid' | 'Unpaid'>('Unpaid');
  const [poItems, setPoItems] = useState<PurchaseItem[]>([]);

  const openSupForm = (s?: Supplier) => {
    setEditingSup(s ?? null);
    setSName(s?.companyName ?? '');
    setSContact(s?.contactPerson ?? '');
    setSPhone(s?.phone ?? '');
    setSEmail(s?.email ?? '');
    setSAddress(s?.address ?? '');
    setSTerms(s?.paymentTerms ?? 'Net 15');
    setSupModalOpen(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    await db.suppliers.put({
      id: editingSup?.id ?? uid('sup'),
      companyName: sName.trim(),
      contactPerson: sContact.trim(),
      phone: sPhone.trim(),
      email: sEmail.trim(),
      address: sAddress.trim(),
      suppliedItems: editingSup?.suppliedItems ?? [],
      outstandingBalance: editingSup?.outstandingBalance ?? 0,
      paymentTerms: sTerms,
      createdAt: editingSup?.createdAt ?? now,
    });
    emitDbChange('suppliers');
    toast.success('Supplier saved.');
    setSupModalOpen(false);
  };

  const handlePaySupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paySup) return;
    const amt = Math.min(paySup.outstandingBalance, Math.max(0, Number(payAmt) || 0));
    await db.suppliers.update(paySup.id, {
      outstandingBalance: Number((paySup.outstandingBalance - amt).toFixed(2)),
    });
    await dataService.logActivity(
      user?.fullName ?? 'Staff',
      user?.role ?? 'admin',
      'Supplier Payment',
      'Supplier',
      paySup.companyName,
      `Paid ${formatMoney(amt, cur)}`
    );
    emitDbChange('suppliers');
    toast.success(`Recorded ${formatMoney(amt, cur)} payment to ${paySup.companyName}`);
    setPaySup(null);
  };

  const addPoLine = () => {
    const inv = data.inventory.find((i) => i.id === (poInvId || data.inventory[0]?.id));
    if (!inv) return;
    const q = Number(poQty) || 1;
    const c = Number(poCost) || inv.purchaseCost;
    setPoItems((prev) => [
      ...prev,
      {
        inventoryItemId: inv.id,
        inventoryItemName: inv.name,
        unit: inv.unit,
        quantity: q,
        unitCost: c,
        totalCost: Number((q * c).toFixed(2)),
      },
    ]);
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (poItems.length === 0) {
      toast.error('Add at least one item to the Purchase Order.');
      return;
    }
    const sup = data.suppliers.find((s) => s.id === (poSupId || data.suppliers[0]?.id));
    if (!sup) return;
    const total = Number(poItems.reduce((s, i) => s + i.totalCost, 0).toFixed(2));
    const poNum = `PO-2026-${String(data.purchases.length + 1).padStart(2, '0')}`;
    await db.purchases.put({
      id: uid('pur'),
      purchaseNumber: poNum,
      supplierId: sup.id,
      supplierName: sup.companyName,
      purchaseDate: new Date().toISOString().split('T')[0],
      items: poItems,
      totalAmount: total,
      paymentStatus: poPayStatus,
      status: 'Pending',
      receivedProcessed: false,
      invoiceNumber: poInvoice || `INV-${Date.now().toString().slice(-4)}`,
      notes: '',
      createdAt: new Date().toISOString(),
    });
    emitDbChange('purchases');
    toast.success(`Created ${poNum}`);
    setPoItems([]);
    setPoModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Suppliers & Purchase Orders"
        subtitle="Manage vendor balances, create purchase orders, and receive stock directly into inventory."
        actions={
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-lg">
              <button
                type="button"
                onClick={() => setTab('purchases')}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  tab === 'purchases' ? 'bg-[#111827] text-white' : 'text-[#64748B]'
                }`}
              >
                Purchase Orders ({data.purchases.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('suppliers')}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  tab === 'suppliers' ? 'bg-[#111827] text-white' : 'text-[#64748B]'
                }`}
              >
                Suppliers ({data.suppliers.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setPoSupId(data.suppliers[0]?.id ?? '');
                setPoInvId(data.inventory[0]?.id ?? '');
                setPoItems([]);
                setPoModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#F97316] text-white hover:bg-[#EA580C] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Purchase Order
            </button>
            <button
              type="button"
              onClick={() => openSupForm()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white hover:bg-slate-50 cursor-pointer"
            >
              + Supplier
            </button>
          </div>
        }
      />

      {tab === 'purchases' ? (
        <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-[#E5E7EB]">
                <tr className="text-left text-xs text-[#64748B]">
                  <th className="py-3 px-4 font-medium">PO # / Invoice</th>
                  <th className="py-3 px-4 font-medium">Supplier</th>
                  <th className="py-3 px-4 font-medium">Items</th>
                  <th className="py-3 px-4 font-medium text-right">Total</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.purchases.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-mono text-xs font-bold text-[#111827]">{p.purchaseNumber}</div>
                      <div className="text-[11px] text-[#64748B]">Inv {p.invoiceNumber} · {p.purchaseDate}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-[#111827]">{p.supplierName}</td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">
                      {p.items.map((it) => `${it.quantity} ${it.unit} ${it.inventoryItemName}`).join(', ')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                      {formatMoney(p.totalAmount, cur)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md text-xs font-medium border ${
                          p.status === 'Received'
                            ? 'bg-green-50 text-green-700 border-green-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {p.status} · {p.paymentStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {!p.receivedProcessed ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await dataService.receivePurchase(p.id, user?.fullName ?? 'Manager', user?.role ?? 'manager');
                            toast.success(`Received ${p.purchaseNumber} into inventory!`);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold hover:bg-green-700 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Received
                        </button>
                      ) : (
                        <span className="text-xs text-[#64748B]">Stock Updated</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-[#E5E7EB]">
                <tr className="text-left text-xs text-[#64748B]">
                  <th className="py-3 px-4 font-medium">Company</th>
                  <th className="py-3 px-4 font-medium">Contact</th>
                  <th className="py-3 px-4 font-medium">Terms</th>
                  <th className="py-3 px-4 font-medium text-right">Outstanding</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="text-xs font-semibold text-[#111827]">{s.companyName}</div>
                      <div className="text-[11px] text-[#64748B]">{s.address}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B]">
                      {s.contactPerson} · {s.phone}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#111827]">{s.paymentTerms}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#DC2626]">
                      {formatMoney(s.outstandingBalance, cur)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        {s.outstandingBalance > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPaySup(s);
                              setPayAmt(String(s.outstandingBalance));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#111827] text-white text-xs cursor-pointer"
                          >
                            <DollarSign className="w-3 h-3" />
                            Pay
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openSupForm(s)}
                          className="p-1.5 rounded-lg border border-[#E5E7EB] hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await db.suppliers.delete(s.id);
                            emitDbChange('suppliers');
                            toast.success('Supplier deleted.');
                          }}
                          className="p-1.5 rounded-lg border border-[#E5E7EB] text-[#DC2626] hover:bg-red-50 cursor-pointer"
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
        </div>
      )}

      {/* Supplier Form Modal */}
      <Modal open={supModalOpen} onClose={() => setSupModalOpen(false)} title={editingSup ? 'Edit Supplier' : 'Add Supplier'} maxWidth="max-w-md">
        <form onSubmit={handleSaveSupplier} className="space-y-3 text-xs">
          <input type="text" required value={sName} onChange={(e) => setSName(e.target.value)} placeholder="Company Name" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          <div className="grid grid-cols-2 gap-2">
            <input type="text" required value={sContact} onChange={(e) => setSContact(e.target.value)} placeholder="Contact Person" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            <input type="tel" required value={sPhone} onChange={(e) => setSPhone(e.target.value)} placeholder="Phone" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <input type="email" value={sEmail} onChange={(e) => setSEmail(e.target.value)} placeholder="Email" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          <div className="grid grid-cols-2 gap-2">
            <input type="text" value={sAddress} onChange={(e) => setSAddress(e.target.value)} placeholder="Address" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            <input type="text" value={sTerms} onChange={(e) => setSTerms(e.target.value)} placeholder="Payment Terms (Net 15)" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSupModalOpen(false)} className="px-4 py-2 rounded-lg border border-[#E5E7EB]">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold">Save</button>
          </div>
        </form>
      </Modal>

      {/* Pay Supplier Modal */}
      <Modal open={Boolean(paySup)} onClose={() => setPaySup(null)} title={`Pay ${paySup?.companyName ?? ''}`} maxWidth="max-w-sm">
        <form onSubmit={handlePaySupplier} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Payment Amount ({cur.trim()})</label>
            <input type="number" step="1" required value={payAmt} onChange={(e) => setPayAmt(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPaySup(null)} className="px-4 py-2 rounded-lg border border-[#E5E7EB]">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#16A34A] text-white font-semibold">Record Payment</button>
          </div>
        </form>
      </Modal>

      {/* Create Purchase Order Modal */}
      <Modal open={poModalOpen} onClose={() => setPoModalOpen(false)} title="Create Purchase Order" maxWidth="max-w-xl">
        <form onSubmit={handleCreatePo} className="space-y-4 text-xs">
          <div className="grid grid-cols-3 gap-2">
            <select value={poSupId} onChange={(e) => setPoSupId(e.target.value)} className="px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
              {data.suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.companyName}</option>
              ))}
            </select>
            <input type="text" value={poInvoice} onChange={(e) => setPoInvoice(e.target.value)} placeholder="Invoice #" className="px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            <select value={poPayStatus} onChange={(e) => setPoPayStatus(e.target.value as 'Paid' | 'Unpaid')} className="px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
              <option value="Unpaid">On Credit (Unpaid)</option>
              <option value="Paid">Paid Upfront</option>
            </select>
          </div>

          <div className="grid grid-cols-12 gap-2 items-end p-3 rounded-lg bg-slate-50 border border-[#E5E7EB]">
            <div className="col-span-5">
              <label className="block mb-1 text-[#64748B]">Inventory Item</label>
              <select value={poInvId} onChange={(e) => setPoInvId(e.target.value)} className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded bg-white">
                {data.inventory.map((i) => (
                  <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
                ))}
              </select>
            </div>
            <div className="col-span-3">
              <label className="block mb-1 text-[#64748B]">Qty</label>
              <input type="number" step="0.1" value={poQty} onChange={(e) => setPoQty(e.target.value)} className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded font-mono" />
            </div>
            <div className="col-span-2">
              <label className="block mb-1 text-[#64748B]">Unit {cur.trim()}</label>
              <input type="number" step="1" value={poCost} onChange={(e) => setPoCost(e.target.value)} className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded font-mono" />
            </div>
            <button type="button" onClick={addPoLine} className="col-span-2 py-1.5 rounded bg-[#111827] text-white font-medium cursor-pointer">
              Add Line
            </button>
          </div>

          {poItems.length > 0 && (
            <div className="border border-[#E5E7EB] rounded-lg divide-y divide-slate-100">
              {poItems.map((it, idx) => (
                <div key={idx} className="p-2.5 flex items-center justify-between">
                  <span>{it.quantity} {it.unit} · {it.inventoryItemName}</span>
                  <span className="font-mono font-semibold">{formatMoney(it.totalCost, cur)}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPoModalOpen(false)} className="px-4 py-2 rounded-lg border border-[#E5E7EB]">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold">Create Purchase Order</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
