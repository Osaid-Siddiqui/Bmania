import React, { useEffect, useState } from 'react';
import { Download, Globe, Save, Shield } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/dexieDb';
import { useAuth } from '../../contexts/AuthContext';
import { useDataQuery } from '../../hooks/useDataSync';
import { dataService, emitDbChange, uid } from '../../services/dataService';
import { downloadJson } from '../../utils/exportUtils';
import { formatMoney } from '../../utils/formatCurrency';
import { PageHeader } from '../../components/common/UiPrimitives';
import type { DeliveryZone, SystemSettings } from '../../types/domain';

export function SettingsPage() {
  const { user } = useAuth();
  const { data } = useDataQuery(
    async () => {
      const [settings, users] = await Promise.all([
        db.settings.get('singleton'),
        db.users.toArray(),
      ]);
      return { settings, users };
    },
    { settings: undefined, users: [] }
  );

  const [form, setForm] = useState<SystemSettings | null>(null);
  const [newZoneArea, setNewZoneArea] = useState('');
  const [newZoneFee, setNewZoneFee] = useState('250');
  const [newZoneMin, setNewZoneMin] = useState('1000');

  useEffect(() => {
    if (data.settings) setForm(data.settings);
  }, [data.settings]);

  if (!form) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await dataService.updateSettings(form, user?.fullName ?? 'Admin', user?.role ?? 'admin');
    toast.success('System settings saved.');
  };

  const addZone = () => {
    if (!newZoneArea.trim()) return;
    const zone: DeliveryZone = {
      id: uid('zn'),
      areaName: newZoneArea.trim(),
      fee: Number(newZoneFee) || 0,
      minOrderValue: Number(newZoneMin) || 0,
      estimatedMinutes: 30,
      enabled: true,
    };
    setForm({ ...form, deliveryZones: [...form.deliveryZones, zone] });
    setNewZoneArea('');
  };

  const handleBackup = async () => {
    const json = await dataService.exportDatabaseBackup();
    downloadJson(`bmania-backup-${new Date().toISOString().slice(0, 10)}.json`, json);
    toast.success('Database backup downloaded.');
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <PageHeader
        title="System Settings & Website Activation"
        subtitle="Configure restaurant info, tax, delivery zones, loyalty, inventory deduction stage, and public website flag."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Backup JSON
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Save All Settings
            </button>
          </div>
        }
      />

      {/* Public Website Activation Toggle */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <div className="font-display text-sm font-semibold text-[#111827]">
              Public Website Activation (PUBLIC_WEBSITE_ENABLED)
            </div>
            <p className="text-xs text-[#64748B] mt-0.5">
              When disabled (default), &quot;/&quot; displays the Coming Soon landing page. Enabling switches &quot;/&quot; to the live B MANIA online ordering homepage.
            </p>
          </div>
        </div>
        <label className="inline-flex items-center gap-2.5 text-xs font-semibold cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={form.publicWebsiteEnabled}
            onChange={(e) => setForm({ ...form, publicWebsiteEnabled: e.target.checked })}
            className="w-4 h-4 accent-[#F97316]"
          />
          <span>{form.publicWebsiteEnabled ? 'Public Website Live' : 'Coming Soon Mode'}</span>
        </label>
      </div>

      {/* Restaurant Info & Financial Config */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3 text-xs">
          <h2 className="font-display text-sm font-semibold text-[#111827]">Restaurant Information</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Brand Name</label>
              <input type="text" value={form.restaurantName} onChange={(e) => setForm({ ...form, restaurantName: e.target.value })} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            </div>
            <div>
              <label className="block font-medium mb-1">Phone</label>
              <input type="text" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Tagline</label>
            <input type="text" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Address</label>
              <input type="text" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            </div>
            <div>
              <label className="block font-medium mb-1">Opening Hours</label>
              <input type="text" value={form.openingHours} onChange={(e) => setForm({ ...form, openingHours: e.target.value })} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3 text-xs">
          <h2 className="font-display text-sm font-semibold text-[#111827]">Operations, Inventory &amp; Loyalty Rules</h2>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-medium mb-1">Currency Symbol</label>
              <input type="text" value={form.currencySymbol} onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium mb-1">Tax Rate (%)</label>
              <input type="number" step="0.5" value={form.taxRatePercent} onChange={(e) => setForm({ ...form, taxRatePercent: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium mb-1">Deduct Stock At</label>
              <select
                value={form.inventoryDeductionStage}
                onChange={(e) => setForm({ ...form, inventoryDeductionStage: e.target.value as SystemSettings['inventoryDeductionStage'] })}
                className="w-full px-2.5 py-2 border border-[#E5E7EB] rounded-lg bg-white"
              >
                <option value="Confirmed">Confirmed</option>
                <option value="Preparing">Preparing</option>
                <option value="Delivered">Delivered</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-medium mb-1">VIP Spend ({form.currencySymbol.trim()})</label>
              <input
                type="number"
                value={form.segmentationRules.vipMinSpend}
                onChange={(e) => setForm({ ...form, segmentationRules: { ...form.segmentationRules, vipMinSpend: Number(e.target.value) } })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Points / {form.currencySymbol.trim()} 1</label>
              <input type="number" step="0.01" value={form.loyaltyPointsPerDollar} onChange={(e) => setForm({ ...form, loyaltyPointsPerDollar: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium mb-1">{form.currencySymbol.trim()} / Point</label>
              <input type="number" step="0.5" value={form.loyaltyDollarPerPoint} onChange={(e) => setForm({ ...form, loyaltyDollarPerPoint: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg font-mono" />
            </div>
          </div>
          <label className="flex items-center gap-2 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={form.autoRestoreOnCancel}
              onChange={(e) => setForm({ ...form, autoRestoreOnCancel: e.target.checked })}
            />
            Auto-restore deducted ingredients when an order is cancelled
          </label>
        </div>
      </div>

      {/* Delivery Zones */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-[#111827]">Configurable Delivery Zones</h2>
          <div className="flex flex-wrap items-center gap-2">
            <input type="text" value={newZoneArea} onChange={(e) => setNewZoneArea(e.target.value)} placeholder="Area name" className="px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg" />
            <input type="number" step="1" value={newZoneFee} onChange={(e) => setNewZoneFee(e.target.value)} placeholder="Fee" className="w-20 px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono" />
            <input type="number" step="1" value={newZoneMin} onChange={(e) => setNewZoneMin(e.target.value)} placeholder="Min" className="w-20 px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg font-mono" />
            <button type="button" onClick={addZone} className="px-3 py-1.5 rounded-lg bg-[#111827] text-white font-medium cursor-pointer">
              + Add Zone
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {form.deliveryZones.map((z) => (
            <div key={z.id} className="p-3 rounded-lg border border-[#E5E7EB] flex items-center justify-between">
              <div>
                <div className="font-semibold text-[#111827]">{z.areaName}</div>
                <div className="text-[#64748B] font-mono tabular-nums">
                  Fee: {formatMoney(z.fee, form.currencySymbol)} · Min: {formatMoney(z.minOrderValue, form.currencySymbol)}
                </div>
              </div>
              <input
                type="checkbox"
                checked={z.enabled}
                onChange={(e) =>
                  setForm({
                    ...form,
                    deliveryZones: form.deliveryZones.map((item) =>
                      item.id === z.id ? { ...item, enabled: e.target.checked } : item
                    ),
                  })
                }
              />
            </div>
          ))}
        </div>
      </div>

      {/* User Accounts */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3 text-xs">
        <h2 className="font-display text-sm font-semibold text-[#111827] flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#F97316]" />
          CRM User Accounts &amp; Role Access
        </h2>
        <div className="divide-y divide-slate-100">
          {data.users.map((u) => (
            <div key={u.id} className="py-2.5 flex items-center justify-between">
              <div>
                <span className="font-semibold text-[#111827]">{u.fullName}</span>
                <span className="font-mono text-[#64748B] ml-2">{u.username}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="capitalize font-medium text-[#EA580C]">{u.role}</span>
                <button
                  type="button"
                  onClick={async () => {
                    if (u.id === user?.id) return;
                    await db.users.update(u.id, { active: !u.active });
                    emitDbChange('users');
                  }}
                  className={`px-2 py-0.5 rounded border cursor-pointer ${
                    u.active ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200'
                  }`}
                >
                  {u.active ? 'Active' : 'Disabled'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </form>
  );
}
