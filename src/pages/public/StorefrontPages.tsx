import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, Minus, Plus, Search, ShoppingBag, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../../db/dexieDb';
import { useCart } from '../../contexts/CartContext';
import { useDataQuery } from '../../hooks/useDataSync';
import { dataService, emitDbChange, uid } from '../../services/dataService';
import { formatMoney } from '../../utils/formatCurrency';
import { Modal, OrderStatusBadge, ProductThumbnail } from '../../components/common/UiPrimitives';
import type { Order, PaymentMethod, Product } from '../../types/domain';

export function StorefrontHomePage() {
  const { addItem } = useCart();
  const { data } = useDataQuery(
    async () => {
      const [products, categories, settings] = await Promise.all([
        db.products.toArray(),
        db.categories.orderBy('sortOrder').toArray(),
        db.settings.get('singleton'),
      ]);
      return { products, categories, settings };
    },
    { products: [], categories: [], settings: undefined }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';
  const featured = data.products.filter((p) => p.isFeatured && p.available).slice(0, 6);

  return (
    <div>
      {/* Hero Section */}
      <section className="bg-[#111827] text-white">
        <div className="max-w-6xl mx-auto px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#F97316] mb-3">
              {data.settings?.openingHours ?? 'Daily · 12:00 PM – 1:00 AM'}
            </p>
            <h1
              className="font-display font-extrabold leading-[1.08] tracking-tight"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
            >
              Flame-Seared Smash Burgers &amp; Crispy Chicken
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg">
              Every B MANIA burger is pressed to order on seasoned cast iron, served on toasted brioche with hand-cut fries and house sauces.
            </p>
            <div className="mt-7 flex items-center gap-4">
              <Link
                to="/order/menu"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm transition-colors"
              >
                Explore Full Menu
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-white/10 min-h-[280px]">
            <img
              src="/src/assets/images/bmania_hero_burger_1796371945565.jpg"
              alt="B MANIA Signature Double Smash"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Featured Menu */}
      <section className="max-w-6xl mx-auto px-6 py-12">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#111827]">Signature Favorites</h2>
            <p className="text-sm text-[#64748B] mt-1">Freshly prepared and synced directly to our kitchen queue.</p>
          </div>
          <Link to="/order/menu" className="text-sm font-semibold text-[#EA580C] hover:underline">
            View All Items →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {featured.map((p) => (
            <div key={p.id} className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden flex flex-col justify-between">
              <div>
                <ProductThumbnail src={p.imageUrl} alt={p.name} tone={p.visualTone} className="w-full h-48 rounded-none border-0" />
                <div className="p-4">
                  <div className="text-xs text-[#64748B]">{p.categoryName}</div>
                  <h3 className="font-display text-base font-semibold text-[#111827] mt-0.5">{p.name}</h3>
                  <p className="text-xs text-[#64748B] mt-1 line-clamp-2">{p.description}</p>
                </div>
              </div>
              <div className="px-4 pb-4 flex items-center justify-between">
                <span className="font-mono text-base font-bold text-[#111827] tabular-nums">
                  {formatMoney(p.sellingPrice, cur)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    addItem(p);
                    toast.success(`Added ${p.name} to cart`);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#111827] hover:bg-[#F97316] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Add to Cart
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function StorefrontMenuPage() {
  const { addItem } = useCart();
  const { data } = useDataQuery(
    async () => {
      const [products, categories, settings] = await Promise.all([
        db.products.toArray(),
        db.categories.orderBy('sortOrder').toArray(),
        db.settings.get('singleton'),
      ]);
      return { products, categories, settings };
    },
    { products: [], categories: [], settings: undefined }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';
  const [catId, setCatId] = useState('all');
  const [search, setSearch] = useState('');
  const [customProd, setCustomProd] = useState<Product | null>(null);
  const [pickedVar, setPickedVar] = useState('');
  const [pickedAddons, setPickedAddons] = useState<string[]>([]);
  const [note, setNote] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.products.filter((p) => {
      if (catId !== 'all' && p.categoryId !== catId) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.products, catId, search]);

  const handleOpenAdd = (p: Product) => {
    if (!p.available) return;
    if (p.variants.length > 0 || p.addons.length > 0) {
      setCustomProd(p);
      setPickedVar(p.variants[0]?.name ?? '');
      setPickedAddons([]);
      setNote('');
      return;
    }
    addItem(p);
    toast.success(`Added ${p.name} to cart`);
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111827]">Digital Menu</h1>
          <p className="text-sm text-[#64748B]">Customize your burger, add sides, and order for rapid delivery.</p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search burgers, chicken, fries..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-lg"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCatId('all')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
            catId === 'all' ? 'bg-[#111827] text-white' : 'bg-white border border-[#E5E7EB] text-[#64748B]'
          }`}
        >
          All Categories
        </button>
        {data.categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCatId(c.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
              catId === c.id ? 'bg-[#F97316] text-white' : 'bg-white border border-[#E5E7EB] text-[#64748B]'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((p) => (
          <div key={p.id} className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden flex flex-col justify-between">
            <div>
              <ProductThumbnail src={p.imageUrl} alt={p.name} tone={p.visualTone} className="w-full h-44 rounded-none border-0" />
              <div className="p-4">
                <div className="text-xs text-[#64748B]">{p.categoryName} · {p.prepTimeMinutes} min</div>
                <h3 className="font-display text-base font-semibold text-[#111827] mt-0.5">{p.name}</h3>
                <p className="text-xs text-[#64748B] mt-1">{p.description}</p>
              </div>
            </div>
            <div className="px-4 pb-4 flex items-center justify-between">
              <span className="font-mono text-base font-bold text-[#111827] tabular-nums">
                {formatMoney(p.sellingPrice, cur)}
              </span>
              <button
                type="button"
                disabled={!p.available}
                onClick={() => handleOpenAdd(p)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  p.available
                    ? 'bg-[#F97316] hover:bg-[#EA580C] text-white cursor-pointer'
                    : 'bg-slate-100 text-[#64748B] cursor-not-allowed'
                }`}
              >
                {p.available ? 'Add to Cart' : 'Sold Out'}
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal open={Boolean(customProd)} onClose={() => setCustomProd(null)} title={customProd?.name ?? ''} maxWidth="max-w-md">
        {customProd && (
          <div className="space-y-4 text-xs">
            {customProd.variants.length > 0 && (
              <div>
                <div className="font-semibold mb-2">Choose Option</div>
                {customProd.variants.map((v) => (
                  <label key={v.id} className="flex items-center justify-between p-2.5 border border-[#E5E7EB] rounded-lg mb-1.5 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <input type="radio" name="svar" checked={pickedVar === v.name} onChange={() => setPickedVar(v.name)} />
                      {v.name}
                    </span>
                    <span className="font-mono">{v.priceDelta > 0 ? `+${formatMoney(v.priceDelta, cur)}` : 'Base'}</span>
                  </label>
                ))}
              </div>
            )}
            {customProd.addons.length > 0 && (
              <div>
                <div className="font-semibold mb-2">Add Extras</div>
                {customProd.addons.map((a) => (
                  <label key={a.id} className="flex items-center justify-between p-2.5 border border-[#E5E7EB] rounded-lg mb-1.5 cursor-pointer">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={pickedAddons.includes(a.name)}
                        onChange={(e) =>
                          e.target.checked
                            ? setPickedAddons((p) => [...p, a.name])
                            : setPickedAddons((p) => p.filter((x) => x !== a.name))
                        }
                      />
                      {a.name}
                    </span>
                    <span className="font-mono">+{formatMoney(a.price, cur)}</span>
                  </label>
                ))}
              </div>
            )}
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Special instructions..."
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCustomProd(null)} className="px-4 py-2 rounded-lg border border-[#E5E7EB]">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const vObj = customProd.variants.find((v) => v.name === pickedVar);
                  const aObjs = customProd.addons.filter((a) => pickedAddons.includes(a.name));
                  addItem(customProd, pickedVar, vObj?.priceDelta ?? 0, aObjs, note);
                  toast.success(`Added ${customProd.name} to cart`);
                  setCustomProd(null);
                }}
                className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold"
              >
                Add to Cart
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function StorefrontCartPage() {
  const navigate = useNavigate();
  const { items, updateQty, removeItem, subtotal } = useCart();
  const { data: settings } = useDataQuery(async () => db.settings.get('singleton'), undefined);
  const cur = settings?.currencySymbol ?? 'PKR ';

  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-16 text-center space-y-4">
        <ShoppingBag className="w-10 h-10 text-[#64748B] mx-auto" />
        <h1 className="font-display text-2xl font-bold text-[#111827]">Your Cart is Empty</h1>
        <p className="text-sm text-[#64748B]">Add signature smash burgers, crispy chicken, or sides from the menu.</p>
        <Link to="/order/menu" className="inline-block px-5 py-2.5 rounded-lg bg-[#F97316] text-white text-sm font-semibold">
          Browse Menu
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
      <h1 className="font-display text-2xl font-bold text-[#111827]">Your Order Cart</h1>
      <div className="bg-white rounded-xl border border-[#E5E7EB] divide-y divide-slate-100">
        {items.map((it) => {
          const unit = it.product.sellingPrice + it.variantDelta + it.selectedAddons.reduce((s, a) => s + a.price, 0);
          return (
            <div key={it.key} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <ProductThumbnail src={it.product.imageUrl} alt={it.product.name} className="w-14 h-14 rounded-lg" />
                <div>
                  <div className="font-semibold text-sm text-[#111827]">{it.product.name}</div>
                  <div className="text-xs text-[#64748B]">
                    {[it.selectedVariant, ...it.selectedAddons.map((a) => a.name), it.notes].filter(Boolean).join(' · ') || 'Standard'}
                  </div>
                  <div className="font-mono text-xs text-[#EA580C] mt-0.5">{formatMoney(unit * it.quantity, cur)}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => updateQty(it.key, -1)} className="w-7 h-7 rounded border border-[#E5E7EB] flex items-center justify-center">
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-6 text-center font-mono text-xs">{it.quantity}</span>
                <button type="button" onClick={() => updateQty(it.key, 1)} className="w-7 h-7 rounded border border-[#E5E7EB] flex items-center justify-center">
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => removeItem(it.key)} className="p-1.5 text-[#DC2626]">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[#64748B]">Estimated Subtotal (Delivery &amp; Tax calculated at checkout)</div>
          <div className="font-display text-2xl font-bold text-[#111827] tabular-nums mt-0.5">
            {formatMoney(subtotal, cur)}
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/order/checkout')}
          className="px-6 py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm cursor-pointer"
        >
          Proceed to Checkout →
        </button>
      </div>
    </div>
  );
}

export function StorefrontCheckoutPage() {
  const navigate = useNavigate();
  const { items, subtotal, clearCart } = useCart();
  const { data } = useDataQuery(
    async () => {
      const [settings, coupons] = await Promise.all([
        db.settings.get('singleton'),
        db.coupons.where('active').equals(1 as unknown as number).toArray().catch(() => db.coupons.toArray()),
      ]);
      return { settings, coupons };
    },
    { settings: undefined, coupons: [] }
  );

  const cur = data.settings?.currencySymbol ?? 'PKR ';
  const taxRate = data.settings?.taxRatePercent ?? 8;
  const zones = (data.settings?.deliveryZones ?? []).filter((z) => z.enabled);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [instructions, setInstructions] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string>('');
  const [discountAmt, setDiscountAmt] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [submitting, setSubmitting] = useState(false);

  const activeZone = zones.find((z) => z.id === zoneId) ?? zones[0];
  const deliveryFee = activeZone?.fee ?? 250;
  const taxable = Math.max(0, subtotal - discountAmt);
  const taxAmount = Number(((taxable * taxRate) / 100).toFixed(2));
  const grandTotal = Number((taxable + taxAmount + deliveryFee).toFixed(2));

  const applyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    const allCoupons = await db.coupons.toArray();
    const cpn = allCoupons.find((c) => c.code === code && c.active);
    if (!cpn) {
      toast.error('Invalid or inactive coupon code.');
      return;
    }
    if (subtotal < cpn.minOrderAmount) {
      toast.error(`Minimum order for ${code} is ${formatMoney(cpn.minOrderAmount, cur)}`);
      return;
    }
    const disc =
      cpn.discountType === 'Fixed'
        ? cpn.discountValue
        : Math.min((subtotal * cpn.discountValue) / 100, cpn.maxDiscount);
    setDiscountAmt(Number(disc.toFixed(2)));
    setAppliedCoupon(code);
    toast.success(`Coupon ${code} applied (-${formatMoney(disc, cur)})`);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    if (activeZone && subtotal < activeZone.minOrderValue) {
      toast.error(`Minimum order for ${activeZone.areaName} is ${formatMoney(activeZone.minOrderValue, cur)}`);
      return;
    }
    setSubmitting(true);
    try {
      const orderItems = items.map((line) => {
        const unit = Number(
          (line.product.sellingPrice + line.variantDelta + line.selectedAddons.reduce((s, a) => s + a.price, 0)).toFixed(2)
        );
        return {
          id: uid('oi'),
          productId: line.product.id,
          productName: line.product.name,
          sku: line.product.sku,
          quantity: line.quantity,
          unitPrice: unit,
          unitCost: line.product.ingredientCost,
          selectedVariant: line.selectedVariant,
          selectedAddons: line.selectedAddons.map((a) => a.name),
          notes: line.notes,
          lineTotal: Number((unit * line.quantity).toFixed(2)),
        };
      });

      const created = await dataService.createOrder({
        customerName: name,
        customerPhone: phone,
        customerEmail: email,
        deliveryAddress: address,
        cityArea: activeZone?.areaName ?? 'DHA Phase 6',
        orderType: 'Delivery',
        items: orderItems,
        discount: discountAmt,
        couponCode: appliedCoupon || undefined,
        deliveryFee,
        paymentMethod,
        paymentStatus: paymentMethod === 'Online (Simulated)' ? 'Paid' : 'Pending',
        source: 'Website',
        deliveryInstructions: instructions,
        initialStatus: 'New',
        actorName: name,
        actorRole: 'Customer',
      });

      clearCart();
      toast.success(`Order ${created.orderNumber} sent to B MANIA Kitchen!`);
      navigate(`/order/confirmation/${created.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmitOrder} className="max-w-5xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 bg-white rounded-xl border border-[#E5E7EB] p-6 space-y-4 text-sm">
        <h1 className="font-display text-xl font-bold text-[#111827]">Delivery &amp; Guest Checkout</h1>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Full Name</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label className="block font-medium mb-1">Phone Number (Matches CRM Profile)</label>
            <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Email (Optional)</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
          </div>
          <div>
            <label className="block font-medium mb-1">Delivery Area / Zone</label>
            <select value={activeZone?.id ?? ''} onChange={(e) => setZoneId(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg bg-white">
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.areaName} (+{formatMoney(z.fee, cur)} · min {formatMoney(z.minOrderValue, cur)})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="text-xs">
          <label className="block font-medium mb-1">Street Address</label>
          <input type="text" required value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
        </div>
        <div className="text-xs">
          <label className="block font-medium mb-1">Delivery Instructions</label>
          <input type="text" value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Gate code, call upon arrival..." className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg" />
        </div>
        <div className="text-xs pt-2">
          <label className="block font-semibold mb-2">Payment Method</label>
          <div className="grid grid-cols-2 gap-3">
            {(['Cash', 'Online (Simulated)'] as PaymentMethod[]).map((pm) => (
              <label key={pm} className={`p-3 rounded-lg border cursor-pointer ${paymentMethod === pm ? 'border-[#F97316] bg-orange-50/40' : 'border-[#E5E7EB]'}`}>
                <input type="radio" name="pm" checked={paymentMethod === pm} onChange={() => setPaymentMethod(pm)} className="mr-2" />
                <span className="font-medium">{pm === 'Cash' ? 'Cash on Delivery' : 'Online Payment (Simulated Demo)'}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 bg-white rounded-xl border border-[#E5E7EB] p-6 space-y-4 h-fit text-xs">
        <h2 className="font-display text-base font-semibold text-[#111827]">Order Summary</h2>
        <div className="space-y-2 max-h-48 overflow-y-auto">
          {items.map((i) => (
            <div key={i.key} className="flex justify-between">
              <span>{i.quantity}x {i.product.name}</span>
              <span className="font-mono tabular-nums">{formatMoney((i.product.sellingPrice + i.variantDelta) * i.quantity, cur)}</span>
            </div>
          ))}
        </div>
        <div className="flex gap-2 pt-2 border-t border-[#E5E7EB]">
          <input type="text" value={couponInput} onChange={(e) => setCouponInput(e.target.value)} placeholder="Coupon (WELCOME10, MANIA500)" className="flex-1 px-2.5 py-1.5 border border-[#E5E7EB] rounded-lg uppercase font-mono" />
          <button type="button" onClick={applyCoupon} className="px-3 py-1.5 rounded-lg bg-[#111827] text-white font-medium cursor-pointer">
            Apply
          </button>
        </div>
        <div className="space-y-1 pt-2 border-t border-[#E5E7EB]">
          <div className="flex justify-between text-[#64748B]"><span>Subtotal</span><span className="font-mono tabular-nums">{formatMoney(subtotal, cur)}</span></div>
          {discountAmt > 0 && <div className="flex justify-between text-[#16A34A]"><span>Discount ({appliedCoupon})</span><span className="font-mono tabular-nums">-{formatMoney(discountAmt, cur)}</span></div>}
          <div className="flex justify-between text-[#64748B]"><span>Tax ({taxRate}%)</span><span className="font-mono tabular-nums">{formatMoney(taxAmount, cur)}</span></div>
          <div className="flex justify-between text-[#64748B]"><span>Delivery ({activeZone?.areaName})</span><span className="font-mono tabular-nums">{formatMoney(deliveryFee, cur)}</span></div>
          <div className="flex justify-between text-base font-bold text-[#111827] pt-2 border-t border-[#E5E7EB]">
            <span>Total</span>
            <span className="font-mono tabular-nums">{formatMoney(grandTotal, cur)}</span>
          </div>
        </div>
        <button
          type="submit"
          disabled={submitting || items.length === 0}
          className="w-full py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
        >
          {submitting ? 'Submitting Order...' : `Place Order · ${formatMoney(grandTotal, cur)}`}
        </button>
      </div>
    </form>
  );
}

export function StorefrontOrderStatusPage() {
  const { orderId } = useParams();
  const { data } = useDataQuery(
    async () => {
      const [order, settings] = await Promise.all([
        orderId ? db.orders.get(orderId) : Promise.resolve(undefined),
        db.settings.get('singleton'),
      ]);
      return { order, settings };
    },
    { order: undefined as Order | undefined, settings: undefined }
  );
  const order = data.order;
  const cur = data.settings?.currencySymbol ?? 'PKR ';
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState('');
  const [sentFeedback, setSentFeedback] = useState(false);

  if (!order) {
    return (
      <div className="max-w-xl mx-auto px-6 py-16 text-center text-sm text-[#64748B]">
        Order not found.
      </div>
    );
  }

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    await db.customerFeedback.put({
      id: uid('fb'),
      customerId: order.customerId,
      customerName: order.customerName,
      orderId: order.id,
      orderNumber: order.orderNumber,
      rating,
      message,
      submissionDate: new Date().toISOString(),
      status: 'Open',
      internalNotes: '',
    });
    emitDbChange('feedback');
    setSentFeedback(true);
    toast.success('Thank you for your feedback!');
  };

  return (
    <div className="max-w-2xl mx-auto px-6 py-10 space-y-6">
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-6 h-6 text-[#16A34A]" />
            <div>
              <h1 className="font-display text-xl font-bold text-[#111827]">
                Order {order.orderNumber}
              </h1>
              <p className="text-xs text-[#64748B]">
                Live status synced with B MANIA Kitchen Display
              </p>
            </div>
          </div>
          <OrderStatusBadge status={order.status} />
        </div>

        <div className="p-4 rounded-lg bg-slate-50 border border-[#E5E7EB] space-y-2 text-xs">
          {order.items.map((it) => (
            <div key={it.id} className="flex justify-between">
              <span>{it.quantity}x {it.productName}</span>
              <span className="font-mono tabular-nums">{formatMoney(it.lineTotal, cur)}</span>
            </div>
          ))}
          <div className="flex justify-between font-bold text-sm pt-2 border-t border-slate-200">
            <span>Total ({order.paymentMethod})</span>
            <span className="font-mono tabular-nums">{formatMoney(order.finalTotal, cur)}</span>
          </div>
        </div>

        <div className="space-y-2 text-xs">
          <div className="font-semibold text-[#111827] flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#F97316]" />
            Order Progress Timeline
          </div>
          {order.timeline.map((ev, idx) => (
            <div key={idx} className="flex justify-between py-1 border-b border-slate-100">
              <span>{ev.status}</span>
              <span className="font-mono text-[#64748B]">{new Date(ev.timestamp).toLocaleTimeString()}</span>
            </div>
          ))}
        </div>

        <div className="pt-2 flex justify-between items-center text-xs">
          <Link to={`/order/track/${order.id}`} className="text-[#EA580C] font-medium hover:underline">
            Live Tracking Link
          </Link>
          <Link to="/order/menu" className="px-4 py-2 rounded-lg bg-[#111827] text-white font-medium">
            Order More
          </Link>
        </div>
      </div>

      {!sentFeedback && (
        <form onSubmit={submitFeedback} className="bg-white rounded-xl border border-[#E5E7EB] p-6 space-y-3 text-xs">
          <h2 className="font-display text-sm font-semibold text-[#111827]">Rate Your Experience</h2>
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => setRating(n)} className="cursor-pointer">
                <Star className={`w-5 h-5 ${n <= rating ? 'fill-[#F97316] text-[#F97316]' : 'text-slate-300'}`} />
              </button>
            ))}
          </div>
          <textarea
            required
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share feedback with B MANIA..."
            className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg"
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#F97316] text-white font-semibold cursor-pointer">
            Submit Review
          </button>
        </form>
      )}
    </div>
  );
}
