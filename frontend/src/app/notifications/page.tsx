"use client";

import { Bell, Check } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { ProtectedPage } from "@/components/protected-page";
import { apiRequest } from "@/lib/api";

type UserNotification = {
  id: number;
  title: string;
  message: string;
  read_at: string | null;
  created_at: string;
};

function NotificationList() {
  const { session } = useAuth();
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    try {
      setNotifications(await apiRequest<UserNotification[]>("notifications/", session));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => { void loadNotifications(); }, [loadNotifications]);

  async function markRead(id: number) {
    setError("");
    try {
      const updated = await apiRequest<UserNotification>(`notifications/${id}/read/`, session, { method: "POST" });
      setNotifications((current) => current.map((item) => item.id === id ? updated : item));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not update this notification.");
    }
  }

  return (
    <>
      <div><p className="text-sm font-medium text-teal-700">UPDATES</p><h1 className="mt-2 text-3xl font-semibold">Notifications</h1><p className="mt-2 text-sm text-slate-500">Important updates about your leave requests and balance.</p></div>
      {error && <p role="alert" className="mt-6 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
      <div className="panel mt-7 divide-y divide-slate-100">
        {loading ? <p className="p-6 text-sm text-slate-500">Loading notifications…</p> : notifications.length === 0 ? <div className="p-12 text-center"><Bell className="mx-auto text-slate-300" /><h2 className="mt-3 font-semibold">You’re all caught up</h2><p className="mt-1 text-sm text-slate-500">New updates will appear here.</p></div> : notifications.map((item) => (
          <article key={item.id} className={`flex items-start gap-4 p-5 ${item.read_at ? "" : "bg-teal-50/40"}`}>
            <span className={`mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${item.read_at ? "bg-slate-100 text-slate-500" : "bg-teal-100 text-teal-700"}`}><Bell size={17} /></span>
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{item.title}</h2>{!item.read_at && <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold uppercase text-teal-700">New</span>}</div><p className="mt-1 text-sm leading-6 text-slate-600">{item.message}</p><p className="mt-2 text-xs text-slate-400">{new Date(item.created_at).toLocaleString()}</p></div>
            {!item.read_at && <button aria-label={`Mark ${item.title} as read`} onClick={() => void markRead(item.id)} className="rounded-lg p-2 text-teal-700 hover:bg-teal-100"><Check size={18} /></button>}
          </article>
        ))}
      </div>
    </>
  );
}

export default function NotificationsPage() {
  return <ProtectedPage><NotificationList /></ProtectedPage>;
}
