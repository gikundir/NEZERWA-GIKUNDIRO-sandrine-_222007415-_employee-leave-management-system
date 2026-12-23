from django.contrib import admin
from django.conf import settings
from .models import (
    AuditLog,
    Department,
    Holiday,
    LeaveBalance,
    LeaveRequest,
    LeaveType,
    Notification,
    Profile,
)

admin.site.site_header = "Leavewise administration"
admin.site.site_title = "Leavewise admin"
admin.site.index_title = "Administration control center"
admin.site.site_url = settings.LEAVEWISE_SITE_URL


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "role", "manager", "department", "supabase_user_id")
    list_filter = ("role", "department")
    search_fields = ("user__username", "user__email", "user__first_name", "user__last_name")


@admin.register(LeaveType)
class LeaveTypeAdmin(admin.ModelAdmin):
    list_display = ("name", "days_per_year", "is_active")
    list_filter = ("is_active",)


@admin.register(LeaveBalance)
class LeaveBalanceAdmin(admin.ModelAdmin):
    list_display = ("user", "leave_type", "days_remaining")
    list_filter = ("leave_type",)
    search_fields = ("user__username", "user__email")


@admin.register(LeaveRequest)
class LeaveRequestAdmin(admin.ModelAdmin):
    list_display = ("user", "leave_type", "start_date", "end_date", "days", "status", "created_at")
    list_filter = ("status", "leave_type")
    search_fields = ("user__username", "user__email", "reason")
    readonly_fields = ("created_at", "updated_at", "reviewed_at")


admin.site.register((Department, Holiday, Notification, AuditLog))
