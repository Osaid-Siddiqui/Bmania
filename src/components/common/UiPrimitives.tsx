import React, { useEffect, useState } from 'react';
import { Flame, Printer, Utensils, X } from 'lucide-react';
import { formatMoney } from '../../utils/formatCurrency';
import type { Order, OrderStatus, PaymentStatus, CustomerSegment } from '../../types/domain';

export function BrandMark({ dark = false }: { dark?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <div className="w-8 h-8 rounded-lg bg-[#F97316] flex items-center justify-center text-white shadow-sm">
        <Flame className="w-4 h-4" />
      </div>
      <span
        className={`font-display font-bold text-lg tracking-tight ${
          dark ? 'text-white' : 'text-[#111827]'
        }`}
      >
        B MANIA
      </span>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-[#64748B] mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  New: 'bg-sky-50 text-sky-700 border-sky-200',
  Confirmed: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Preparing: 'bg-amber-50 text-amber-800 border-amber-200',
  Ready: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Dispatched: 'bg-orange-50 text-orange-700 border-orange-200',
  Delivered: 'bg-green-50 text-green-700 border-green-200',
  Cancelled: 'bg-red-50 text-red-700 border-red-200',
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border whitespace-nowrap ${ORDER_STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

const PAYMENT_STATUS_STYLES: Record<PaymentStatus, string> = {
  Paid: 'bg-green-50 text-green-700 border-green-200',
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  Refunded: 'bg-red-50 text-red-700 border-red-200',
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border whitespace-nowrap ${PAYMENT_STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

const SEGMENT_STYLES: Record<CustomerSegment, string> = {
  VIP: 'bg-orange-50 text-[#EA580C] border-orange-200',
  Regular: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Returning: 'bg-sky-50 text-sky-700 border-sky-200',
  New: 'bg-slate-100 text-slate-700 border-slate-200',
  Inactive: 'bg-red-50 text-red-700 border-red-200',
};

export function SegmentBadge({ segment }: { segment: CustomerSegment }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border whitespace-nowrap ${SEGMENT_STYLES[segment]}`}
    >
      {segment}
    </span>
  );
}

export function ProductThumbnail({
  src,
  alt,
  className = 'w-12 h-12 rounded-lg',
  tone,
}: {
  src?: string;
  alt: string;
  className?: string;
  tone?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    const bg =
      tone === 'cola'
        ? 'bg-gradient-to-br from-slate-800 to-slate-950 text-orange-400'
        : tone === 'dessert'
        ? 'bg-gradient-to-br from-amber-900 to-stone-900 text-amber-300'
        : 'bg-gradient-to-br from-orange-50 to-amber-100 text-[#EA580C]';

    return (
      <div
        className={`${className} ${bg} flex flex-col items-center justify-center border border-[#E5E7EB] shrink-0 overflow-hidden`}
        aria-label={alt}
      >
        <Utensils className="w-5 h-5" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover border border-[#E5E7EB] shrink-0`}
    />
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto no-print">
      <div
        className={`w-full ${maxWidth} bg-white rounded-xl border border-[#E5E7EB] shadow-xl overflow-hidden my-auto`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#E5E7EB]">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#111827]">{title}</h2>
            {subtitle && <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#111827] hover:bg-slate-100 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <p className="text-sm text-[#64748B] leading-relaxed">{message}</p>
      <div className="flex items-center justify-end gap-2.5 mt-6">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm font-medium rounded-lg border border-[#E5E7EB] text-[#111827] hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`px-4 py-2 text-sm font-medium rounded-lg text-white ${
            destructive ? 'bg-[#DC2626] hover:bg-red-700' : 'bg-[#F97316] hover:bg-[#EA580C]'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-xl border border-[#E5E7EB] p-10 text-center">
      <h3 className="font-display text-base font-semibold text-[#111827]">{title}</h3>
      <p className="text-sm text-[#64748B] mt-1 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ReceiptModal({
  order,
  currency = 'PKR ',
  onClose,
}: {
  order: Order | null;
  currency?: string;
  onClose: () => void;
}) {
  if (!order) return null;

  return (
    <Modal open={Boolean(order)} onClose={onClose} title={`Receipt · ${order.orderNumber}`} maxWidth="max-w-md">
      <div className="font-mono text-xs text-[#111827] space-y-3 border border-dashed border-[#E5E7EB] rounded-lg p-4 bg-slate-50">
        <div className="text-center border-b border-dashed border-slate-300 pb-3">
          <div className="font-display font-bold text-base tracking-tight">B MANIA</div>
          <div className="text-[11px] text-[#64748B]">DHA Phase 6, Karachi</div>
          <div className="text-[11px] text-[#64748B] mt-1">
            {new Date(order.orderDate).toLocaleString()}
          </div>
        </div>
        <div className="space-y-1 text-[11px]">
          <div className="flex justify-between">
            <span className="text-[#64748B]">Order:</span>
            <span className="font-semibold">{order.orderNumber} ({order.orderType})</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#64748B]">Customer:</span>
            <span>{order.customerName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#64748B]">Source:</span>
            <span>{order.source}</span>
          </div>
        </div>
        <div className="border-t border-b border-dashed border-slate-300 py-2 space-y-1.5">
          {order.items.map((item) => (
            <div key={item.id}>
              <div className="flex justify-between">
                <span>
                  {item.quantity}x {item.productName}
                </span>
                <span className="tabular-nums">
                  {formatMoney(item.lineTotal, currency)}
                </span>
              </div>
              {item.selectedAddons.length > 0 && (
                <div className="text-[10px] text-[#64748B] pl-3">
                  + {item.selectedAddons.join(', ')}
                </div>
              )}
              {item.notes && <div className="text-[10px] text-[#64748B] pl-3">Note: {item.notes}</div>}
            </div>
          ))}
        </div>
        <div className="space-y-1 text-[11px]">
          <div className="flex justify-between">
            <span className="text-[#64748B]">Subtotal</span>
            <span className="tabular-nums">{formatMoney(order.subtotal, currency)}</span>
          </div>
          {order.discount > 0 && (
            <div className="flex justify-between text-[#16A34A]">
              <span>Discount</span>
              <span className="tabular-nums">-{formatMoney(order.discount, currency)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-[#64748B]">Tax</span>
            <span className="tabular-nums">{formatMoney(order.taxAmount, currency)}</span>
          </div>
          {order.deliveryFee > 0 && (
            <div className="flex justify-between">
              <span className="text-[#64748B]">Delivery</span>
              <span className="tabular-nums">{formatMoney(order.deliveryFee, currency)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-sm pt-1 border-t border-slate-300">
            <span>TOTAL</span>
            <span className="tabular-nums">{formatMoney(order.finalTotal, currency)}</span>
          </div>
        </div>
        <div className="text-center text-[10px] text-[#64748B] pt-2 border-t border-dashed border-slate-300">
          Payment: {order.paymentMethod} · {order.paymentStatus}
          <br />
          Thank you for dining with B MANIA
        </div>
      </div>
      <div className="flex justify-end gap-2 mt-4">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium rounded-lg border border-[#E5E7EB] text-[#111827] hover:bg-slate-50"
        >
          Close
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#F97316] text-white hover:bg-[#EA580C]"
        >
          <Printer className="w-4 h-4" />
          Print Receipt
        </button>
      </div>
    </Modal>
  );
}
