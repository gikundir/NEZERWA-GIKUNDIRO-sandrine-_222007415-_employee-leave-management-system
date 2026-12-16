"use client";

import { CalendarDays, Plus, Save } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { ProtectedPage } from "@/components/protected-page";
import { apiRequest } from "@/lib/api";

type LeaveTypeSetting = { id: number; name: string; days_per_year: number; is_active: boolean };
type HolidaySetting = { id: number; date: string; name: string };
type DepartmentSetting = { id: number; name: string };
type EmployeeSetting = { id: number; user_id: number; name: string; email: string; role: string };
type BalanceSetting = { id: number; user_id: number; employee: string; leave_type_id: number; leave_type: string; days_remaining: number };

function LeaveSettings() {
  const { session } = useAuth();
  const [types, setTypes] = useState<LeaveTypeSetting[]>([]);
  const [holidays, setHolidays] = useState<HolidaySetting[]>([]);
  const [departments, setDepartments] = useState<DepartmentSetting[]>([]);
  const [employees, setEmployees] = useState<EmployeeSetting[]>([]);
  const [balances, setBalances] = useState<BalanceSetting[]>([]);
  const [daysDraft, setDaysDraft] = useState<Record<number, string>>({});
  const [activeDraft, setActiveDraft] = useState<Record<number, boolean>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError("");
    try {
      const [leaveTypes, daysOff, teams, people, allocations] = await Promise.all([
        apiRequest<LeaveTypeSetting[]>("admin/leave-types/", session),
        apiRequest<HolidaySetting[]>("admin/holidays/", session),
        apiRequest<DepartmentSetting[]>("admin/departments/", session),
        apiRequest<EmployeeSetting[]>("admin/employees/", session),
        apiRequest<BalanceSetting[]>("admin/balances/", session),
      ]);
      setTypes(leaveTypes);
      setHolidays(daysOff);
      setDepartments(teams);
      setEmployees(people);
      setBalances(allocations);
      setDaysDraft(Object.fromEntries(leaveTypes.map((item) => [item.id, String(item.days_per_year)])));
      setActiveDraft(Object.fromEntries(leaveTypes.map((item) => [item.id, item.is_active])));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load leave settings.");
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => { void load(); }, [load]);

  async function createLeaveType(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await apiRequest("admin/leave-types/", session, {
        method: "POST",
        body: JSON.stringify({ name: form.get("leaveTypeName"), days_per_year: Number(form.get("daysPerYear")), is_active: true }),
      });
      formElement.reset();
      setMessage("Leave type added.");
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not create leave type.");
    }
  }

  async function updateLeaveType(type: LeaveTypeSetting) {
    setError("");
    setMessage("");
    const days = Number(daysDraft[type.id]);
    if (!Number.isInteger(days) || days < 0) {
      setError("Annual entitlement must be a non-negative whole number.");
      return;
    }
    try {
      await apiRequest(`admin/leave-types/${type.id}/`, session, {
        method: "PATCH",
        body: JSON.stringify({ days_per_year: days, is_active: activeDraft[type.id] }),
      });
      setMessage(`${type.name} settings updated.`);
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not update leave type.");
    }
  }

  async function addHoliday(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await apiRequest("admin/holidays/", session, {
        method: "POST",
        body: JSON.stringify({ date: form.get("holidayDate"), name: form.get("holidayName") }),
      });
      formElement.reset();
      setMessage("Holiday saved.");
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this holiday.");
    }
  }

  async function addDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await apiRequest("admin/departments/", session, {
        method: "POST",
        body: JSON.stringify({ name: form.get("departmentName") }),
      });
      formElement.reset();
      setMessage("Department added.");
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not add department.");
    }
  }

  async function allocateBalance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      await apiRequest("admin/balances/", session, {
        method: "POST",
        body: JSON.stringify({
          user_id: Number(form.get("employeeId")),
          leave_type_id: Number(form.get("balanceTypeId")),
          days_remaining: Number(form.get("balanceDays")),
        }),
      });
      setMessage("Leave balance allocation saved.");
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this leave balance.");
    }
  }

  return (
    <>
      <div><p className="text-sm font-medium text-teal-700">ADMINISTRATION</p><h1 className="mt-2 text-3xl font-semibold">Leave settings</h1><p className="mt-2 text-sm text-slate-500">Configure leave types, annual entitlements, holidays and departments.</p></div>
      {(error || message) && <p role={error ? "alert" : "status"} className={`mt-6 rounded-xl p-4 text-sm ${error ? "bg-rose-50 text-rose-700" : "bg-teal-50 text-teal-800"}`}>{error || message}</p>}
      {loading ? <div className="panel mt-7 p-6 text-sm text-slate-500">Loading settings…</div> : (
        <div className="mt-7 grid gap-6 xl:grid-cols-2">
          <section className="panel p-5 sm:p-6">
            <h2 className="font-semibold">Leave types and entitlements</h2>
            <p className="mt-1 text-sm text-slate-500">Set annual working-day entitlements or deactivate a type.</p>
            <div className="mt-5 space-y-3">
              {types.map((type) => <div key={type.id} className="grid items-end gap-3 rounded-xl border border-slate-100 p-3 sm:grid-cols-[1fr_100px_105px_auto]">
                <div><p className="text-sm font-medium">{type.name}</p><p className="mt-1 text-xs text-slate-400">{activeDraft[type.id] ? "Available to employees" : "Inactive"}</p></div>
                <label className="text-xs text-slate-500">Days/year<input aria-label={`${type.name} annual days`} type="number" min="0" step="1" className="field mt-1 px-2 py-2" value={daysDraft[type.id] ?? ""} onChange={(event) => setDaysDraft({ ...daysDraft, [type.id]: event.target.value })} /></label>
                <label className="flex items-center gap-2 pb-2 text-xs text-slate-600"><input type="checkbox" checked={activeDraft[type.id] ?? type.is_active} onChange={(event) => setActiveDraft({ ...activeDraft, [type.id]: event.target.checked })} className="h-4 w-4 accent-teal-600" /> Active</label>
                <button aria-label={`Save ${type.name}`} className="rounded-lg p-2 text-teal-700 hover:bg-teal-50" onClick={() => void updateLeaveType(type)}><Save size={17} /></button>
              </div>)}
              {types.length === 0 && <p className="text-sm text-slate-500">No leave types configured.</p>}
            </div>
            <form onSubmit={createLeaveType} className="mt-5 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-[1fr_120px_auto]">
              <label className="text-xs font-medium text-slate-500">New type<input required name="leaveTypeName" maxLength={50} className="field mt-2 text-sm" placeholder="Personal leave" /></label>
              <label className="text-xs font-medium text-slate-500">Days/year<input required name="daysPerYear" type="number" min="0" step="1" className="field mt-2 text-sm" defaultValue="0" /></label>
              <button className="primary-button self-end"><Plus size={16} /> Add type</button>
            </form>
          </section>

          <div className="space-y-6">
            <section className="panel p-5 sm:p-6">
              <h2 className="font-semibold">Employee leave balances</h2>
              <p className="mt-1 text-sm text-slate-500">Set or adjust the available days for an employee and leave type.</p>
              <form onSubmit={allocateBalance} className="mt-5 grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-medium text-slate-500">Employee<select required name="employeeId" className="field mt-2"><option value="">Select employee</option>{employees.filter((employee) => employee.role !== "admin").map((employee) => <option key={employee.user_id} value={employee.user_id}>{employee.name} · {employee.email}</option>)}</select></label>
                <label className="text-xs font-medium text-slate-500">Leave type<select required name="balanceTypeId" className="field mt-2"><option value="">Select leave type</option>{types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
                <label className="text-xs font-medium text-slate-500">Available days<input required name="balanceDays" type="number" min="0" step="1" defaultValue="0" className="field mt-2" /></label>
                <button className="primary-button self-end"><Save size={16} /> Save balance</button>
              </form>
              <div className="mt-5 max-h-56 divide-y divide-slate-100 overflow-y-auto">{balances.map((balance) => <div key={balance.id} className="flex justify-between gap-4 py-2.5 text-sm"><span>{balance.employee}<span className="ml-2 text-xs text-slate-400">{balance.leave_type}</span></span><span className="font-medium text-slate-600">{balance.days_remaining} days</span></div>)}{balances.length === 0 && <p className="py-3 text-sm text-slate-500">No balances allocated.</p>}</div>
            </section>

            <section className="panel p-5 sm:p-6">
              <div className="flex items-center gap-3"><CalendarDays className="text-teal-600" size={20} /><div><h2 className="font-semibold">Public holidays</h2><p className="mt-1 text-xs text-slate-500">Excluded from working-day calculations.</p></div></div>
              <form onSubmit={addHoliday} className="mt-5 grid gap-3 sm:grid-cols-[140px_1fr_auto]">
                <label className="text-xs font-medium text-slate-500">Date<input required name="holidayDate" type="date" className="field mt-2 px-2" /></label>
                <label className="text-xs font-medium text-slate-500">Holiday name<input required name="holidayName" maxLength={120} className="field mt-2" placeholder="National holiday" /></label>
                <button className="primary-button self-end"><Plus size={16} /> Save</button>
              </form>
              <div className="mt-5 divide-y divide-slate-100">{holidays.slice(0, 8).map((holiday) => <div key={holiday.id} className="flex justify-between gap-4 py-2.5 text-sm"><span>{holiday.name}</span><span className="text-slate-500">{holiday.date}</span></div>)}{holidays.length === 0 && <p className="py-3 text-sm text-slate-500">No holidays configured.</p>}</div>
            </section>

            <section className="panel p-5 sm:p-6">
              <h2 className="font-semibold">Departments</h2>
              <form onSubmit={addDepartment} className="mt-4 flex flex-col gap-3 sm:flex-row">
                <input required name="departmentName" maxLength={100} className="field" placeholder="Department name" aria-label="Department name" />
                <button className="primary-button shrink-0"><Plus size={16} /> Add</button>
              </form>
              <div className="mt-4 flex flex-wrap gap-2">{departments.map((department) => <span key={department.id} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">{department.name}</span>)}{departments.length === 0 && <p className="text-sm text-slate-500">No departments yet.</p>}</div>
            </section>
          </div>
        </div>
      )}
    </>
  );
}

export default function SettingsPage() {
  return <ProtectedPage allowedRoles={["admin"]}><LeaveSettings /></ProtectedPage>;
}
