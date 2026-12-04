import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Flame } from 'lucide-react';

export function ComingSoonPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#0B0F17] text-white flex flex-col justify-between relative overflow-hidden">
      {/* Subtle ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(249,115,22,0.12),transparent_60%)]"
      />

      {/* Centered Business Name Header */}
      <header className="relative z-10 w-full py-8 px-6 flex items-center justify-center">
        <div className="inline-flex items-center gap-3 whitespace-nowrap shrink-0">
          <div className="w-10 h-10 rounded-xl bg-[#F97316] flex items-center justify-center text-white shadow-lg shadow-orange-950/40">
            <Flame className="w-5 h-5" />
          </div>
          <span className="font-display font-bold text-2xl tracking-tight text-white">
            B MANIA
          </span>
        </div>
      </header>

      {/* Centered Title & Access Button */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-6 py-12">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="max-w-3xl w-full text-center flex flex-col items-center"
        >
          <h1
            className="font-display font-extrabold tracking-tight text-white leading-[1.08]"
            style={{ fontSize: 'clamp(2.25rem, 5vw, 4rem)', textWrap: 'balance' }}
          >
            SOMETHING DELICIOUS IS COMING
          </h1>

          <button
            type="button"
            onClick={() => navigate('/crm/login')}
            className="mt-9 inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm tracking-wide transition-colors shadow-lg shadow-orange-950/40 cursor-pointer whitespace-nowrap"
          >
            ACCESS MANAGEMENT DASHBOARD
            <ArrowRight className="w-4 h-4" />
          </button>
        </motion.div>
      </main>

      {/* Minimal Copyright Footer */}
      <footer className="relative z-10 w-full border-t border-white/10">
        <div className="max-w-5xl mx-auto px-6 py-5 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} B MANIA. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
