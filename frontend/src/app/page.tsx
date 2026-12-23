"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarCheck2, Clock3, Palmtree } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ProtectedPage } from "@/components/protected-page";
import { useAuth } from "@/components/auth-provider";
import { apiRequest } from "@/lib/api";
import type { DashboardData, UserProfile } from "@/lib/types";

type AdminSummary = {
  employees: number;
  managers: number;
  requests: number;
  pending: number;
  approved: number;
  rejected: number;
};

const initialData: DashboardData = {
  balances: [],
  recent_requests: [],
  upcoming_leave: [],
  stats: { available_days: 0, pending: 0, approved: 0, rejected: 0 },
};

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    approved: "bg-emerald-50 text-emerald-700",
    pending: "bg-amber-50 text-amber-700",
    rejected: "bg-rose-50 text-rose-700",
    cancelled: "bg-slate-100 text-slate-600",
  };
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${styles[status] ?? styles.cancelled}`}>{status}</span>;
}

function DashboardContent() {
  const { session } = useAuth();
  const [data, setData] = useState<DashboardData>(initialData);
  const [adminSummary, setAdminSummary] = useState<AdminSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const profile = await apiRequest<UserProfile>("me/", session);
        if (profile.role === "admin") {
          const summary = await apiRequest<AdminSummary>("admin/summary/", session);
          if (active) setAdminSummary(summary);
        } else {
          const result = await apiRequest<DashboardData>("dashboard/", session);
          if (active) setData(result);
        }
      } catch (requestError) {
        if (active) setError(requestError instanceof Error ? requestError.message : "Could not load your dashboard.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [session]);

  const cards = adminSummary ? [
    { label: "Employees", value: adminSummary.employees, icon: Palmtree, color: "bg-teal-50 text-teal-700", foot: "Active employee profiles" },
    { label: "Managers", value: adminSummary.managers, icon: Clock3, color: "bg-amber-50 text-amber-700", foot: "Manager profiles" },
    { label: "Pending requests", value: adminSummary.pending, icon: CalendarCheck2, color: "bg-emerald-50 text-emerald-700", foot: "Awaiting review" },
    { label: "All requests", value: adminSummary.requests, icon: ArrowDownRight, color: "bg-rose-50 text-rose-700", foot: "Organization-wide total" },
  ] : [
    { label: "Available days", value: data.stats.available_days, icon: Palmtree, color: "bg-teal-50 text-teal-700", foot: "Across your leave balances" },
    { label: "Pending requests", value: data.stats.pending, icon: Clock3, color: "bg-amber-50 text-amber-700", foot: "Waiting for a decision" },
    { label: "Approved", value: data.stats.approved, icon: CalendarCheck2, color: "bg-emerald-50 text-emerald-700", foot: "Requests approved" },
    { label: "Declined", value: data.stats.rejected, icon: ArrowDownRight, color: "bg-rose-50 text-rose-700", foot: "Requests declined" },
  ];

  return (
    <>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div><p className="text-sm font-medium text-teal-700">YOUR WORKSPACE</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Overview</h1><p className="mt-2 text-sm text-slate-500">A clear view of your time away and current requests.</p></div>
        <Link href={adminSummary ? "/admin-tools" : "/apply"} className="primary-button">
          <ArrowUpRight size={17} /> {adminSummary ? "Open admin center" : "New leave request"}
        </Link>
      </div>

      {error && <p role="alert" className="mt-6 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}

      <section aria-label="Leave statistics" className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, color, foot }) => (
          <div className="panel p-5" key={label}>
            <div className="flex items-start justify-between"><p className="text-sm font-medium text-slate-500">{label}</p><span className={`grid h-10 w-10 place-items-center rounded-xl ${color}`}><Icon size={19} /></span></div>
            <p className="mt-5 text-3xl font-semibold">{loading ? "—" : value}</p>
            <p className="mt-1 text-xs text-slate-400">{foot}</p>
          </div>
        ))}
      </section>

      <section className="mt-7 grid gap-6 xl:grid-cols-[1.4fr_0.85fr]">
        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-5 sm:px-6"><div><h2 className="font-semibold">Recent requests</h2><p className="mt-1 text-xs text-slate-500">Latest updates on your applications</p></div><Link href="/requests" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-700">View all <ArrowRight size={15} /></Link></div>
          {loading ? <p className="p-6 text-sm text-slate-500">Loading requests…</p> : data.recent_requests.length === 0 ? <div className="p-10 text-center"><CalendarCheck2 className="mx-auto text-slate-300" size={30} /><p className="mt-3 font-medium">No requests yet</p><p className="mt-1 text-sm text-slate-500">Your leave applications will appear here.</p><Link href="/apply" className="mt-4 inline-flex text-sm font-semibold text-teal-700">Apply for leave</Link></div> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400"><tr><th className="px-6 py-3 font-medium">Leave type</th><th className="px-6 py-3 font-medium">Dates</th><th className="px-6 py-3 font-medium">Days</th><th className="px-6 py-3 font-medium">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{data.recent_requests.map((request) => <tr key={request.id}><td className="px-6 py-4 font-medium">{request.leave_type.name}</td><td className="whitespace-nowrap px-6 py-4 text-slate-500">{request.start_date} – {request.end_date}</td><td className="px-6 py-4 text-slate-500">{request.days}</td><td className="px-6 py-4"><StatusBadge status={request.status} /></td></tr>)}</tbody></table></div>
          )}
        </div>

        <div className="panel p-5 sm:p-6">
          <div className="flex items-start justify-between"><div><h2 className="font-semibold">Leave balance</h2><p className="mt-1 text-xs text-slate-500">Available working days by type</p></div><Palmtree className="text-teal-600" size={20} /></div>
          <div className="mt-6 space-y-5">
            {loading ? <p className="text-sm text-slate-500">Loading balances…</p> : data.balances.length === 0 ? <p className="text-sm text-slate-500">Your administrator has not configured leave balances yet.</p> : data.balances.map((balance) => {
              const percent = Math.max(0, Math.min(100, Math.round((balance.days_remaining / Math.max(balance.leave_type.days_per_year, 1)) * 100)));
              return <div key={balance.id}><div className="flex justify-between gap-3 text-sm"><span className="font-medium">{balance.leave_type.name}</span><span className="text-slate-500">{balance.days_remaining} days</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-500" style={{ width: `${percent}%` }} /></div><p className="mt-1 text-right text-[11px] text-slate-400">of {balance.leave_type.days_per_year} annual days</p></div>;
            })}
          </div>
        </div>
      </section>

      <section className="panel mt-6 p-5 sm:p-6">
        <div className="flex items-center justify-between"><div><h2 className="font-semibold">Upcoming approved leave</h2><p className="mt-1 text-xs text-slate-500">Your next planned days away</p></div><CalendarCheck2 size={19} className="text-teal-600" /></div>
        {data.upcoming_leave.length === 0 ? <p className="mt-5 text-sm text-slate-500">{loading ? "Loading…" : "No upcoming approved leave."}</p> : <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{data.upcoming_leave.map((request) => <div key={request.id} className="rounded-xl border border-slate-100 p-4"><p className="font-medium">{request.leave_type.name}</p><p className="mt-1 text-sm text-slate-500">{request.start_date} – {request.end_date}</p><p className="mt-2 text-xs text-teal-700">{request.days} working days</p></div>)}</div>}
      </section>
    </>
  );
}

export default function DashboardPage() {
  return <ProtectedPage><DashboardContent /></ProtectedPage>;
}
