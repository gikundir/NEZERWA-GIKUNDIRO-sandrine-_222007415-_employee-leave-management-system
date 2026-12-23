from django.urls import path

from . import api_views

urlpatterns = [
    path("health/", api_views.HealthView.as_view(), name="api_health"),
    path("admin/login/", api_views.DjangoAdminLoginView.as_view(), name="api_django_admin_login"),
    path("me/", api_views.MeView.as_view(), name="api_me"),
    path("dashboard/", api_views.DashboardView.as_view(), name="api_dashboard"),
    path("leave-types/", api_views.LeaveTypeListView.as_view(), name="api_leave_types"),
    path("requests/", api_views.LeaveRequestListCreateView.as_view(), name="api_requests"),
    path("manager/requests/", api_views.ManagerRequestListView.as_view(), name="api_manager_requests"),
    path(
        "manager/requests/<int:pk>/review/",
        api_views.ReviewRequestView.as_view(),
        name="api_review_request",
    ),
    path("notifications/", api_views.NotificationListView.as_view(), name="api_notifications"),
    path(
        "notifications/<int:pk>/read/",
        api_views.MarkNotificationReadView.as_view(),
        name="api_notification_read",
    ),
    path("admin/summary/", api_views.AdminSummaryView.as_view(), name="api_admin_summary"),
    path(
        "admin/notifications/",
        api_views.AdminNotificationListCreateView.as_view(),
        name="api_admin_notifications",
    ),
    path(
        "admin/audit-logs/",
        api_views.AdminAuditLogListView.as_view(),
        name="api_admin_audit_logs",
    ),
    path("admin/employees/", api_views.AdminEmployeeListView.as_view(), name="api_admin_employees"),
    path(
        "admin/employees/<int:pk>/",
        api_views.AdminEmployeeDetailView.as_view(),
        name="api_admin_employee_detail",
    ),
    path("admin/leave-types/", api_views.AdminLeaveTypeListView.as_view(), name="api_admin_leave_types"),
    path(
        "admin/leave-types/<int:pk>/",
        api_views.AdminLeaveTypeDetailView.as_view(),
        name="api_admin_leave_type_detail",
    ),
    path("admin/departments/", api_views.AdminDepartmentListView.as_view(), name="api_admin_departments"),
    path("admin/holidays/", api_views.AdminHolidayListView.as_view(), name="api_admin_holidays"),
    path("admin/balances/", api_views.AdminLeaveBalanceListView.as_view(), name="api_admin_balances"),
    path("reports/leave.csv", api_views.LeaveReportCSVView.as_view(), name="api_leave_report_csv"),
]
