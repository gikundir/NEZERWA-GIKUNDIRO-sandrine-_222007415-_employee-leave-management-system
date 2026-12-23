"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";

import { AuthLayout } from "@/components/auth-layout";
import { useAuth } from "@/components/auth-provider";

export default function LoginPage() {
  const { client, loading, session, error: configError, signInDjangoAdmin } = useAuth();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && session) {
      router.replace(session.auth_scheme === "Django-Admin" ? "/admin-tools" : "/");
    }
  }, [loading, router, session]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const identifier = String(form.get("identifier")).trim();
    const password = String(form.get("password"));
    const isEmailLogin = identifier.includes("@");
    try {
      if (isEmailLogin) {
        if (!client) throw new Error(configError ?? "Authentication is not configured.");
        const { error: signInError } = await client.auth.signInWithPassword({
          email: identifier,
          password,
        });
        if (signInError) throw new Error(signInError.message);
        router.replace("/");
      } else {
        await signInDjangoAdmin(identifier, password);
        router.replace("/admin-tools");
      }
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <p className="text-sm font-semibold text-teal-700">WELCOME BACK</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight">Sign in to Leavewise</h2>
      <p className="mt-2 text-sm text-slate-500">
        Use your work email, or your administrator username, with your password.
      </p>
      {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      <form onSubmit={submit} className="mt-8 space-y-5">
        <label className="block text-sm font-medium">
          Work email or administrator username
          <input required name="identifier" type="text" autoComplete="username" className="field mt-2" placeholder="you@company.com or Admin" />
        </label>
        <label className="block text-sm font-medium">Password<input required name="password" type="password" autoComplete="current-password" className="field mt-2" placeholder="Enter your password" /></label>
        <div className="flex justify-end"><Link href="/forgot-password" className="text-sm font-medium text-teal-700 hover:underline">Forgot password?</Link></div>
        <button className="primary-button w-full" disabled={busy}>{busy ? "Signing in…" : <>Sign in <ArrowRight size={17} /></>}</button>
      </form>
      <p className="mt-7 text-center text-sm text-slate-500">New to Leavewise? <Link href="/register" className="font-semibold text-teal-700 hover:underline">Create an account</Link></p>
    </AuthLayout>
  );
}
