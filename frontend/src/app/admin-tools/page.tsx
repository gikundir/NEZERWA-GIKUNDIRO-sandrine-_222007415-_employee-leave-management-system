"use client";

import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  Cloud,
  Database,
  ExternalLink,
  Github,
  Globe2,
  History,
  ShieldCheck,
  type LucideIcon,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useState } from "react";

import { ProtectedPage } from "@/components/protected-page";
import { useAuth } from "@/components/auth-provider";
import { apiRequest } from "@/lib/api";

type AdminSummary = {
  employees: number;
  managers: number;
  requests: number;
  pending: number;
  approved: number;
  rejected: number;
  leave_types: number;
  departments: number;
  holidays: number;
  notifications: number;
};

type Employee = {
  user_id: number;
  name: string;
  email: string;
  role: "employee" | "manager" | "admin";
  is_active: boolean;
};

type AdminNotification = {
  id: number;
  user_id: number;
  recipient: string;
  email: string;
  title: string;
  message: string;
  read_at: string | null;
  created_at: string;
};

type AuditEntry = {
  id: number;
  actor: string;
  action: string;
  target_type: string;
  target_id: string;
  details: Record<string, unknown>;
  created_at: string;
};

type AdminTab = "overview" | "people" | "leave" | "activity" | "platforms";

const platformLinks = [
  {
    label: "Supabase",
    description: "Manage the application database and project settings.",
    href: "https://supabase.com/dashboard/project/ammclecuztfcpsvjiqaa/database/settings",
    icon: Database,
    accent: "bg-emerald-50 text-emerald-700",
  },
  {
    label: "Vercel",
    description: "Manage the Leavewise deployment and domain settings.",
    href: "https://vercel.com/employee-leave/nezerwa-gikundiro-sandrine-222007415-employee-leave-management-system/settings/domains",
    icon: Globe2,
    accent: "bg-slate-100 text-slate-800",
  },
  {
    label: "Render",
    description: "Review the API service, deployments, and environment.",
    href: "https://dashboard.render.com/web/srv-dchd0cegekts73evrq1g",
    icon: Cloud,
    accent: "bg-indigo-50 text-indigo-700",
  },
  {
    label: "GitHub Actions",
    description: "Open repository workflow settings and manage secrets.",
    href: "https://github.com/gikundir/NEZERWA-GIKUNDIRO-sandrine-_222007415-_employee-leave-management-system/settings/secrets/actions",
    icon: Github,
    accent: "bg-violet-50 text-violet-700",
  },
];

const tabs: { id: AdminTab; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Overview", icon: ChartNoAxesCombined },
  { id: "people", label: "Users & access", icon: UsersRound },
  { id: "leave", label: "Leave operations", icon: CalendarDays },
  { id: "activity", label: "Notifications & history", icon: History },
  { id: "platforms", label: "Service panels", icon: Cloud },
];

function AdminToolsContent() {
  const { session } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [nextSummary, nextEmployees, nextNotifications, nextAuditEntries] = await Promise.all([
        apiRequest<AdminSummary>("admin/summary/", session),
        apiRequest<Employee[]>("admin/employees/", session),
        apiRequest<AdminNotification[]>("admin/notifications/", session),
        apiRequest<AuditEntry[]>("admin/audit-logs/", session),
      ]);
      setSummary(nextSummary);
      setEmployees(nextEmployees);
      setNotifications(nextNotifications);
      setAuditEntries(nextAuditEntries);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load the admin center.");
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  async function sendNotification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiRequest("admin/notifications/", session, {
        method: "POST",
        body: JSON.stringify({
          user_id: Number(form.get("userId")),
          title: form.get("title"),
          message: form.get("message"),
        }),
      });
      formElement.reset();
      setMessage("Notification sent.");
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not send this notification.");
    } finally {
      setSaving(false);
    }
  }

  const statCards = summary ? [
    { label: "Employees", value: summary.employees, icon: UsersRound, color: "bg-teal-50 text-teal-700" },
    { label: "Managers", value: summary.managers, icon: ShieldCheck, color: "bg-amber-50 text-amber-700" },
    { label: "Pending requests", value: summary.pending, icon: CalendarDays, color: "bg-rose-50 text-rose-700" },
    { label: "Departments", value: summary.departments, icon: Building2, color: "bg-indigo-50 text-indigo-700" },
  ] : [];

  return (
    <>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-teal-700">ADMINISTRATION</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Leavewise Admin Center</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Manage employee access and leave operations here. Provider account settings remain in their secured dashboards.
          </p>
        </div>
        <a
          href="https://employee-leave-rw.vercel.app"
          target="_blank"
          rel="noopener noreferrer"
          className="primary-button"
        >
          View live site <ArrowUpRight size={17} />
        </a>
      </div>

      {(error || message) && (
        <p role={error ? "alert" : "status"} className={`mt-6 rounded-xl p-4 text-sm ${error ? "bg-rose-50 text-rose-700" : "bg-teal-50 text-teal-800"}`}>
          {error || message}
        </p>
      )}

      <div role="tablist" aria-label="Admin center sections" className="mt-7 flex gap-2 overflow-x-auto border-b border-slate-200">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            id={`admin-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            aria-controls={`admin-panel-${id}`}
            onClick={() => setActiveTab(id)}
            className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
              activeTab === id
                ? "border-teal-600 text-teal-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Icon size={17} /> {label}
          </button>
        ))}
      </div>

      <section
        role="tabpanel"
        id={`admin-panel-${activeTab}`}
        aria-labelledby={`admin-tab-${activeTab}`}
        className="pt-7"
      >
        {activeTab === "overview" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {loading ? <div className="panel p-5 text-sm text-slate-500">Loading organization summary…</div> : statCards.map(({ label, value, icon: Icon, color }) => (
                <div className="panel p-5" key={label}>
                  <div className="flex items-start justify-between">
                    <p className="text-sm font-medium text-slate-500">{label}</p>
                    <span className={`grid h-10 w-10 place-items-center rounded-xl ${color}`}><Icon size={19} /></span>
                  </div>
                  <p className="mt-5 text-3xl font-semibold">{value}</p>
                </div>
              ))}
            </div>
            <div className="mt-7 grid gap-5 xl:grid-cols-2">
              <section className="panel p-5 sm:p-6">
                <h2 className="font-semibold">People and permissions</h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Manage registered users, activate or deactivate accounts, and assign Employee, Manager, or Administrator access.
                  These app roles replace Django Groups for Leavewise access.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link href="/employees" className="primary-button">Manage users and roles <ArrowRight size={16} /></Link>
                  <Link href="/register" className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Register a user</Link>
                </div>
              </section>
              <section className="panel p-5 sm:p-6">
                <h2 className="font-semibold">Leave operations</h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Review pending requests, manage leave types and balances, and configure departments and holidays.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link href="/manager" className="primary-button">Review requests <ArrowRight size={16} /></Link>
                  <Link href="/settings" className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Edit leave settings</Link>
                </div>
              </section>
            </div>
          </>
        )}

        {activeTab === "people" && (
          <div className="panel overflow-hidden">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:px-6">
              <div>
                <h2 className="font-semibold">Users and access profiles</h2>
                <p className="mt-1 text-sm text-slate-500">Role and account changes are made in the Leavewise employee directory.</p>
              </div>
              <div className="flex gap-2">
                <Link href="/register" className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Register user</Link>
                <Link href="/employees" className="primary-button">Manage access <ArrowRight size={16} /></Link>
              </div>
            </div>
            {loading ? <p className="p-6 text-sm text-slate-500">Loading users…</p> : employees.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No user profiles are registered yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
                    <tr><th className="px-5 py-3 font-medium">User</th><th className="px-5 py-3 font-medium">Role</th><th className="px-5 py-3 font-medium">Account</th><th className="px-5 py-3 text-right font-medium">Action</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {employees.map((employee) => (
                      <tr key={employee.user_id}>
                        <td className="px-5 py-3"><p className="font-medium">{employee.name}</p><p className="mt-1 text-xs text-slate-500">{employee.email}</p></td>
                        <td className="px-5 py-3 capitalize">{employee.role}</td>
                        <td className="px-5 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${employee.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{employee.is_active ? "Active" : "Inactive"}</span></td>
                        <td className="px-5 py-3 text-right"><Link href="/employees" className="font-semibold text-teal-700 hover:underline">Edit profile</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === "leave" && (
          <div className="grid gap-5 xl:grid-cols-2">
            <section className="panel p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div><h2 className="font-semibold">Leave requests</h2><p className="mt-2 text-sm leading-6 text-slate-500">Review pending requests; decisions update balances and notify employees.</p></div>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-700">{summary?.pending ?? 0} pending</span>
              </div>
              <Link href="/manager" className="primary-button mt-5">Open request review <ArrowRight size={16} /></Link>
              {summary && <p className="mt-4 text-xs text-slate-500">{summary.requests} total · {summary.approved} approved · {summary.rejected} rejected</p>}
            </section>
            <section className="panel p-5 sm:p-6">
              <h2 className="font-semibold">Leave setup and balances</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">Create leave types, set annual days, allocate balances, add holidays, and manage departments.</p>
              <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xl font-semibold">{summary?.leave_types ?? "—"}</p><p className="mt-1 text-xs text-slate-500">Leave types</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xl font-semibold">{summary?.departments ?? "—"}</p><p className="mt-1 text-xs text-slate-500">Departments</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><p className="text-xl font-semibold">{summary?.holidays ?? "—"}</p><p className="mt-1 text-xs text-slate-500">Holidays</p></div>
              </div>
              <Link href="/settings" className="primary-button mt-5">Manage leave settings <ArrowRight size={16} /></Link>
            </section>
          </div>
        )}

        {activeTab === "activity" && (
          <div className="grid gap-5 xl:grid-cols-2">
            <section className="panel p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div><h2 className="font-semibold">Send a notification</h2><p className="mt-1 text-sm text-slate-500">Send an in-app message to a registered user.</p></div>
                <Bell className="text-teal-700" size={20} />
              </div>
              <form onSubmit={(event) => void sendNotification(event)} className="mt-5 space-y-3">
                <label className="block text-xs font-medium text-slate-500">Recipient
                  <select required name="userId" className="field mt-2"><option value="">Select a user</option>{employees.map((employee) => <option key={employee.user_id} value={employee.user_id}>{employee.name} · {employee.email}</option>)}</select>
                </label>
                <label className="block text-xs font-medium text-slate-500">Title<input required name="title" maxLength={160} className="field mt-2" /></label>
                <label className="block text-xs font-medium text-slate-500">Message<textarea required name="message" rows={3} className="field mt-2 resize-y" /></label>
                <button className="primary-button" disabled={saving}>{saving ? "Sending…" : <><Check size={16} /> Send notification</>}</button>
              </form>
              <div className="mt-5 max-h-80 divide-y divide-slate-100 overflow-y-auto">
                {notifications.slice(0, 10).map((notification) => (
                  <article key={notification.id} className="py-3">
                    <div className="flex justify-between gap-3"><p className="font-medium">{notification.title}</p><time className="shrink-0 text-xs text-slate-400">{new Date(notification.created_at).toLocaleDateString()}</time></div>
                    <p className="mt-1 text-xs text-teal-700">{notification.recipient || notification.email}</p>
                    <p className="mt-1 text-sm text-slate-500">{notification.message}</p>
                  </article>
                ))}
                {!loading && notifications.length === 0 && <p className="py-4 text-sm text-slate-500">No notifications have been sent yet.</p>}
              </div>
            </section>
            <section className="panel overflow-hidden">
              <div className="border-b border-slate-100 p-5 sm:px-6"><h2 className="font-semibold">Recent audit history</h2><p className="mt-1 text-sm text-slate-500">Recent administrative actions, newest first.</p></div>
              <div className="max-h-[660px] divide-y divide-slate-100 overflow-y-auto px-5 sm:px-6">
                {loading ? <p className="py-5 text-sm text-slate-500">Loading audit history…</p> : auditEntries.slice(0, 40).map((entry) => (
                  <article key={entry.id} className="py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium capitalize">{entry.action.replaceAll(".", " ")}</p><time className="text-xs text-slate-400">{new Date(entry.created_at).toLocaleString()}</time></div>
                    <p className="mt-1 text-xs text-slate-500">{entry.actor} · {entry.target_type} #{entry.target_id}</p>
                    {Object.keys(entry.details).length > 0 && <p className="mt-2 break-all text-xs text-slate-400">{JSON.stringify(entry.details)}</p>}
                  </article>
                ))}
                {!loading && auditEntries.length === 0 && <p className="py-5 text-sm text-slate-500">No audit entries yet.</p>}
              </div>
            </section>
          </div>
        )}

        {activeTab === "platforms" && (
          <>
            <div className="mb-5 rounded-2xl border border-sky-100 bg-sky-50 px-5 py-4 text-sm leading-6 text-sky-900">
              These panels belong to their providers. The links open in a new tab; each provider may require its own account sign-in.
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {platformLinks.map(({ label, description, href, icon: Icon, accent }) => (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="panel group flex min-h-36 items-start justify-between gap-4 p-5 transition hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-lg"
                >
                  <span className="flex min-w-0 items-start gap-4">
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${accent}`}><Icon size={20} /></span>
                    <span className="min-w-0"><span className="block font-semibold text-ink">{label}</span><span className="mt-2 block text-sm leading-5 text-slate-500">{description}</span></span>
                  </span>
                  <ExternalLink size={17} className="mt-1 shrink-0 text-slate-400 transition group-hover:text-teal-700" />
                </a>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  );
}

export default function AdminToolsPage() {
  return (
    <ProtectedPage allowedRoles={["admin"]}>
      <AdminToolsContent />
    </ProtectedPage>
  );
}
