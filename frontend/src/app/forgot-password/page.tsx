"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";

import { useAuth } from "@/components/auth-provider";

export default function ForgotPasswordPage() {
  const { client, error: configError } = useAuth();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) {
      setError("Authentication is not configured.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const origin = window.location.origin;
    const { error: resetError } = await client.auth.resetPasswordForEmail(String(form.get("email")), {
      redirectTo: `${origin}/reset-password`,
    });
    setBusy(false);
    if (resetError) setError(resetError.message);
    else setMessage("If an account exists for that email, a password reset link is on its way.");
  }

  return (
    <main className="grid min-h-screen place-items-center px-5 py-12">
      <section className="panel w-full max-w-md p-7 sm:p-9">
        <Link href="/login" className="text-sm font-semibold text-teal-700">← Back to sign in</Link>
        <h1 className="mt-7 text-3xl font-semibold">Reset your password</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">We’ll send a secure password reset link to your email address.</p>
        {(error || configError) && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error || configError}</p>}
        {message && <p role="status" className="mt-5 rounded-xl bg-teal-50 p-3 text-sm text-teal-800">{message}</p>}
        <form onSubmit={submit} className="mt-7 space-y-4">
          <label className="block text-sm font-medium">Work email<input required name="email" type="email" className="field mt-2" autoComplete="email" /></label>
          <button disabled={busy || !client} className="primary-button w-full">{busy ? "Sending…" : "Send reset link"}</button>
        </form>
      </section>
    </main>
  );
}
