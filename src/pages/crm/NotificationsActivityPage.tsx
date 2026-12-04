import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Bell, CheckCheck } from 'lucide-react';
import { db } from '../../db/dexieDb';
import { useDataQuery } from '../../hooks/useDataSync';
import { emitDbChange } from '../../services/dataService';
import { PageHeader } from '../../components/common/UiPrimitives';

export function NotificationsPage() {
  const navigate = useNavigate();
  const { data: notifications } = useDataQuery(
    async () => db.notifications.orderBy('createdAt').reverse().toArray(),
    []
  );

  const unread = notifications.filter((n) => !n.read).length;

  const markAllRead = async () => {
    await Promise.all(notifications.filter((n) => !n.read).map((n) => db.notifications.update(n.id, { read: true })));
    emitDbChange('notifications');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications Center"
        subtitle={`${unread} unread alerts across online orders, inventory stock, and purchases.`}
        actions={
          unread > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white hover:bg-slate-50 cursor-pointer"
            >
              <CheckCheck className="w-4 h-4 text-[#16A34A]" />
              Mark All Read
            </button>
          )
        }
      />

      <div className="bg-white rounded-xl border border-[#E5E7EB] divide-y divide-slate-100">
        {notifications.map((n) => (
          <div
            key={n.id}
            onClick={async () => {
              if (!n.read) {
                await db.notifications.update(n.id, { read: true });
                emitDbChange('notifications');
              }
              navigate(n.link);
            }}
            className={`p-4 flex items-start justify-between gap-4 cursor-pointer hover:bg-slate-50 ${
              !n.read ? 'bg-orange-50/30' : ''
            }`}
          >
            <div className="flex items-start gap-3">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${!n.read ? 'bg-[#F97316] text-white' : 'bg-slate-100 text-[#64748B]'}`}>
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#111827]">{n.title}</div>
                <div className="text-xs text-[#64748B] mt-0.5">{n.description}</div>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[11px] font-mono text-[#64748B] tabular-nums">
                {new Date(n.createdAt).toLocaleString()}
              </div>
              {!n.read && <span className="text-[11px] font-medium text-[#EA580C]">Unread</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ActivityLogsPage() {
  const { data: logs } = useDataQuery(
    async () => db.activityLogs.orderBy('createdAt').reverse().limit(100).toArray(),
    []
  );
  const [entityFilter, setEntityFilter] = useState('all');

  const filtered = logs.filter((l) => entityFilter === 'all' || l.entityType === entityFilter);

  return (
    <div className="space-y-5">
      <PageHeader
        title="System Activity Logs"
        subtitle="Audit trail of logins, orders, kitchen transitions, inventory deductions, and settings updates."
        actions={
          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white"
          >
            <option value="all">All Entities</option>
            <option value="Order">Orders</option>
            <option value="Inventory">Inventory</option>
            <option value="Purchase">Purchases</option>
            <option value="Expense">Expenses</option>
            <option value="Customer">Customers</option>
            <option value="Product">Products</option>
            <option value="User">Users</option>
            <option value="Settings">Settings</option>
          </select>
        }
      />

      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 border-b border-[#E5E7EB]">
            <tr className="text-left text-[#64748B]">
              <th className="py-3 px-4 font-medium">Timestamp</th>
              <th className="py-3 px-4 font-medium">Actor</th>
              <th className="py-3 px-4 font-medium">Action</th>
              <th className="py-3 px-4 font-medium">Record</th>
              <th className="py-3 px-4 font-medium">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((l) => (
              <tr key={l.id}>
                <td className="py-2.5 px-4 font-mono text-[#64748B] tabular-nums">
                  {new Date(l.createdAt).toLocaleString()}
                </td>
                <td className="py-2.5 px-4">
                  <span className="font-semibold text-[#111827]">{l.actorName}</span>
                  <span className="text-[#64748B] ml-1.5 capitalize">({l.actorRole})</span>
                </td>
                <td className="py-2.5 px-4 font-medium text-[#111827]">
                  <span className="inline-flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-[#F97316]" />
                    {l.action}
                  </span>
                </td>
                <td className="py-2.5 px-4 font-mono text-[#64748B]">
                  {l.entityType} · {l.entityId}
                </td>
                <td className="py-2.5 px-4 text-[#64748B]">{l.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
