export type UserProfile = {
  id: number;
  email: string;
  name: string;
  role: "employee" | "manager" | "admin";
  department: string | null;
};

export type LeaveType = {
  id: number;
  name: string;
  days_per_year: number;
};

export type LeaveBalance = {
  id: number;
  leave_type: LeaveType;
  days_remaining: number;
};

export type LeaveRequest = {
  id: number;
  employee_name: string;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  days: number;
  reason: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  manager_comment: string;
  created_at: string;
  reviewed_at: string | null;
};

export type DashboardData = {
  balances: LeaveBalance[];
  recent_requests: LeaveRequest[];
  upcoming_leave: LeaveRequest[];
  stats: {
    available_days: number;
    pending: number;
    approved: number;
    rejected: number;
  };
};
