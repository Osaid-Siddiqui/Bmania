import React, { useState } from 'react';
import { Award, MessageCircle, Plus, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/dexieDb';
import { useDataQuery } from '../../hooks/useDataSync';
import { emitDbChange, uid } from '../../services/dataService';
import { formatMoney } from '../../utils/formatCurrency';
import { Modal, PageHeader } from '../../components/common/UiPrimitives';
import type { CustomerSegment } from '../../types/domain';

export function MarketingPage() {
  const { data } = useDataQuery(
    async () => {
      const [coupons, loyalty, campaigns, customers, settings] = await Promise.all([
        db.coupons.toArray(),
        db.loyaltyTransactions.orderBy('createdAt').reverse().toArray(),
        db.campaigns.orderBy('createdAt').reverse().toArray(),
        db.customers.toArray(),
        db.settings.get('singleton'),
      ]);
      return { coupons, loyalty, campaigns, customers, settings };
    },
    { coupons: [], loyalty: [], campaigns: [], customers: [], settings: undefined }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';
  const [tab, setTab] = useState<'coupons' | 'loyalty' | 'campaigns'>('coupons');

  const [cpnModal, setCpnModal] = useState(false);
  const [cCode, setCCode] = useState('');
  const [cType, setCType] = useState<'Fixed' | 'Percentage'>('Percentage');
  const [cVal, setCVal] = useState('10');
  const [cMin, setCMin] = useState('1500');
  const [cMax, setCMax] = useState('1000');
  const [cLimit, setCLimit] = useState('100');
  const [cExpiry, setCExpiry] = useState('');

  const [cmpTitle, setCmpTitle] = useState('');
  const [cmpSeg, setCmpSeg] = useState<CustomerSegment | 'All'>('VIP');
  const [cmpMsg, setCmpMsg] = useState('Hi {{name}}, enjoy a B MANIA reward on your next burger order!');

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date();
    await db.coupons.put({
      id: uid('cpn'),
      code: cCode.trim().toUpperCase(),
      discountType: cType,
      discountValue: Number(cVal) || 0,
      minOrderAmount: Number(cMin) || 0,
      maxDiscount: Number(cMax) || 10,
      usageLimit: Number(cLimit) || 50,
      usageCount: 0,
      expiryDate: cExpiry || new Date(now.getTime() + 30 * 86400000).toISOString().split('T')[0],
      active: true,
      createdAt: now.toISOString(),
    });
    emitDbChange('coupons');
    toast.success('Coupon created.');
    setCpnModal(false);
    setCCode('');
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const targets = cmpSeg === 'All' ? data.customers : data.customers.filter((c) => c.customerType === cmpSeg);
    await db.campaigns.put({
      id: uid('cmp'),
      title: cmpTitle.trim(),
      segment: cmpSeg,
      channel: 'WhatsApp Simulation',
      messagePreview: cmpMsg,
      targetCount: targets.length,
      status: 'Simulated Send',
      createdAt: new Date().toISOString(),
    });
    emitDbChange('campaigns');
    toast.success(`Campaign preview logged for ${targets.length} customers (simulated mode).`);
    setCmpTitle('');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Marketing & Customer Loyalty"
        subtitle="Manage promo coupons, points rewards ledger, and simulated segment campaigns."
        actions={
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-lg">
              {(['coupons', 'loyalty', 'campaigns'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                    tab === t ? 'bg-[#111827] text-white' : 'text-[#64748B]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            {tab === 'coupons' && (
              <button
                type="button"
                onClick={() => setCpnModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#F97316] text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Coupon
              </button>
            )}
          </div>
        }
      />

      {tab === 'coupons' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {data.coupons.map((cpn) => (
            <div key={cpn.id} className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono text-base font-bold text-[#111827]">
                  <Tag className="w-4 h-4 text-[#F97316]" />
                  {cpn.code}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await db.coupons.update(cpn.id, { active: !cpn.active });
                    emitDbChange('coupons');
                  }}
                  className={`px-2 py-0.5 rounded text-xs font-medium border cursor-pointer ${
                    cpn.active ? 'bg-green-50 text-green-700 border-green-200' : 'bg-slate-100 text-[#64748B] border-slate-200'
                  }`}
                >
                  {cpn.active ? 'Active' : 'Inactive'}
                </button>
              </div>
              <div className="text-xs text-[#64748B] space-y-1">
                <div>
                  Discount:{' '}
                  <strong className="text-[#111827]">
                    {cpn.discountType === 'Percentage' ? `${cpn.discountValue}%` : formatMoney(cpn.discountValue, cur)}
                  </strong>{' '}
                  (Max {formatMoney(cpn.maxDiscount, cur)})
                </div>
                <div>Min Order: {formatMoney(cpn.minOrderAmount, cur)} · Expires {cpn.expiryDate}</div>
                <div className="font-mono tabular-nums">Usage: {cpn.usageCount} / {cpn.usageLimit}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'loyalty' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[#111827]">
              <Award className="w-4 h-4 text-[#F97316]" />
              Current Loyalty Rules:{' '}
              {(data.settings?.loyaltyPointsPerDollar ?? 0.01) < 1
                ? `Earn 1 pt per ${formatMoney(Math.round(1 / (data.settings?.loyaltyPointsPerDollar ?? 0.01)), cur)} spent`
                : `Earn ${data.settings?.loyaltyPointsPerDollar ?? 1} pt per ${formatMoney(1, cur)} spent`}{' '}
              · Redeem 1 pt = {formatMoney(data.settings?.loyaltyDollarPerPoint ?? 10, cur)}
            </div>
            <span className="text-[#64748B]">Configurable in System Settings</span>
          </div>

          <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-[#E5E7EB]">
                <tr className="text-left text-[#64748B]">
                  <th className="py-3 px-4 font-medium">Customer</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Description</th>
                  <th className="py-3 px-4 font-medium text-right">Points</th>
                  <th className="py-3 px-4 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.loyalty.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 px-4 font-semibold text-[#111827]">{l.customerName}</td>
                    <td className="py-2.5 px-4 text-[#64748B]">{l.type}</td>
                    <td className="py-2.5 px-4 text-[#64748B]">{l.description}</td>
                    <td className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums ${l.points >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {l.points >= 0 ? `+${l.points}` : l.points}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-[#64748B]">
                      {new Date(l.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'campaigns' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white rounded-xl border border-[#E5E7EB] p-5">
            <h3 className="font-display text-sm font-semibold text-[#111827] mb-1">
              Segment Campaign Preview (WhatsApp Simulation)
            </h3>
            <p className="text-xs text-[#64748B] mb-4">
              Prototype workflow: previews targeted messages without sending external WhatsApp API requests.
            </p>
            <form onSubmit={handleCreateCampaign} className="space-y-3 text-xs">
              <input type="text" required value={cmpTitle} onChange={(e) => setCmpTitle(e.target.value)} placeholder="Campaign Name" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
              <select value={cmpSeg} onChange={(e) => setCmpSeg(e.target.value as CustomerSegment | 'All')} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
                <option value="VIP">VIP Customers</option>
                <option value="Regular">Regular Customers</option>
                <option value="Returning">Returning Customers</option>
                <option value="Inactive">Inactive Win-Back</option>
                <option value="New">New Customers</option>
                <option value="All">All Customers</option>
              </select>
              <textarea rows={3} value={cmpMsg} onChange={(e) => setCmpMsg(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
              <button type="submit" className="w-full py-2.5 rounded-lg bg-[#F97316] text-white font-semibold cursor-pointer">
                Preview &amp; Log Simulated Campaign
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {data.campaigns.map((c) => (
              <div key={c.id} className="bg-white rounded-xl border border-[#E5E7EB] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#111827] flex items-center gap-1.5">
                    <MessageCircle className="w-4 h-4 text-[#16A34A]" />
                    {c.title}
                  </span>
                  <span className="text-[#64748B]">Segment: {c.segment} · {c.targetCount} recipients</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-[#E5E7EB] text-[#111827]">
                  {c.messagePreview}
                </div>
                <div className="text-[11px] text-[#64748B]">
                  Status: {c.status} (Prototype simulation — no live WhatsApp dispatch)
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal open={cpnModal} onClose={() => setCpnModal(false)} title="Create Promo Coupon" maxWidth="max-w-md">
        <form onSubmit={handleCreateCoupon} className="space-y-3 text-xs">
          <input type="text" required value={cCode} onChange={(e) => setCCode(e.target.value)} placeholder="Coupon Code (e.g., BURGER20)" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono uppercase" />
          <div className="grid grid-cols-2 gap-2">
            <select value={cType} onChange={(e) => setCType(e.target.value as 'Fixed' | 'Percentage')} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
              <option value="Percentage">Percentage (%)</option>
              <option value="Fixed">Fixed ({cur.trim()})</option>
            </select>
            <input type="number" step="1" required value={cVal} onChange={(e) => setCVal(e.target.value)} placeholder="Value" className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block mb-1 text-[#64748B]">Min Order</label>
              <input type="number" value={cMin} onChange={(e) => setCMin(e.target.value)} className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded font-mono" />
            </div>
            <div>
              <label className="block mb-1 text-[#64748B]">Max Disc</label>
              <input type="number" value={cMax} onChange={(e) => setCMax(e.target.value)} className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded font-mono" />
            </div>
            <div>
              <label className="block mb-1 text-[#64748B]">Usage Limit</label>
              <input type="number" value={cLimit} onChange={(e) => setCLimit(e.target.value)} className="w-full px-2.5 py-1.5 border border-[#E5E7EB] rounded font-mono" />
            </div>
          </div>
          <input type="date" value={cExpiry} onChange={(e) => setCExpiry(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCpnModal(false)} className="px-4 py-2 rounded-lg border border-[#E5E7EB]">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold">Save Coupon</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
