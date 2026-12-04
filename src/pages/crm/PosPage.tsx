import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  DollarSign,
  Minus,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/dexieDb';
import { useAuth } from '../../contexts/AuthContext';
import { useDataQuery } from '../../hooks/useDataSync';
import { dataService, emitDbChange, uid } from '../../services/dataService';
import { formatMoney } from '../../utils/formatCurrency';
import { Modal, PageHeader, ProductThumbnail, ReceiptModal } from '../../components/common/UiPrimitives';
import type { Order, OrderItem, OrderType, PaymentMethod, Product } from '../../types/domain';

interface CartLine {
  key: string;
  product: Product;
  quantity: number;
  selectedVariant?: string;
  variantDelta: number;
  selectedAddons: { name: string; price: number }[];
  notes: string;
}

export function PosPage() {
  const { user } = useAuth();
  const { data } = useDataQuery(
    async () => {
      const [categories, products, customers, settings, openCash, recentOrders] = await Promise.all([
        db.categories.orderBy('sortOrder').toArray(),
        db.products.toArray(),
        db.customers.toArray(),
        db.settings.get('singleton'),
        db.cashRegisterSessions.where('status').equals('Open').first(),
        db.orders.orderBy('orderDate').reverse().limit(15).toArray(),
      ]);
      return { categories, products, customers, settings, openCash, recentOrders };
    },
    { categories: [], products: [], customers: [], settings: undefined, openCash: undefined, recentOrders: [] }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';
  const taxRate = data.settings?.taxRatePercent ?? 8;

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [orderType, setOrderType] = useState<OrderType>('Dine-In');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [discountAmount, setDiscountAmount] = useState<string>('0');
  const [couponCode, setCouponCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [deliveryAddress, setDeliveryAddress] = useState('Counter / Table 1');
  const [deliveryZoneFee, setDeliveryZoneFee] = useState(0);

  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [pickedVariant, setPickedVariant] = useState<string>('');
  const [pickedAddons, setPickedAddons] = useState<string[]>([]);
  const [itemNote, setItemNote] = useState('');

  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [ncName, setNcName] = useState('');
  const [ncPhone, setNcPhone] = useState('');
  const [ncAddress, setNcAddress] = useState('');

  const [cashModalOpen, setCashModalOpen] = useState(false);
  const [openingFloat, setOpeningFloat] = useState('25000');
  const [actualCountedCash, setActualCountedCash] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.products.filter((p) => {
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.products, selectedCategory, search]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return data.customers.slice(0, 12);
    return data.customers.filter(
      (c) => c.fullName.toLowerCase().includes(q) || c.phone.includes(q)
    );
  }, [data.customers, customerSearch]);

  const addProductDirect = (product: Product) => {
    if (!product.available) {
      toast.error(`${product.name} is currently unavailable.`);
      return;
    }
    if (product.variants.length > 0 || product.addons.length > 0) {
      setCustomizingProduct(product);
      setPickedVariant(product.variants[0]?.name ?? '');
      setPickedAddons([]);
      setItemNote('');
      return;
    }
    pushToCart(product, '', 0, [], '');
  };

  const pushToCart = (
    product: Product,
    variantName: string,
    variantDelta: number,
    addons: { name: string; price: number }[],
    notes: string
  ) => {
    const key = `${product.id}_${variantName}_${addons.map((a) => a.name).sort().join('|')}_${notes}`;
    setCart((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...prev, { key, product, quantity: 1, selectedVariant: variantName, variantDelta, selectedAddons: addons, notes }];
    });
  };

  const confirmCustomization = () => {
    if (!customizingProduct) return;
    const vObj = customizingProduct.variants.find((v) => v.name === pickedVariant);
    const addonObjs = customizingProduct.addons.filter((a) => pickedAddons.includes(a.name));
    pushToCart(customizingProduct, pickedVariant, vObj?.priceDelta ?? 0, addonObjs, itemNote);
    setCustomizingProduct(null);
  };

  const subtotal = useMemo(() => {
    return cart.reduce((sum, line) => {
      const unit = line.product.sellingPrice + line.variantDelta + line.selectedAddons.reduce((a, b) => a + b.price, 0);
      return sum + unit * line.quantity;
    }, 0);
  }, [cart]);

  const parsedDiscount = Math.max(0, Number(discountAmount) || 0);
  const taxable = Math.max(0, subtotal - parsedDiscount);
  const taxAmount = Number(((taxable * taxRate) / 100).toFixed(2));
  const deliveryFee = orderType === 'Delivery' ? deliveryZoneFee : 0;
  const grandTotal = Number((taxable + taxAmount + deliveryFee).toFixed(2));

  const handleCheckout = async () => {
    if (cart.length === 0) {
      toast.error('Add at least one product to the cart.');
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);

    try {
      const selectedCust = data.customers.find((c) => c.id === selectedCustomerId);
      const items: OrderItem[] = cart.map((line) => {
        const unitPrice = Number(
          (
            line.product.sellingPrice +
            line.variantDelta +
            line.selectedAddons.reduce((s, a) => s + a.price, 0)
          ).toFixed(2)
        );
        return {
          id: uid('oi'),
          productId: line.product.id,
          productName: line.product.name,
          sku: line.product.sku,
          quantity: line.quantity,
          unitPrice,
          unitCost: line.product.ingredientCost,
          selectedVariant: line.selectedVariant || undefined,
          selectedAddons: line.selectedAddons.map((a) => a.name),
          notes: line.notes || undefined,
          lineTotal: Number((unitPrice * line.quantity).toFixed(2)),
        };
      });

      const created = await dataService.createOrder({
        customerName: selectedCust?.fullName ?? 'Walk-In Guest',
        customerPhone: selectedCust?.phone ?? '+92-300-0000000',
        customerEmail: selectedCust?.email,
        deliveryAddress: orderType === 'Delivery' ? deliveryAddress : `${orderType} Counter`,
        cityArea: selectedCust?.cityArea ?? 'DHA Phase 6',
        orderType,
        items,
        discount: parsedDiscount,
        couponCode: couponCode || undefined,
        deliveryFee,
        paymentMethod,
        paymentStatus: 'Paid',
        source: 'POS',
        initialStatus: 'Confirmed',
        cashierId: user?.id,
        actorName: user?.fullName ?? 'Cashier',
        actorRole: user?.role ?? 'cashier',
      });

      toast.success(`Order ${created.orderNumber} completed!`);
      setCart([]);
      setDiscountAmount('0');
      setCouponCode('');
      setReceiptOrder(created);
    } catch (err) {
      toast.error('Failed to process order.');
      console.error(err);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleRegisterCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ncName.trim() || !ncPhone.trim()) return;
    const now = new Date().toISOString();
    const id = uid('cus');
    await db.customers.put({
      id,
      fullName: ncName.trim(),
      phone: ncPhone.trim(),
      email: '',
      address: ncAddress.trim() || 'DHA Phase 6, Karachi',
      cityArea: 'DHA Phase 6',
      registrationDate: now.split('T')[0],
      customerType: 'New',
      totalOrders: 0,
      totalSpending: 0,
      averageOrderValue: 0,
      lastOrderDate: null,
      preferredProducts: [],
      loyaltyPoints: 0,
      notes: 'Registered at POS',
      createdAt: now,
    });
    emitDbChange('customers');
    setSelectedCustomerId(id);
    setNcName('');
    setNcPhone('');
    setNcAddress('');
    setNewCustomerOpen(false);
    toast.success('Customer registered and selected.');
  };

  const handleOpenCashDrawer = async () => {
    const val = Math.max(0, Number(openingFloat) || 0);
    await db.cashRegisterSessions.put({
      id: uid('cash'),
      openedBy: user?.fullName ?? 'Cashier',
      openedAt: new Date().toISOString(),
      openingCash: val,
      cashSales: 0,
      cashExpenses: 0,
      cashRefunds: 0,
      expectedCash: val,
      status: 'Open',
    });
    emitDbChange('cash');
    setCashModalOpen(false);
    toast.success('Cash drawer opened.');
  };

  const handleCloseCashDrawer = async () => {
    if (!data.openCash) return;
    const actual = Number(actualCountedCash) || 0;
    const diff = Number((actual - data.openCash.expectedCash).toFixed(2));
    await db.cashRegisterSessions.update(data.openCash.id, {
      closedBy: user?.fullName ?? 'Cashier',
      closedAt: new Date().toISOString(),
      actualCash: actual,
      difference: diff,
      status: 'Closed',
    });
    emitDbChange('cash');
    setCashModalOpen(false);
    toast.success(`Cash drawer closed. Variance: ${formatMoney(diff, cur)}`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Point of Sale (POS)"
        subtitle="Fast walk-in, takeaway, and phone order processing synced with inventory & kitchen."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E5E7EB] bg-white hover:bg-slate-50 cursor-pointer"
            >
              <Receipt className="w-4 h-4 text-[#64748B]" />
              Recent POS Orders
            </button>
            <button
              type="button"
              onClick={() => {
                setActualCountedCash(String(data.openCash?.expectedCash ?? ''));
                setCashModalOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                data.openCash
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              <Wallet className="w-4 h-4" />
              {data.openCash
                ? `Drawer Open · ${formatMoney(data.openCash.expectedCash, cur)}`
                : 'Open Cash Drawer'}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Categories + Products */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products by name or SKU..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#E5E7EB] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-[#111827] text-white'
                    : 'bg-slate-100 text-[#64748B] hover:text-[#111827]'
                }`}
              >
                All Menu
              </button>
              {data.categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'bg-[#F97316] text-white'
                      : 'bg-slate-100 text-[#64748B] hover:text-[#111827]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => addProductDirect(p)}
                disabled={!p.available}
                className={`text-left bg-white rounded-xl border border-[#E5E7EB] p-3 flex flex-col justify-between transition-all cursor-pointer ${
                  p.available
                    ? 'hover:border-[#F97316] hover:shadow-sm'
                    : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <div>
                  <ProductThumbnail
                    src={p.imageUrl}
                    alt={p.name}
                    tone={p.visualTone}
                    className="w-full h-24 rounded-lg mb-2.5"
                  />
                  <div className="text-[11px] text-[#64748B]">{p.categoryName}</div>
                  <div className="text-sm font-semibold text-[#111827] line-clamp-2 mt-0.5">
                    {p.name}
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-[#EA580C] tabular-nums">
                    {formatMoney(p.sellingPrice, cur)}
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    {p.available ? 'Add +' : 'Out'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Order Cart & Checkout */}
        <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-xl border border-[#E5E7EB] p-5 sticky top-20 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
            <h2 className="font-display text-base font-semibold text-[#111827] flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-[#F97316]" />
              Current Order ({cart.reduce((s, l) => s + l.quantity, 0)})
            </h2>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs text-[#DC2626] hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Order Type */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            {(['Dine-In', 'Takeaway', 'Delivery'] as OrderType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setOrderType(t);
                  if (t === 'Delivery' && data.settings?.deliveryZones[0]) {
                    setDeliveryZoneFee(data.settings.deliveryZones[0].fee);
                  }
                }}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  orderType === t ? 'bg-white text-[#111827] shadow-sm' : 'text-[#64748B]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Customer Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#111827]">Customer</label>
              <button
                type="button"
                onClick={() => setNewCustomerOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#EA580C] hover:underline cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Quick Register
              </button>
            </div>
            <input
              type="text"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Filter customer by phone or name..."
              className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg"
            />
            <select
              value={selectedCustomerId}
              onChange={(e) => {
                setSelectedCustomerId(e.target.value);
                const found = data.customers.find((c) => c.id === e.target.value);
                if (found) setDeliveryAddress(found.address);
              }}
              className="w-full px-2.5 py-2 text-xs border border-[#E5E7EB] rounded-lg bg-white"
            >
              <option value="">Walk-In Guest (No Profile)</option>
              {filteredCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} · {c.phone} ({c.loyaltyPoints} pts)
                </option>
              ))}
            </select>
          </div>

          {orderType === 'Delivery' && (
            <div className="space-y-2">
              <input
                type="text"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Delivery Street Address"
                className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg"
              />
              <select
                value={deliveryZoneFee}
                onChange={(e) => setDeliveryZoneFee(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white"
              >
                {(data.settings?.deliveryZones ?? []).filter((z) => z.enabled).map((z) => (
                  <option key={z.id} value={z.fee}>
                    {z.areaName} (+{formatMoney(z.fee, cur)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Cart Items */}
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
            {cart.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#64748B]">
                Select items from the menu to build an order.
              </p>
            ) : (
              cart.map((line) => {
                const unit =
                  line.product.sellingPrice +
                  line.variantDelta +
                  line.selectedAddons.reduce((s, a) => s + a.price, 0);
                return (
                  <div key={line.key} className="py-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#111827] truncate">
                        {line.product.name}
                      </div>
                      {(line.selectedVariant || line.selectedAddons.length > 0 || line.notes) && (
                        <div className="text-[11px] text-[#64748B]">
                          {[
                            line.selectedVariant,
                            ...line.selectedAddons.map((a) => a.name),
                            line.notes,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                      <div className="text-[11px] font-mono text-[#EA580C] tabular-nums mt-0.5">
                        {formatMoney(unit * line.quantity, cur)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev
                              .map((l) => (l.key === line.key ? { ...l, quantity: l.quantity - 1 } : l))
                              .filter((l) => l.quantity > 0)
                          )
                        }
                        className="w-6 h-6 rounded border border-[#E5E7EB] flex items-center justify-center hover:bg-slate-50"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-mono tabular-nums">
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev.map((l) => (l.key === line.key ? { ...l, quantity: l.quantity + 1 } : l))
                          )
                        }
                        className="w-6 h-6 rounded border border-[#E5E7EB] flex items-center justify-center hover:bg-slate-50"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((l) => l.key !== line.key))}
                        className="p-1 text-[#64748B] hover:text-[#DC2626]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Discount & Payment */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E5E7EB]">
            <div>
              <label className="block text-[11px] text-[#64748B] mb-1">Discount ({cur.trim()})</label>
              <input
                type="number"
                min="0"
                step="10"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E5E7EB] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#64748B] mb-1">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-2.5 py-1.5 text-xs border border-[#E5E7EB] rounded-lg bg-white"
              >
                {(data.settings?.paymentMethodsEnabled ?? ['Cash', 'Card', 'Online (Simulated)']).map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Totals */}
          <div className="space-y-1 text-xs pt-2 border-t border-[#E5E7EB]">
            <div className="flex justify-between text-[#64748B]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatMoney(subtotal, cur)}</span>
            </div>
            {parsedDiscount > 0 && (
              <div className="flex justify-between text-[#16A34A]">
                <span>Discount</span>
                <span className="font-mono tabular-nums">-{formatMoney(parsedDiscount, cur)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#64748B]">
              <span>Tax ({taxRate}%)</span>
              <span className="font-mono tabular-nums">{formatMoney(taxAmount, cur)}</span>
            </div>
            {deliveryFee > 0 && (
              <div className="flex justify-between text-[#64748B]">
                <span>Delivery Fee</span>
                <span className="font-mono tabular-nums">{formatMoney(deliveryFee, cur)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-[#111827] pt-1.5 border-t border-[#E5E7EB]">
              <span>Grand Total</span>
              <span className="font-mono tabular-nums">{formatMoney(grandTotal, cur)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={cart.length === 0 || submitting}
            onClick={handleCheckout}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm transition-colors disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            {submitting ? 'Processing...' : `Complete Order · ${formatMoney(grandTotal, cur)}`}
          </button>
        </div>
      </div>

      {/* Product Customization Modal */}
      <Modal
        open={Boolean(customizingProduct)}
        onClose={() => setCustomizingProduct(null)}
        title={customizingProduct?.name ?? ''}
        subtitle="Select options and special instructions"
        maxWidth="max-w-md"
      >
        {customizingProduct && (
          <div className="space-y-4">
            {customizingProduct.variants.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-[#111827] mb-2">Variant</div>
                <div className="space-y-1.5">
                  {customizingProduct.variants.map((v) => (
                    <label
                      key={v.id}
                      className="flex items-center justify-between p-2.5 rounded-lg border border-[#E5E7EB] cursor-pointer text-xs"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="variant"
                          checked={pickedVariant === v.name}
                          onChange={() => setPickedVariant(v.name)}
                        />
                        {v.name}
                      </span>
                      <span className="font-mono tabular-nums">
                        {v.priceDelta > 0 ? `+${formatMoney(v.priceDelta, cur)}` : 'Included'}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {customizingProduct.addons.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-[#111827] mb-2">Add-Ons</div>
                <div className="space-y-1.5">
                  {customizingProduct.addons.map((a) => (
                    <label
                      key={a.id}
                      className="flex items-center justify-between p-2.5 rounded-lg border border-[#E5E7EB] cursor-pointer text-xs"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={pickedAddons.includes(a.name)}
                          onChange={(e) => {
                            if (e.target.checked) setPickedAddons((p) => [...p, a.name]);
                            else setPickedAddons((p) => p.filter((x) => x !== a.name));
                          }}
                        />
                        {a.name}
                      </span>
                      <span className="font-mono tabular-nums">+{formatMoney(a.price, cur)}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Kitchen Note
              </label>
              <input
                type="text"
                value={itemNote}
                onChange={(e) => setItemNote(e.target.value)}
                placeholder="e.g., No pickles, sauce on side"
                className="w-full px-3 py-2 text-xs border border-[#E5E7EB] rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCustomizingProduct(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-[#E5E7EB]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmCustomization}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#F97316] text-white hover:bg-[#EA580C]"
              >
                Add to Order
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Quick Register Customer Modal */}
      <Modal
        open={newCustomerOpen}
        onClose={() => setNewCustomerOpen(false)}
        title="Register New Customer"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRegisterCustomer} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name</label>
            <input
              type="text"
              required
              value={ncName}
              onChange={(e) => setNcName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Phone Number</label>
            <input
              type="tel"
              required
              value={ncPhone}
              onChange={(e) => setNcPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Address</label>
            <input
              type="text"
              value={ncAddress}
              onChange={(e) => setNcAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E7EB] rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewCustomerOpen(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-[#E5E7EB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#F97316] text-white"
            >
              Save Customer
            </button>
          </div>
        </form>
      </Modal>

      {/* Cash Drawer Modal */}
      <Modal
        open={cashModalOpen}
        onClose={() => setCashModalOpen(false)}
        title={data.openCash ? 'Cash Drawer Closing' : 'Open Cash Drawer'}
        maxWidth="max-w-md"
      >
        {data.openCash ? (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-[#E5E7EB] space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Opened By</span>
                <span className="font-medium">{data.openCash.openedBy}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Opening Cash</span>
                <span className="font-mono tabular-nums">{formatMoney(data.openCash.openingCash, cur)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Cash Sales</span>
                <span className="font-mono tabular-nums text-[#16A34A]">+{formatMoney(data.openCash.cashSales, cur)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Cash Expenses &amp; Refunds</span>
                <span className="font-mono tabular-nums text-[#DC2626]">
                  -{formatMoney(data.openCash.cashExpenses + data.openCash.cashRefunds, cur)}
                </span>
              </div>
              <div className="flex justify-between font-bold text-sm pt-2 border-t border-[#E5E7EB]">
                <span>Expected Cash</span>
                <span className="font-mono tabular-nums">{formatMoney(data.openCash.expectedCash, cur)}</span>
              </div>
            </div>
            <div>
              <label className="block font-medium mb-1">Actual Counted Cash ({cur.trim()})</label>
              <input
                type="number"
                step="1"
                value={actualCountedCash}
                onChange={(e) => setActualCountedCash(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-[#E5E7EB] rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCashModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#E5E7EB]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCloseCashDrawer}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111827] text-white font-semibold"
              >
                <DollarSign className="w-3.5 h-3.5" />
                Close Register
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium mb-1">Opening Cash Float ({cur.trim()})</label>
              <input
                type="number"
                step="1"
                value={openingFloat}
                onChange={(e) => setOpeningFloat(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-[#E5E7EB] rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleOpenCashDrawer}
                className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold"
              >
                Start Shift Drawer
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Recent POS Orders Modal */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Recent Cashier & POS Orders"
        maxWidth="max-w-xl"
      >
        <div className="divide-y divide-slate-100">
          {data.recentOrders.map((o) => (
            <div key={o.id} className="py-2.5 flex items-center justify-between text-xs">
              <div>
                <div className="font-mono font-semibold text-[#111827]">
                  {o.orderNumber} · {o.customerName}
                </div>
                <div className="text-[#64748B]">
                  {o.orderType} · {o.paymentMethod} · {o.status}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono font-semibold tabular-nums">
                  {formatMoney(o.finalTotal, cur)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryOpen(false);
                    setReceiptOrder(o);
                  }}
                  className="px-2.5 py-1 rounded border border-[#E5E7EB] hover:bg-slate-50"
                >
                  Receipt
                </button>
              </div>
            </div>
          ))}
        </div>
      </Modal>

      <ReceiptModal order={receiptOrder} currency={cur} onClose={() => setReceiptOrder(null)} />
    </div>
  );
}
