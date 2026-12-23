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
  const [mode, setMode] = useState<"site" | "django-admin">("site");

  useEffect(() => {
    if (!loading && session) {
      router.replace(session.auth_scheme === "Django-Admin" ? "/admin-tools" : "/");
    }
  }, [loading, router, session]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("mode") === "django-admin") {
      setMode("django-admin");
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      if (mode === "django-admin") {
        await signInDjangoAdmin(
          String(form.get("username")),
          String(form.get("password")),
        );
      } else {
        if (!client) throw new Error("Authentication is not configured.");
        const { error: signInError } = await client.auth.signInWithPassword({
          email: String(form.get("email")),
          password: String(form.get("password")),
        });
        if (signInError) throw new Error(signInError.message);
      }
      router.replace(mode === "django-admin" ? "/admin-tools" : "/");
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <div className="mb-6 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          aria-pressed={mode === "site"}
          onClick={() => { setMode("site"); setError(""); }}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${mode === "site" ? "bg-white text-ink shadow-sm" : "text-slate-500"}`}
        >
          Leavewise account
        </button>
        <button
          type="button"
          aria-pressed={mode === "django-admin"}
          onClick={() => { setMode("django-admin"); setError(""); }}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${mode === "django-admin" ? "bg-white text-ink shadow-sm" : "text-slate-500"}`}
        >
          Django administrator
        </button>
      </div>
      <p className="text-sm font-semibold text-teal-700">WELCOME BACK</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight">
        {mode === "django-admin" ? "Administrator sign in" : "Sign in to your account"}
      </h2>
      <p className="mt-2 text-sm text-slate-500">
        {mode === "django-admin"
          ? "Use the Django superuser username and password."
          : "Enter your work email and password to continue."}
      </p>
      {(error || (mode === "site" && configError)) && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error || configError}</p>}
      <form onSubmit={submit} className="mt-8 space-y-5">
        {mode === "django-admin"
          ? <label className="block text-sm font-medium">Django username<input required name="username" type="text" autoComplete="username" className="field mt-2" placeholder="Admin" /></label>
          : <label className="block text-sm font-medium">Work email<input required name="email" type="email" autoComplete="email" className="field mt-2" placeholder="you@company.com" /></label>}
        <label className="block text-sm font-medium">Password<input required name="password" type="password" autoComplete="current-password" className="field mt-2" placeholder="Enter your password" /></label>
        {mode === "site" && <div className="flex justify-end"><Link href="/forgot-password" className="text-sm font-medium text-teal-700 hover:underline">Forgot password?</Link></div>}
        <button className="primary-button w-full" disabled={busy || (mode === "site" && !client)}>{busy ? "Signing in…" : <>Sign in <ArrowRight size={17} /></>}</button>
      </form>
      {mode === "site" && <p className="mt-7 text-center text-sm text-slate-500">New to Leavewise? <Link href="/register" className="font-semibold text-teal-700 hover:underline">Create an account</Link></p>}
    </AuthLayout>
  );
}
