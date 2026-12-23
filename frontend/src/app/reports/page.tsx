"use client";

import { Download, FileSpreadsheet } from "lucide-react";
import { type FormEvent, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { ProtectedPage } from "@/components/protected-page";

function ReportsContent() {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function download(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.access_token) {
      setError("Sign in again before exporting this report.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    for (const key of ["from", "to", "status"]) {
      const value = String(form.get(key) ?? "");
      if (value) params.set(key, value);
    }
    const apiUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");
    if (!apiUrl) {
      setError("Set NEXT_PUBLIC_API_URL to the deployed Django API URL.");
      setBusy(false);
      return;
    }
    try {
      const response = await fetch(`${apiUrl}/api/reports/leave.csv?${params}`, {
        headers: { Authorization: `${session.auth_scheme} ${session.access_token}` },
        cache: "no-store",
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.detail ?? `The API returned ${response.status}.`);
      }
      const blobUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = "leave-report.csv";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(blobUrl);
      setMessage("Your CSV report has been downloaded.");
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Could not download the report.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-sm font-medium text-teal-700">REPORTING</p>
      <h1 className="mt-2 text-3xl font-semibold">Leave reports</h1>
      <p className="mt-2 text-sm text-slate-500">Export approved and requested leave records within your authorized scope.</p>
      <section className="panel mt-7 p-5 sm:p-8">
        <div className="flex items-start gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700"><FileSpreadsheet size={21} /></span><div><h2 className="font-semibold">Leave request report</h2><p className="mt-1 text-sm leading-6 text-slate-500">Managers can export records for their assigned teams. Administrators can export organization-wide records.</p></div></div>
        {(error || message) && <p role={error ? "alert" : "status"} className={`mt-5 rounded-xl p-3 text-sm ${error ? "bg-rose-50 text-rose-700" : "bg-teal-50 text-teal-800"}`}>{error || message}</p>}
        <form onSubmit={download} className="mt-7 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">From date<input name="from" type="date" className="field mt-2" /></label>
            <label className="block text-sm font-medium">To date<input name="to" type="date" className="field mt-2" /></label>
          </div>
          <label className="block text-sm font-medium">Request status<select name="status" defaultValue="" className="field mt-2"><option value="">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option></select></label>
          <div className="flex justify-end border-t border-slate-100 pt-5"><button className="primary-button" disabled={busy}>{busy ? "Preparing report…" : <><Download size={17} /> Download CSV</>}</button></div>
        </form>
      </section>
    </div>
  );
}

export default function ReportsPage() {
  return <ProtectedPage allowedRoles={["manager", "admin"]}><ReportsContent /></ProtectedPage>;
}
