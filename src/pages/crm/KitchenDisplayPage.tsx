import { useEffect, useMemo, useState } from 'react';
import { Check, ChefHat, Clock, Flame, Play } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/dexieDb';
import { useAuth } from '../../contexts/AuthContext';
import { useDataQuery } from '../../hooks/useDataSync';
import { dataService } from '../../services/dataService';
import { PageHeader } from '../../components/common/UiPrimitives';
import type { Order, OrderStatus } from '../../types/domain';

function formatElapsed(isoDate: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(isoDate).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function KitchenDisplayPage() {
  const { user } = useAuth();
  const [filterMode, setFilterMode] = useState<'active' | 'completed'>('active');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const { data: orders } = useDataQuery(
    async () => db.orders.orderBy('orderDate').reverse().toArray(),
    [] as Order[]
  );

  const columns: { status: OrderStatus; title: string; accent: string; nextAction?: { label: string; target: OrderStatus } }[] = [
    { status: 'New', title: 'New Orders', accent: 'border-sky-300 bg-sky-50/40', nextAction: { label: 'Accept Order', target: 'Confirmed' } },
    { status: 'Confirmed', title: 'Confirmed Queue', accent: 'border-indigo-300 bg-indigo-50/40', nextAction: { label: 'Start Preparing', target: 'Preparing' } },
    { status: 'Preparing', title: 'Preparing on Line', accent: 'border-amber-300 bg-amber-50/40', nextAction: { label: 'Mark Ready', target: 'Ready' } },
    { status: 'Ready', title: 'Ready for Pickup', accent: 'border-emerald-300 bg-emerald-50/40', nextAction: { label: 'Complete Handoff', target: 'Delivered' } },
  ];

  const completedOrders = useMemo(
    () => orders.filter((o) => o.status === 'Delivered' || o.status === 'Dispatched').slice(0, 12),
    [orders]
  );

  const advanceOrder = async (order: Order, nextStatus: OrderStatus) => {
    await dataService.updateOrderStatus(
      order.id,
      nextStatus,
      user?.fullName ?? 'Kitchen Staff',
      user?.role ?? 'kitchen',
      `Updated in KDS`
    );
    toast.success(`${order.orderNumber} moved to ${nextStatus}`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kitchen Display System (KDS)"
        subtitle="Real-time order queue, preparation timers, and item customization breakdown."
        actions={
          <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E7EB] rounded-lg">
            <button
              type="button"
              onClick={() => setFilterMode('active')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                filterMode === 'active' ? 'bg-[#F97316] text-white' : 'text-[#64748B]'
              }`}
            >
              Active Kitchen ({orders.filter((o) => ['New', 'Confirmed', 'Preparing', 'Ready'].includes(o.status)).length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('completed')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                filterMode === 'completed' ? 'bg-[#111827] text-white' : 'text-[#64748B]'
              }`}
            >
              Completed ({completedOrders.length})
            </button>
          </div>
        }
      />

      {filterMode === 'active' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {columns.map((col) => {
            const list = orders.filter((o) => o.status === col.status);
            return (
              <div key={col.status} className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
                <div className={`px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between ${col.accent}`}>
                  <span className="font-display text-sm font-semibold text-[#111827]">{col.title}</span>
                  <span className="font-mono text-xs font-semibold text-[#111827] tabular-nums">
                    {list.length}
                  </span>
                </div>

                <div className="p-3 space-y-3 min-h-[280px]">
                  {list.length === 0 ? (
                    <div className="py-12 text-center text-xs text-[#64748B]">
                      No orders in {col.title.toLowerCase()}
                    </div>
                  ) : (
                    list.map((order) => (
                      <div
                        key={order.id}
                        className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-mono text-base font-bold text-[#111827]">
                              {order.orderNumber}
                            </div>
                            <div className="text-xs font-medium text-[#64748B]">
                              {order.orderType} · {order.customerName}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#EA580C] tabular-nums">
                              <Clock className="w-3.5 h-3.5" />
                              {formatElapsed(order.orderDate, nowMs)}
                            </div>
                            <div className="text-[11px] text-[#64748B]">
                              {new Date(order.orderDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>
                        </div>

                        <div className="bg-white rounded-lg border border-[#E5E7EB] p-2.5 space-y-2">
                          {order.items.map((item) => (
                            <div key={item.id} className="text-xs">
                              <div className="font-semibold text-[#111827]">
                                <span className="font-mono text-[#EA580C] mr-1.5">{item.quantity}x</span>
                                {item.productName}
                              </div>
                              {(item.selectedVariant || item.selectedAddons.length > 0) && (
                                <div className="text-[11px] text-[#64748B] pl-5">
                                  {[item.selectedVariant, ...item.selectedAddons].filter(Boolean).join(' · ')}
                                </div>
                              )}
                              {item.notes && (
                                <div className="text-[11px] font-medium text-[#DC2626] pl-5">
                                  Note: {item.notes}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>

                        {order.deliveryInstructions && (
                          <div className="text-[11px] bg-amber-50 text-amber-900 border border-amber-200 rounded-lg px-2.5 py-1.5">
                            Instruction: {order.deliveryInstructions}
                          </div>
                        )}

                        {col.nextAction && (
                          <button
                            type="button"
                            onClick={() => advanceOrder(order, col.nextAction!.target)}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#111827] hover:bg-[#F97316] text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            {col.status === 'New' && <Check className="w-3.5 h-3.5" />}
                            {col.status === 'Confirmed' && <Flame className="w-3.5 h-3.5" />}
                            {col.status === 'Preparing' && <ChefHat className="w-3.5 h-3.5" />}
                            {col.status === 'Ready' && <Play className="w-3.5 h-3.5" />}
                            {col.nextAction.label}
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#E5E7EB] divide-y divide-slate-100">
          {completedOrders.map((order) => (
            <div key={order.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="font-mono text-sm font-bold text-[#111827]">
                  {order.orderNumber} · {order.orderType} ({order.customerName})
                </div>
                <div className="text-xs text-[#64748B] mt-0.5">
                  {order.items.map((i) => `${i.quantity}x ${i.productName}`).join(', ')}
                </div>
              </div>
              <div className="text-xs font-medium text-[#16A34A]">{order.status}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
