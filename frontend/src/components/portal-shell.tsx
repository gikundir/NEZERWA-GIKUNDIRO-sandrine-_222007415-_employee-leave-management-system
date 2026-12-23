"use client";

import {
  Bell,
  CalendarDays,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { useAuth } from "@/components/auth-provider";
import type { UserProfile } from "@/lib/types";

const baseLinks: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/requests", label: "My requests", icon: ClipboardCheck },
  { href: "/apply", label: "Apply for leave", icon: CalendarDays },
  { href: "/notifications", label: "Notifications", icon: Bell },
];

export function PortalShell({
  children,
  profile,
}: {
  children: React.ReactNode;
  profile?: UserProfile | null;
}) {
  const { session, signOut: signOutUser } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const links = [...baseLinks];
  if (profile?.role === "manager" || profile?.role === "admin") {
    links.push({ href: "/manager", label: "Team requests", icon: ClipboardCheck });
    links.push({ href: "/reports", label: "Leave reports", icon: CalendarDays });
  }
  if (profile?.role === "admin") {
    links.push({ href: "/employees", label: "Employees", icon: ClipboardCheck });
    links.push({ href: "/settings", label: "Leave settings", icon: CalendarDays });
    links.push({ href: "/admin-tools", label: "Admin center", icon: ShieldCheck });
  }

  async function signOut() {
    if (!session) {
      router.replace("/login");
      return;
    }
    try {
      await signOutUser();
    } catch (signOutError) {
      window.alert(signOutError instanceof Error ? signOutError.message : "Could not sign out.");
      return;
    }
    router.replace("/login");
  }

  return (
    <div className="min-h-screen bg-[#f5f8fa] text-ink">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white px-5 py-6 lg:flex">
        <Link href="/" className="mb-10 flex items-center gap-3 px-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-600 font-bold text-white">L</span>
          <span><span className="block font-semibold">Leavewise</span><span className="text-xs text-slate-500">People operations</span></span>
        </Link>
        <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">Workspace</p>
        <nav className="space-y-1">
          {links.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={`nav-link ${pathname === href ? "nav-link-active" : ""}`}>
              <Icon size={18} strokeWidth={1.8} />{label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto rounded-2xl bg-teal-50 p-4">
          <p className="text-sm font-semibold text-teal-700">Need a day off?</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">Submit a request and track your leave balance here.</p>
          <Link href="/apply" className="mt-3 inline-flex text-sm font-semibold text-teal-700">Create request →</Link>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur md:px-8">
          <button aria-label={open ? "Close menu" : "Open menu"} className="rounded-lg p-2 text-slate-600 lg:hidden" onClick={() => setOpen(!open)}>
            {open ? <X size={21} /> : <Menu size={21} />}
          </button>
          <div className="hidden text-sm text-slate-500 sm:block">People operations <span className="px-2 text-slate-300">/</span><span className="font-medium capitalize text-ink">{pathname === "/" ? "Overview" : pathname.slice(1).replaceAll("-", " ")}</span></div>
          <div className="ml-auto flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold">{profile?.name ?? "Employee"}</p>
              <p className="text-xs capitalize text-slate-500">{profile?.role ?? "Employee"}</p>
            </div>
            <div className="grid h-10 w-10 place-items-center rounded-full bg-teal-100 text-sm font-semibold text-teal-700">
              {(profile?.name ?? "E").slice(0, 1).toUpperCase()}
            </div>
            <button onClick={signOut} className="hidden items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 sm:flex">
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </header>
        {open && (
          <nav className="absolute z-30 w-full space-y-1 border-b bg-white p-4 shadow-lg lg:hidden">
            {links.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} onClick={() => setOpen(false)} className="nav-link">
                <Icon size={18} />{label}
              </Link>
            ))}
            <button onClick={signOut} className="nav-link w-full"><LogOut size={18} />Sign out</button>
          </nav>
        )}
        <main className="mx-auto max-w-[1440px] px-5 py-8 md:px-8 lg:px-10">{children}</main>
      </div>
    </div>
  );
}
