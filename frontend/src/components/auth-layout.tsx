import { ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      <section className="relative hidden overflow-hidden bg-[#102e3a] px-14 py-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-500 font-bold">L</span><span className="font-semibold">Leavewise</span></div>
        <div className="relative z-10 max-w-xl">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-teal-200">A better way to take time</p>
          <h1 className="mt-5 text-5xl font-semibold leading-tight">Your time away, thoughtfully managed.</h1>
          <p className="mt-5 max-w-lg leading-7 text-slate-300">A clear view of your leave, balances and team requests — all in one calm workspace.</p>
          <div className="mt-10 flex items-center gap-3 text-sm text-slate-300"><ShieldCheck size={18} className="text-teal-300" /> Your account is protected with secure sign-in.</div>
        </div>
        <p className="text-xs text-slate-400">Employee leave management</p>
        <div className="pointer-events-none absolute -right-32 top-20 h-96 w-96 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-12 top-40 h-80 w-80 rounded-full border border-teal-200/10" />
      </section>
      <section className="grid place-items-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-10 lg:hidden"><span className="font-semibold">Leavewise</span></div>
          {children}
        </div>
      </section>
    </main>
  );
}
