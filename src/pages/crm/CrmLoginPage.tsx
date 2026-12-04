import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChefHat, CreditCard, Lock, ShieldCheck, UserCog } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';
import { BrandMark } from '../../components/common/UiPrimitives';
import type { UserRole } from '../../types/domain';

interface DemoAccountCard {
  role: UserRole;
  label: string;
  username: string;
  password: string;
  summary: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DEMO_ACCOUNTS: DemoAccountCard[] = [
  {
    role: 'admin',
    label: 'Administrator',
    username: 'admin@bmania.local',
    password: 'BMania@123',
    summary: 'Full ERP, P&L, reports, user roles & settings',
    icon: ShieldCheck,
  },
  {
    role: 'manager',
    label: 'Manager',
    username: 'manager@bmania.local',
    password: 'Manager@123',
    summary: 'Operations, orders, inventory, suppliers & staff',
    icon: UserCog,
  },
  {
    role: 'cashier',
    label: 'Cashier',
    username: 'cashier@bmania.local',
    password: 'Cashier@123',
    summary: 'Fast POS terminal, receipts & cash drawer',
    icon: CreditCard,
  },
  {
    role: 'kitchen',
    label: 'Kitchen Staff',
    username: 'kitchen@bmania.local',
    password: 'Kitchen@123',
    summary: 'Live Kitchen Display System (KDS) Kanban',
    icon: ChefHat,
  },
];

export function CrmLoginPage() {
  const { login, getRoleHome } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('admin@bmania.local');
  const [password, setPassword] = useState('BMania@123');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const account = await login(username, password);
      if (!account) {
        setError('Invalid username or password.');
        return;
      }
      toast.success(`Signed in as ${account.fullName} (${account.role})`);
      navigate(getRoleHome(account.role), { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const selectDemoRole = (acc: DemoAccountCard) => {
    setUsername(acc.username);
    setPassword(acc.password);
    setError('');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-10 px-4 sm:px-6">
      <div className="max-w-4xl w-full mx-auto">
        <div className="flex items-center justify-between mb-6">
          <BrandMark />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#111827] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Landing Page
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Login Form */}
          <div className="lg:col-span-6 bg-white rounded-xl border border-[#E5E7EB] p-6 sm:p-8 shadow-sm flex flex-col justify-between">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#111827]">
                Management Portal Sign In
              </h1>
              <p className="text-sm text-[#64748B] mt-1">
                Sign in to access the B MANIA CRM, POS, Inventory, and Kitchen Display.
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#111827] mb-1.5">
                    Username / Email
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                    placeholder="admin@bmania.local"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111827] mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E5E7EB] focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                    placeholder="Enter password"
                  />
                </div>

                {error && (
                  <div className="text-xs text-[#DC2626] bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  {submitting ? 'Signing in...' : 'Sign In to Dashboard'}
                </button>
              </form>
            </div>

            <div className="mt-6 pt-4 border-t border-[#E5E7EB] flex items-center justify-between text-xs text-[#64748B]">
              <span>Prototype Demonstration Mode</span>
              <Link to="/order" className="text-[#EA580C] hover:underline font-medium">
                Preview Ordering Website →
              </Link>
            </div>
          </div>

          {/* Demo Role Switcher */}
          <div className="lg:col-span-6 bg-white rounded-xl border border-[#E5E7EB] p-6 sm:p-8 shadow-sm">
            <div className="mb-4">
              <h2 className="font-display text-base font-semibold text-[#111827]">
                Prototype Demo Role Selector
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Demonstration-only local accounts. Click any role to populate credentials; Administrator is selected by default.
              </p>
            </div>

            <div className="space-y-2.5">
              {DEMO_ACCOUNTS.map((acc) => {
                const Icon = acc.icon;
                const active = username.toLowerCase() === acc.username.toLowerCase();
                return (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => selectDemoRole(acc)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#F97316] bg-orange-50/50'
                        : 'border-[#E5E7EB] hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            active ? 'bg-[#F97316] text-white' : 'bg-slate-100 text-[#111827]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-[#111827]">{acc.label}</div>
                          <div className="text-xs text-[#64748B] mt-0.5">{acc.summary}</div>
                          <div className="font-mono text-[11px] text-[#64748B] mt-1.5">
                            {acc.username} · {acc.password}
                          </div>
                        </div>
                      </div>
                      {acc.role === 'admin' && (
                        <span className="text-[11px] font-medium text-[#EA580C]">Default</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
