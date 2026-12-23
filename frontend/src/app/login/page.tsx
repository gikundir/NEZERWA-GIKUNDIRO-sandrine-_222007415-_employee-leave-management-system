"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

import { AuthLayout } from "@/components/auth-layout";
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
    <AuthLayout>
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
    </AuthLayout>
  );
}
