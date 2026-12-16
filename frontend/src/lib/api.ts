import type { Session } from "@supabase/supabase-js";

export async function apiRequest<T>(
  path: string,
  session: Session | null,
  init: RequestInit = {},
): Promise<T> {
  if (!session?.access_token) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  const baseUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error("Set NEXT_PUBLIC_API_URL to the deployed Django API URL.");
  }

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${session.access_token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${baseUrl}/api/${path.replace(/^\/+/, "")}`, {
    ...init,
    headers,
    cache: "no-store",
  });
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      payload?.detail ??
      Object.values(payload ?? {}).flat().find((value) => typeof value === "string") ??
      `The API returned ${response.status}.`;
    throw new Error(String(message));
  }

  return payload as T;
}
