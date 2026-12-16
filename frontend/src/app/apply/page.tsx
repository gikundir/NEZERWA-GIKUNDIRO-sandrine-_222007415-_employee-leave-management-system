"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CalendarPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { useAuth } from "@/components/auth-provider";
import { ProtectedPage } from "@/components/protected-page";
import { apiRequest } from "@/lib/api";
import type { LeaveType } from "@/lib/types";

const schema = z.object({
  leave_type: z.coerce.number().int().positive("Choose a leave type."),
  start_date: z.string().min(1, "Choose a start date."),
  end_date: z.string().min(1, "Choose an end date."),
  reason: z.string().trim().min(5, "Please add a short reason.").max(4000),
}).refine((values) => values.end_date >= values.start_date, {
  path: ["end_date"],
  message: "End date cannot be before start date.",
});

type FormInput = z.input<typeof schema>;
type FormValues = z.output<typeof schema>;

function ApplyForm() {
  const { session } = useAuth();
  const router = useRouter();
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loadingTypes, setLoadingTypes] = useState(true);
  const today = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }, []);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<
    FormInput,
    unknown,
    FormValues
  >({
    resolver: zodResolver(schema),
    defaultValues: { leave_type: 0, start_date: "", end_date: "", reason: "" },
  });

  useEffect(() => {
    let active = true;
    apiRequest<LeaveType[]>("leave-types/", session)
      .then((result) => { if (active) setTypes(result); })
      .catch((requestError: unknown) => { if (active) setError(requestError instanceof Error ? requestError.message : "Could not load leave types."); })
      .finally(() => { if (active) setLoadingTypes(false); });
    return () => { active = false; };
  }, [session]);

  async function submit(values: FormValues) {
    setError("");
    setSuccess("");
    try {
      await apiRequest("requests/", session, { method: "POST", body: JSON.stringify(values) });
      setSuccess("Your request has been submitted.");
      router.push("/requests");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not submit your request.");
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-teal-700"><ArrowLeft size={16} /> Back to overview</Link>
      <div className="mt-5"><p className="text-sm font-medium text-teal-700">TIME AWAY</p><h1 className="mt-2 text-3xl font-semibold">Apply for leave</h1><p className="mt-2 text-sm text-slate-500">Your request will be sent to your assigned manager for review.</p></div>
      <form onSubmit={handleSubmit(submit)} className="panel mt-7 space-y-6 p-5 sm:p-8">
        {(error || success) && <p role={error ? "alert" : "status"} className={`rounded-xl p-3 text-sm ${error ? "bg-rose-50 text-rose-700" : "bg-teal-50 text-teal-800"}`}>{error || success}</p>}
        <label className="block text-sm font-medium">Leave type
          <select className="field mt-2" {...register("leave_type")} disabled={loadingTypes || types.length === 0}>
            <option value={0}>{loadingTypes ? "Loading leave types…" : "Select leave type"}</option>
            {types.map((type) => <option key={type.id} value={type.id}>{type.name} · {type.days_per_year} days/year</option>)}
          </select>
          {errors.leave_type && <span className="mt-1 block text-xs text-rose-600">{errors.leave_type.message}</span>}
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block text-sm font-medium">Start date<input type="date" min={today} className="field mt-2" {...register("start_date")} />{errors.start_date && <span className="mt-1 block text-xs text-rose-600">{errors.start_date.message}</span>}</label>
          <label className="block text-sm font-medium">End date<input type="date" min={today} className="field mt-2" {...register("end_date")} />{errors.end_date && <span className="mt-1 block text-xs text-rose-600">{errors.end_date.message}</span>}</label>
        </div>
        <label className="block text-sm font-medium">Reason for leave<textarea rows={4} maxLength={4000} className="field mt-2 resize-y" placeholder="Share any details your manager should know…" {...register("reason")} />{errors.reason && <span className="mt-1 block text-xs text-rose-600">{errors.reason.message}</span>}</label>
        <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center"><p className="max-w-md text-xs leading-5 text-slate-500">Weekends and configured public holidays are excluded from the working-day count.</p><button disabled={isSubmitting || loadingTypes || types.length === 0} className="primary-button"><CalendarPlus size={17} />{isSubmitting ? "Submitting…" : "Submit request"}</button></div>
      </form>
    </div>
  );
}

export default function ApplyPage() {
  return <ProtectedPage><ApplyForm /></ProtectedPage>;
}
