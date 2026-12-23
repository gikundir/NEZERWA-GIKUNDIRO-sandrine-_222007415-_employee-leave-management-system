"use client";

import type { Session } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useState } from "react";

import type { ApiSession } from "@/lib/api";
import { getSupabaseClient } from "@/lib/supabase";

type AuthContextValue = {
  client: SupabaseClient | null;
  session: ApiSession | null;
  loading: boolean;
  error: string | null;
  signInDjangoAdmin: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue>({
  client: null,
  session: null,
  loading: true,
  error: null,
  signInDjangoAdmin: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [supabaseSession, setSupabaseSession] = useState<Session | null>(null);
  const [djangoAdminToken, setDjangoAdminToken] = useState<string | null>(() =>
    typeof window === "undefined" ? null : window.sessionStorage.getItem("leavewise-admin-token"),
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const session = useMemo<ApiSession | null>(() => {
    if (supabaseSession) {
      return { access_token: supabaseSession.access_token, auth_scheme: "Bearer" };
    }
    return djangoAdminToken
      ? { access_token: djangoAdminToken, auth_scheme: "Django-Admin" }
      : null;
  }, [djangoAdminToken, supabaseSession]);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    try {
      const supabase = getSupabaseClient();
      setClient(supabase);
      supabase.auth.getSession().then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) setError(sessionError.message);
        setSupabaseSession(data.session);
        setLoading(false);
      });
      const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        if (active) setSupabaseSession(nextSession);
      });
      unsubscribe = () => data.subscription.unsubscribe();
    } catch (clientError) {
      setError(clientError instanceof Error ? clientError.message : "Authentication is not configured.");
      setLoading(false);
    }

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    function clearExpiredAdminSession() {
      setDjangoAdminToken(null);
    }
    window.addEventListener("leavewise-admin-auth-expired", clearExpiredAdminSession);
    return () => window.removeEventListener("leavewise-admin-auth-expired", clearExpiredAdminSession);
  }, []);

  async function signInDjangoAdmin(username: string, password: string) {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");
    if (!baseUrl) {
      throw new Error("Set NEXT_PUBLIC_API_URL to the deployed Django API URL.");
    }

    const response = await fetch(`${baseUrl}/api/admin/login/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
      cache: "no-store",
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(payload?.detail ?? "Could not sign in with those Django administrator credentials.");
    }
    if (typeof payload?.token !== "string") {
      throw new Error("The server did not return an administrator access token.");
    }

    window.sessionStorage.setItem("leavewise-admin-token", payload.token);
    setDjangoAdminToken(payload.token);
  }

  async function signOut() {
    if (session?.auth_scheme === "Django-Admin") {
      window.sessionStorage.removeItem("leavewise-admin-token");
      setDjangoAdminToken(null);
      return;
    }
    if (client) {
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) throw new Error(signOutError.message);
    }
  }

  return (
    <AuthContext.Provider
      value={{ client, session, loading, error, signInDjangoAdmin, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
