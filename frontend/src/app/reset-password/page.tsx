"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";

import { useAuth } from "@/components/auth-provider";

export default function ResetPasswordPage() {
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
    const password = String(form.get("password"));
    if (password !== String(form.get("confirmPassword"))) {
      setError("The passwords do not match.");
      setBusy(false);
      return;
    }
    const { error: updateError } = await client.auth.updateUser({ password });
    setBusy(false);
    if (updateError) setError(updateError.message);
    else setMessage("Your password has been updated. You can now sign in with it.");
  }

  return (
    <main className="grid min-h-screen place-items-center px-5 py-12">
      <section className="panel w-full max-w-md p-7 sm:p-9">
        <h1 className="text-3xl font-semibold">Choose a new password</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">Use at least eight characters for your account password.</p>
        {(error || configError) && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error || configError}</p>}
        {message && <p role="status" className="mt-5 rounded-xl bg-teal-50 p-3 text-sm text-teal-800">{message} <Link href="/login" className="font-semibold underline">Sign in</Link></p>}
        <form onSubmit={submit} className="mt-7 space-y-4">
          <label className="block text-sm font-medium">New password<input required minLength={8} name="password" type="password" className="field mt-2" autoComplete="new-password" /></label>
          <label className="block text-sm font-medium">Confirm new password<input required minLength={8} name="confirmPassword" type="password" className="field mt-2" autoComplete="new-password" /></label>
          <button disabled={busy || !client} className="primary-button w-full">{busy ? "Updating…" : "Update password"}</button>
        </form>
      </section>
    </main>
  );
}
