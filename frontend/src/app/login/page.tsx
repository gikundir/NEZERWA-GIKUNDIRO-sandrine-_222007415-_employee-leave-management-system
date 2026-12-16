"use client";

import { ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

import { useAuth } from "@/components/auth-provider";

export default function LoginPage() {
  const { client, loading, session, error: configError } = useAuth();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && session) router.replace("/");
  }, [loading, router, session]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    if (!client) {
      setError("Authentication is not configured.");
      setBusy(false);
      return;
    }
    const form = new FormData(event.currentTarget);
    const { error: signInError } = await client.auth.signInWithPassword({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    setBusy(false);
    if (signInError) setError(signInError.message);
    else router.replace("/");
  }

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
          <p className="text-sm font-semibold text-teal-700">WELCOME BACK</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight">Sign in to your account</h2>
          <p className="mt-2 text-sm text-slate-500">Enter your work email and password to continue.</p>
          {(error || configError) && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error || configError}</p>}
          <form onSubmit={submit} className="mt-8 space-y-5">
            <label className="block text-sm font-medium">Work email<input required name="email" type="email" autoComplete="email" className="field mt-2" placeholder="you@company.com" /></label>
            <label className="block text-sm font-medium">Password<input required name="password" type="password" autoComplete="current-password" className="field mt-2" placeholder="Enter your password" /></label>
            <div className="flex justify-end"><Link href="/forgot-password" className="text-sm font-medium text-teal-700 hover:underline">Forgot password?</Link></div>
            <button className="primary-button w-full" disabled={busy || !client}>{busy ? "Signing in…" : <>Sign in <ArrowRight size={17} /></>}</button>
          </form>
          <p className="mt-7 text-center text-sm text-slate-500">New to Leavewise? <Link href="/register" className="font-semibold text-teal-700 hover:underline">Create an account</Link></p>
        </div>
      </section>
    </main>
  );
}
