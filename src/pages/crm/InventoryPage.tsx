import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDownUp, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/dexieDb';
import { useAuth } from '../../contexts/AuthContext';
import { useDataQuery } from '../../hooks/useDataSync';
import { dataService, emitDbChange, uid } from '../../services/dataService';
import { formatMoney } from '../../utils/formatCurrency';
import { Modal, PageHeader } from '../../components/common/UiPrimitives';
import type { InventoryCategory, InventoryItem, InventoryTxType } from '../../types/domain';

const INV_CATEGORIES: InventoryCategory[] = [
  'Chicken',
  'Beef',
  'Buns',
  'Cheese',
  'Fries',
  'Vegetables',
  'Sauces',
  'Drinks',
  'Packaging',
  'Cooking Oil',
  'Other Materials',
];

export function InventoryPage() {
  const { user } = useAuth();
  const { data } = useDataQuery(
    async () => {
      const [items, transactions, suppliers, settings] = await Promise.all([
        db.inventoryItems.toArray(),
        db.inventoryTransactions.orderBy('createdAt').reverse().limit(60).toArray(),
        db.suppliers.toArray(),
        db.settings.get('singleton'),
      ]);
      return { items, transactions, suppliers, settings };
    },
    { items: [], transactions: [], suppliers: [], settings: undefined }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';
  const [tab, setTab] = useState<'stock' | 'ledger'>('stock');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');

  const [adjustTarget, setAdjustTarget] = useState<InventoryItem | null>(null);
  const [opType, setOpType] = useState<InventoryTxType>('stock_in');
  const [opQty, setOpQty] = useState('10');
  const [opNote, setOpNote] = useState('');

  const [newOpen, setNewOpen] = useState(false);
  const [iName, setIName] = useState('');
  const [iCat, setICat] = useState<InventoryCategory>('Chicken');
  const [iUnit, setIUnit] = useState('kg');
  const [iStock, setIStock] = useState('50');
  const [iMin, setIMin] = useState('10');
  const [iCost, setICost] = useState('250');
  const [iSupplierId, setISupplierId] = useState('');
  const [iExpiry, setIExpiry] = useState('');

  const alerts = useMemo(() => {
    const low = data.items.filter((i) => i.currentStock > 0 && i.currentStock <= i.minStock);
    const out = data.items.filter((i) => i.currentStock <= 0);
    const now = Date.now();
    const expired = data.items.filter((i) => new Date(i.expiryDate).getTime() < now);
    const expiringSoon = data.items.filter((i) => {
      const diff = (new Date(i.expiryDate).getTime() - now) / 86400000;
      return diff >= 0 && diff <= 5;
    });
    return { low, out, expired, expiringSoon };
  }, [data.items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.items.filter((i) => {
      if (catFilter !== 'all' && i.category !== catFilter) return false;
      if (q && !i.name.toLowerCase().includes(q) && !i.supplierName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.items, search, catFilter]);

  const totalValue = data.items.reduce((s, i) => s + i.currentStock * i.purchaseCost, 0);

  const handleOperation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const qty = Math.abs(Number(opQty) || 0);
    if (qty <= 0) return;
    await dataService.adjustInventory(
      adjustTarget.id,
      opType,
      qty,
      opNote || `Manual ${opType}`,
      user?.fullName ?? 'Staff',
      user?.role ?? 'admin'
    );
    toast.success(`Updated stock for ${adjustTarget.name}`);
    setAdjustTarget(null);
    setOpNote('');
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const sup = data.suppliers.find((s) => s.id === (iSupplierId || data.suppliers[0]?.id));
    const now = new Date().toISOString();
    await db.inventoryItems.put({
      id: uid('inv'),
      name: iName.trim(),
      category: iCat,
      unit: iUnit.trim(),
      currentStock: Number(iStock) || 0,
      minStock: Number(iMin) || 0,
      purchaseCost: Number(iCost) || 0,
      supplierId: sup?.id ?? '',
      supplierName: sup?.companyName ?? 'Direct',
      expiryDate: iExpiry || now.split('T')[0],
      lastPurchaseDate: now.split('T')[0],
      updatedAt: now,
    });
    emitDbChange('inventory');
    toast.success('Inventory item created.');
    setNewOpen(false);
    setIName('');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inventory Management"
        subtitle={`Total Valuation: ${formatMoney(totalValue, cur)} · Automatic recipe deductions & wastage ledger`}
        actions={
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-lg">
              <button
                type="button"
                onClick={() => setTab('stock')}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  tab === 'stock' ? 'bg-[#111827] text-white' : 'text-[#64748B]'
                }`}
              >
                Stock Levels
              </button>
              <button
                type="button"
                onClick={() => setTab('ledger')}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  tab === 'ledger' ? 'bg-[#111827] text-white' : 'text-[#64748B]'
                }`}
              >
                Transactions Ledger
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setISupplierId(data.suppliers[0]?.id ?? '');
                setNewOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Ingredient
            </button>
          </div>
        }
      />

      {/* Alerts Summary */}
      {(alerts.low.length > 0 || alerts.out.length > 0 || alerts.expiringSoon.length > 0 || alerts.expired.length > 0) && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-wrap items-center gap-6 text-xs text-amber-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-[#EA580C]" />
            Inventory Alerts
          </div>
          <span>Low Stock: <strong>{alerts.low.length}</strong></span>
          <span>Out of Stock: <strong>{alerts.out.length}</strong></span>
          <span>Expiring Soon (≤5d): <strong>{alerts.expiringSoon.length}</strong></span>
          <span>Expired: <strong>{alerts.expired.length}</strong></span>
        </div>
      )}

      {tab === 'stock' ? (
        <>
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 flex flex-col sm:flex-row gap-3 justify-between">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ingredient or supplier..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-[#E5E7EB] rounded-lg"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white"
            >
              <option value="all">All Categories</option>
              {INV_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-[#E5E7EB]">
                  <tr className="text-left text-xs text-[#64748B]">
                    <th className="py-3 px-4 font-medium">Ingredient</th>
                    <th className="py-3 px-4 font-medium">Category</th>
                    <th className="py-3 px-4 font-medium text-right">Stock</th>
                    <th className="py-3 px-4 font-medium text-right">Min</th>
                    <th className="py-3 px-4 font-medium text-right">Unit Cost</th>
                    <th className="py-3 px-4 font-medium text-right">Stock Value</th>
                    <th className="py-3 px-4 font-medium">Expiry</th>
                    <th className="py-3 px-4 font-medium text-right">Operation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((item) => {
                    const isLow = item.currentStock <= item.minStock;
                    const value = item.currentStock * item.purchaseCost;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="text-xs font-semibold text-[#111827]">{item.name}</div>
                          <div className="text-[11px] text-[#64748B]">{item.supplierName}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#64748B]">{item.category}</td>
                        <td className={`py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums ${isLow ? 'text-[#DC2626]' : 'text-[#111827]'}`}>
                          {item.currentStock} {item.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-[#64748B] tabular-nums">
                          {item.minStock}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                          {formatMoney(item.purchaseCost, cur)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                          {formatMoney(value, cur)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#64748B] tabular-nums">
                          {item.expiryDate}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustTarget(item);
                              setOpType('stock_in');
                              setOpQty('10');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-[#E5E7EB] hover:border-[#F97316] cursor-pointer"
                          >
                            <ArrowDownUp className="w-3.5 h-3.5 text-[#F97316]" />
                            Adjust
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-[#E5E7EB]">
                <tr className="text-left text-xs text-[#64748B]">
                  <th className="py-3 px-4 font-medium">Timestamp</th>
                  <th className="py-3 px-4 font-medium">Item</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium text-right">Qty Change</th>
                  <th className="py-3 px-4 font-medium">Note</th>
                  <th className="py-3 px-4 font-medium">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[#64748B] tabular-nums">
                      {new Date(tx.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium text-[#111827]">{tx.inventoryItemName}</td>
                    <td className="py-2.5 px-4 text-xs capitalize text-[#64748B]">{tx.type.replace('_', ' ')}</td>
                    <td className={`py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums ${tx.quantityDelta >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {tx.quantityDelta >= 0 ? `+${tx.quantityDelta}` : tx.quantityDelta} {tx.unit}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#64748B]">{tx.note}</td>
                    <td className="py-2.5 px-4 text-xs text-[#111827]">{tx.actor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Stock Operation Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Stock Operation · ${adjustTarget?.name ?? ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleOperation} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Operation Type</label>
            <select
              value={opType}
              onChange={(e) => setOpType(e.target.value as InventoryTxType)}
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white"
            >
              <option value="stock_in">Stock In (Add)</option>
              <option value="stock_out">Stock Out (Deduct)</option>
              <option value="adjustment">Inventory Adjustment (Deduct)</option>
              <option value="transfer">Stock Transfer</option>
              <option value="wastage">Record Wastage</option>
              <option value="expired">Record Expired Items</option>
              <option value="audit">Inventory Audit Variance</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Quantity ({adjustTarget?.unit})</label>
            <input type="number" step="0.1" required value={opQty} onChange={(e) => setOpQty(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
          </div>
          <div>
            <label className="block font-medium mb-1">Reason / Note</label>
            <input type="text" required value={opNote} onChange={(e) => setOpNote(e.target.value)} placeholder="e.g., Daily prep audit" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAdjustTarget(null)} className="px-4 py-2 rounded-lg border border-[#E5E7EB]">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold">
              Apply Operation
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Ingredient Modal */}
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Add Inventory Ingredient" maxWidth="max-w-md">
        <form onSubmit={handleAddItem} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Item Name</label>
            <input type="text" required value={iName} onChange={(e) => setIName(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium mb-1">Category</label>
              <select value={iCat} onChange={(e) => setICat(e.target.value as InventoryCategory)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
                {INV_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Unit (kg, box, slice)</label>
              <input type="text" required value={iUnit} onChange={(e) => setIUnit(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-medium mb-1">Initial Stock</label>
              <input type="number" step="0.1" value={iStock} onChange={(e) => setIStock(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium mb-1">Min Alert</label>
              <input type="number" step="0.1" value={iMin} onChange={(e) => setIMin(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium mb-1">Unit Cost ({cur.trim()})</label>
              <input type="number" step="1" value={iCost} onChange={(e) => setICost(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium mb-1">Supplier</label>
              <select value={iSupplierId} onChange={(e) => setISupplierId(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
                {data.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.companyName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Expiry Date</label>
              <input type="date" value={iExpiry} onChange={(e) => setIExpiry(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setNewOpen(false)} className="px-4 py-2 rounded-lg border border-[#E5E7EB]">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold">
              Save Ingredient
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
