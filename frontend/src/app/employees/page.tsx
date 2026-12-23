"use client";

import { Save, UsersRound } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";

import { useAuth } from "@/components/auth-provider";
import { ProtectedPage } from "@/components/protected-page";
import { apiRequest } from "@/lib/api";

type Employee = {
  id: number;
  user_id: number;
  name: string;
  email: string;
  position: string;
  role: "employee" | "manager" | "admin";
  department_id: number | null;
  department: string | null;
  manager_id: number | null;
  manager_name: string | null;
  is_active: boolean;
};

type Department = { id: number; name: string };

function EmployeeDirectory() {
  const { session } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [drafts, setDrafts] = useState<Record<number, { role: Employee["role"]; manager_id: string; department_id: string; is_active: boolean }>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError("");
    try {
      const [people, teams] = await Promise.all([
        apiRequest<Employee[]>("admin/employees/", session),
        apiRequest<Department[]>("admin/departments/", session),
      ]);
      setEmployees(people);
      setDepartments(teams);
      setDrafts(Object.fromEntries(people.map((person) => [person.id, {
        role: person.role,
        manager_id: person.manager_id?.toString() ?? "",
        department_id: person.department_id?.toString() ?? "",
        is_active: person.is_active,
      }])));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load employees.");
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => { void load(); }, [load]);

  function updateDraft(id: number, patch: Partial<(typeof drafts)[number]>) {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }

  async function save(event: FormEvent<HTMLFormElement>, employee: Employee) {
    event.preventDefault();
    const draft = drafts[employee.id];
    if (!draft) return;
    setSavingId(employee.id);
    setError("");
    setMessage("");
    try {
      await apiRequest(`admin/employees/${employee.id}/`, session, {
        method: "PATCH",
        body: JSON.stringify({
          role: draft.role,
          manager_id: draft.manager_id ? Number(draft.manager_id) : null,
          department_id: draft.department_id ? Number(draft.department_id) : null,
          is_active: draft.is_active,
        }),
      });
      setMessage(`${employee.name}'s profile was updated.`);
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save this employee.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <>
      <div className="flex items-end justify-between"><div><p className="text-sm font-medium text-teal-700">ORGANIZATION</p><h1 className="mt-2 text-3xl font-semibold">Employees</h1><p className="mt-2 text-sm text-slate-500">Manage roles, team assignments and access status.</p></div><UsersRound className="hidden text-teal-600 sm:block" size={25} /></div>
      {(error || message) && <p role={error ? "alert" : "status"} className={`mt-6 rounded-xl p-4 text-sm ${error ? "bg-rose-50 text-rose-700" : "bg-teal-50 text-teal-800"}`}>{error || message}</p>}
      <div className="mt-7 space-y-4">
        {loading ? <div className="panel p-6 text-sm text-slate-500">Loading employees…</div> : employees.length === 0 ? <div className="panel p-10 text-center text-sm text-slate-500">No employee profiles are registered yet.</div> : employees.map((employee) => {
          const draft = drafts[employee.id];
          if (!draft) return null;
          return (
            <form key={employee.id} onSubmit={(event) => void save(event, employee)} className="panel p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="font-semibold">{employee.name}</h2><p className="mt-1 text-sm text-slate-500">{employee.email}</p><p className="mt-1 text-sm text-slate-500">Position: {employee.position || "Not provided"}</p></div><span className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${draft.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{draft.is_active ? "Active" : "Deactivated"}</span></div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">Role<select className="field mt-2 text-sm font-normal normal-case" value={draft.role} onChange={(event) => updateDraft(employee.id, { role: event.target.value as Employee["role"] })}><option value="employee">Employee</option><option value="manager">Manager</option><option value="admin">Administrator</option></select></label>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">Manager<select className="field mt-2 text-sm font-normal normal-case" value={draft.manager_id} onChange={(event) => updateDraft(employee.id, { manager_id: event.target.value })}><option value="">No manager assigned</option>{employees.filter((item) => item.role === "manager" && item.user_id !== employee.user_id).map((manager) => <option key={manager.user_id} value={manager.user_id}>{manager.name}</option>)}</select></label>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">Department<select className="field mt-2 text-sm font-normal normal-case" value={draft.department_id} onChange={(event) => updateDraft(employee.id, { department_id: event.target.value })}><option value="">No department</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
                <label className="flex items-center gap-3 self-end rounded-xl border border-slate-200 px-3 py-3 text-sm font-medium"><input type="checkbox" checked={draft.is_active} onChange={(event) => updateDraft(employee.id, { is_active: event.target.checked })} className="h-4 w-4 accent-teal-600" /> Account active</label>
              </div>
              <div className="mt-4 flex justify-end"><button className="primary-button" disabled={savingId === employee.id}><Save size={16} />{savingId === employee.id ? "Saving…" : "Save changes"}</button></div>
            </form>
          );
        })}
      </div>
    </>
  );
}

export default function EmployeesPage() {
  return <ProtectedPage allowedRoles={["admin"]}><EmployeeDirectory /></ProtectedPage>;
}
