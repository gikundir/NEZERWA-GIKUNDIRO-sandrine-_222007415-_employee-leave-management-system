"use client";

import { useEffect, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { ProtectedPage } from "@/components/protected-page";
import { apiRequest } from "@/lib/api";
import type { LeaveRequest } from "@/lib/types";

function RequestList() {
  const { session } = useAuth();
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const query = filter === "all" ? "" : `?status=${encodeURIComponent(filter)}`;
    apiRequest<LeaveRequest[]>(`requests/${query}`, session)
      .then((result) => { if (active) setRequests(result); })
      .catch((requestError: unknown) => { if (active) setError(requestError instanceof Error ? requestError.message : "Could not load your requests."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filter, session]);

  return (
    <>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-sm font-medium text-teal-700">YOUR TIME AWAY</p><h1 className="mt-2 text-3xl font-semibold">My requests</h1><p className="mt-2 text-sm text-slate-500">Review the status and decision notes for your leave applications.</p></div><select aria-label="Filter by status" className="field w-full sm:w-48" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All requests</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option></select></div>
      {error && <p role="alert" className="mt-6 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
      <div className="panel mt-7 overflow-hidden">
        {loading ? <p className="p-6 text-sm text-slate-500">Loading requests…</p> : requests.length === 0 ? <div className="p-12 text-center"><h2 className="font-semibold">Nothing to show</h2><p className="mt-2 text-sm text-slate-500">Try another status filter or submit a leave request.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400"><tr>{["Leave type", "Dates", "Working days", "Status", "Manager note"].map((heading) => <th key={heading} className="px-5 py-4 font-medium">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{requests.map((request) => <tr key={request.id} className="align-top"><td className="px-5 py-4 font-medium">{request.leave_type.name}<p className="mt-1 text-xs font-normal text-slate-400">Submitted {new Date(request.created_at).toLocaleDateString()}</p></td><td className="whitespace-nowrap px-5 py-4 text-slate-500">{request.start_date}<br />to {request.end_date}</td><td className="px-5 py-4 text-slate-600">{request.days}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${request.status === "approved" ? "bg-emerald-50 text-emerald-700" : request.status === "pending" ? "bg-amber-50 text-amber-700" : request.status === "rejected" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}>{request.status}</span></td><td className="max-w-xs px-5 py-4 text-slate-500">{request.manager_comment || "—"}</td></tr>)}</tbody></table></div>}
      </div>
    </>
  );
}

export default function RequestsPage() {
  return <ProtectedPage><RequestList /></ProtectedPage>;
}
