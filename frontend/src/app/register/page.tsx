"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { useAuth } from "@/components/auth-provider";

export default function RegisterPage() {
  const { client, error: configError } = useAuth();
  const router = useRouter();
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
    const password = String(form.get("password"));
    if (password !== String(form.get("confirmPassword"))) {
      setError("The passwords do not match.");
      setBusy(false);
      return;
    }
    const { data, error: signUpError } = await client.auth.signUp({
      email: String(form.get("email")),
      password,
      options: { data: { full_name: String(form.get("name")) } },
    });
    setBusy(false);
    if (signUpError) {
      setError(signUpError.message);
      return;
    }
    if (data.session) router.replace("/");
    else setError("Account created, but automatic sign-in failed. Please try signing in.");
  }

  return (
    <main className="grid min-h-screen place-items-center px-5 py-12">
      <section className="panel w-full max-w-lg p-7 sm:p-10">
        <Link href="/login" className="text-sm font-semibold text-teal-700">← Leavewise</Link>
        <h1 className="mt-7 text-3xl font-semibold">Create your employee account</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">New accounts receive employee access. Managers and administrator access must be assigned by an authorized administrator.</p>
        {(error || configError) && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error || configError}</p>}
        {message && <p role="status" className="mt-5 rounded-xl bg-teal-50 p-3 text-sm text-teal-800">{message}</p>}
        <form onSubmit={submit} className="mt-7 space-y-4">
          <label className="block text-sm font-medium">Full name<input required name="name" className="field mt-2" autoComplete="name" /></label>
          <label className="block text-sm font-medium">Work email<input required name="email" type="email" className="field mt-2" autoComplete="email" /></label>
          <label className="block text-sm font-medium">Password<input required name="password" type="password" minLength={8} className="field mt-2" autoComplete="new-password" /></label>
          <label className="block text-sm font-medium">Confirm password<input required name="confirmPassword" type="password" minLength={8} className="field mt-2" autoComplete="new-password" /></label>
          <button className="primary-button w-full" disabled={busy || !client}>{busy ? "Creating account…" : "Create account"}</button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-500">Already have an account? <Link href="/login" className="font-semibold text-teal-700">Sign in</Link></p>
      </section>
    </main>
  );
}
