"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { PortalShell } from "@/components/portal-shell";
import { apiRequest } from "@/lib/api";
import type { UserProfile } from "@/lib/types";

export function ProtectedPage({
  children,
  allowedRoles,
}: {
  children: React.ReactNode;
  allowedRoles?: UserProfile["role"][];
}) {
  const { session, loading, error: authError } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !session) {
      router.replace(pathname === "/admin-tools" ? "/login?mode=django-admin" : "/login");
    }
  }, [loading, pathname, router, session]);

  useEffect(() => {
    let active = true;
    if (session) {
      setProfileLoading(true);
      setProfileError(null);
      setProfile(null);
      apiRequest<UserProfile>("me/", session)
        .then((account) => {
          if (active) setProfile(account);
        })
        .catch((requestError: unknown) => {
          if (active) {
            setProfileError(
              requestError instanceof Error ? requestError.message : "Could not load your profile.",
            );
          }
        })
        .finally(() => {
          if (active) setProfileLoading(false);
        });
    } else if (!loading) {
      setProfileLoading(false);
    }
    return () => {
      active = false;
    };
  }, [loading, session]);

  if (loading || (session && profileLoading)) {
    return <div className="grid min-h-screen place-items-center text-sm text-slate-500">Loading your workspace…</div>;
  }
  if ((authError && !session) || profileError) {
    return <div role="alert" className="mx-auto mt-20 max-w-lg rounded-2xl bg-white p-8 text-rose-700 shadow-card">{authError || profileError}</div>;
  }
  if (!session) return null;
  if (allowedRoles && profile && !allowedRoles.includes(profile.role)) {
    return <PortalShell profile={profile}><div className="panel p-8 text-slate-600">You do not have permission to view this page.</div></PortalShell>;
  }

  return <PortalShell profile={profile}>{children}</PortalShell>;
}
