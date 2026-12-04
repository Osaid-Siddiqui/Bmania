import { Link, NavLink, Outlet } from 'react-router-dom';
import { Flame, ShoppingBag } from 'lucide-react';
import { useCart } from '../../contexts/CartContext';
import { db } from '../../db/dexieDb';
import { useDataQuery } from '../../hooks/useDataSync';

export function StorefrontLayout() {
  const { totalItems } = useCart();
  const { data: settings } = useDataQuery(async () => db.settings.get('singleton'), undefined);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827] flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white border-b border-[#E5E7EB]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <Link to="/order" className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[#F97316] flex items-center justify-center text-white">
              <Flame className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-lg tracking-tight text-[#111827]">
              {settings?.restaurantName ?? 'B MANIA'}
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#64748B]">
            <NavLink
              to="/order"
              end
              className={({ isActive }) =>
                `hover:text-[#111827] transition-colors whitespace-nowrap shrink-0 ${isActive ? 'text-[#111827] font-semibold' : ''}`
              }
            >
              Home
            </NavLink>
            <NavLink
              to="/order/menu"
              className={({ isActive }) =>
                `hover:text-[#111827] transition-colors whitespace-nowrap shrink-0 ${isActive ? 'text-[#111827] font-semibold' : ''}`
              }
            >
              Digital Menu
            </NavLink>
            <NavLink
              to="/order/cart"
              className={({ isActive }) =>
                `hover:text-[#111827] transition-colors whitespace-nowrap shrink-0 ${isActive ? 'text-[#111827] font-semibold' : ''}`
              }
            >
              Cart
            </NavLink>
            <NavLink
              to="/crm/login"
              className="hover:text-[#111827] transition-colors whitespace-nowrap shrink-0"
            >
              Staff Portal
            </NavLink>
          </nav>

          <Link
            to="/order/cart"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4" />
            Cart ({totalItems})
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="bg-[#111827] text-slate-300 border-t border-white/10 mt-12">
        <div className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs">
          <div>
            <div className="font-display font-bold text-base text-white">
              {settings?.restaurantName ?? 'B MANIA'}
            </div>
            <p className="text-slate-400 mt-2">
              {settings?.tagline ?? 'Crafted smash burgers, crispy buttermilk chicken, and hand-cut fries made fresh to order.'}
            </p>
          </div>
          <div>
            <div className="font-semibold text-white mb-2">Opening Hours &amp; Location</div>
            <div className="text-slate-400">
              {settings?.address ?? 'Plot 14-C, Khayaban-e-Shahbaz, DHA Phase 6, Karachi'}
            </div>
            <div className="text-slate-400 mt-1">
              {settings?.openingHours ?? 'Daily · 12:00 PM – 1:00 AM'}
            </div>
          </div>
          <div>
            <div className="font-semibold text-white mb-2">Contact</div>
            <div className="text-slate-400">{settings?.email ?? 'hello@bmania.pk'}</div>
            <div className="text-slate-400 mt-1">{settings?.phone ?? '+92 (21) 3580-2400'}</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
