"use client";

import {
  ArrowUpRight,
  Building2,
  ChartNoAxesCombined,
  Cloud,
  Database,
  ExternalLink,
  Github,
  Globe2,
  Settings2,
  UsersRound,
} from "lucide-react";
import Link from "next/link";

import { ProtectedPage } from "@/components/protected-page";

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

const managementLinks = [
  {
    label: "Employees",
    description: "Update roles, departments, and account access.",
    href: "/employees",
    icon: UsersRound,
  },
  {
    label: "Leave settings",
    description: "Manage leave types, balances, holidays, and departments.",
    href: "/settings",
    icon: Settings2,
  },
  {
    label: "Team requests",
    description: "Review leave requests and make approval decisions.",
    href: "/manager",
    icon: Building2,
  },
  {
    label: "Leave reports",
    description: "Review leave activity and download reports.",
    href: "/reports",
    icon: ChartNoAxesCombined,
  },
];

function AdminToolsContent() {
  return (
    <>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-teal-700">ADMINISTRATION</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Admin center</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Manage Leavewise records here, or open a provider dashboard to manage the app infrastructure.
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

      <div className="mt-7 rounded-2xl border border-sky-100 bg-sky-50 px-5 py-4 text-sm leading-6 text-sky-900">
        Provider links open their own dashboards in a new tab. You may need to sign in to each provider separately.
      </div>

      <section className="mt-9">
        <div className="mb-4">
          <h2 className="text-lg font-semibold">Manage Leavewise</h2>
          <p className="mt-1 text-sm text-slate-500">Common changes inside the employee leave system.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {managementLinks.map(({ label, description, href, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="panel group flex min-h-36 items-start gap-4 p-5 transition hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-lg"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
                <Icon size={20} />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-semibold text-ink">
                  {label} <ArrowUpRight size={15} className="text-teal-700" />
                </span>
                <span className="mt-2 block text-sm leading-5 text-slate-500">{description}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-9">
        <div className="mb-4">
          <h2 className="text-lg font-semibold">Hosting and project panels</h2>
          <p className="mt-1 text-sm text-slate-500">Shortcuts to the external services that run Leavewise.</p>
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
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${accent}`}>
                  <Icon size={20} />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-ink">{label}</span>
                  <span className="mt-2 block text-sm leading-5 text-slate-500">{description}</span>
                </span>
              </span>
              <ExternalLink size={17} className="mt-1 shrink-0 text-slate-400 transition group-hover:text-teal-700" />
            </a>
          ))}
        </div>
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
