"use client";

import { Check, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { ProtectedPage } from "@/components/protected-page";
import { apiRequest } from "@/lib/api";
import type { LeaveRequest } from "@/lib/types";

function ManagerQueue() {
  const { session } = useAuth();
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [comments, setComments] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadRequests = useCallback(async () => {
    setError("");
    try {
      const result = await apiRequest<LeaveRequest[]>("manager/requests/", session);
      setRequests(result);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load team requests.");
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => { void loadRequests(); }, [loadRequests]);

  async function review(id: number, action: "approve" | "reject") {
    setBusyId(id);
    setError("");
    try {
      await apiRequest(`manager/requests/${id}/review/`, session, {
        method: "POST",
        body: JSON.stringify({ action, comment: comments[id] ?? "" }),
      });
      setRequests((current) => current.filter((request) => request.id !== id));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not review this request.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div><p className="text-sm font-medium text-teal-700">TEAM WORKSPACE</p><h1 className="mt-2 text-3xl font-semibold">Review requests</h1><p className="mt-2 text-sm text-slate-500">Only requests from your assigned team are shown here.</p></div>
      {error && <p role="alert" className="mt-6 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
      <div className="mt-7 space-y-4">
        {loading ? <div className="panel p-6 text-sm text-slate-500">Loading team requests…</div> : requests.length === 0 ? <div className="panel p-12 text-center"><Check className="mx-auto text-teal-600" /><h2 className="mt-3 font-semibold">You’re all caught up</h2><p className="mt-1 text-sm text-slate-500">There are no pending requests from your team.</p></div> : requests.map((request) => (
          <article key={request.id} className="panel p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row"><div><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{request.employee_name || "Employee"}</h2><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">Pending</span></div><p className="mt-1 text-sm text-teal-700">{request.leave_type.name}</p></div><div className="text-sm text-slate-500 sm:text-right"><p>{request.start_date} – {request.end_date}</p><p className="mt-1">{request.days} working days</p></div></div>
            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">{request.reason}</p>
            <div className="mt-4">
              <label className="block text-sm font-medium">Review note <span className="font-normal text-slate-400">(optional)</span><textarea rows={2} className="field mt-2 resize-y" value={comments[request.id] ?? ""} onChange={(event) => setComments({ ...comments, [request.id]: event.target.value })} /></label>
              <div className="mt-4 flex justify-end gap-3">
                <button type="button" className="inline-flex items-center gap-2 rounded-xl border border-rose-200 px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50" disabled={busyId === request.id} onClick={() => void review(request.id, "reject")}><X size={16} /> Reject</button>
                <button type="button" className="primary-button" disabled={busyId === request.id} onClick={() => void review(request.id, "approve")}><Check size={16} />{busyId === request.id ? "Saving…" : "Approve"}</button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

export default function ManagerPage() {
  return <ProtectedPage allowedRoles={["manager", "admin"]}><ManagerQueue /></ProtectedPage>;
}
