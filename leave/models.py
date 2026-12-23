from django.db import models
from django.contrib.auth.models import User
from django.db.models import Q


class Department(models.Model):
    name = models.CharField(max_length=100, unique=True)

    def __str__(self):
        return self.name


class Profile(models.Model):
    ROLE_CHOICES = [('employee', 'Employee'), ('manager', 'Manager'), ('admin', 'Administrator')]
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default='employee')
    manager = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True,
                                related_name='team_members')
    department = models.ForeignKey(Department, on_delete=models.SET_NULL, null=True, blank=True)
    supabase_user_id = models.UUIDField(unique=True, null=True, blank=True, default=None)
    position = models.CharField(max_length=120, blank=True, default="")

    def __str__(self):
        return f"{self.user.username} ({self.role})"


class LeaveType(models.Model):
    name = models.CharField(max_length=50, unique=True)
    days_per_year = models.PositiveIntegerField(default=21)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.name


class LeaveBalance(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    leave_type = models.ForeignKey(LeaveType, on_delete=models.CASCADE)
    days_remaining = models.PositiveIntegerField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=("user", "leave_type"), name="unique_user_leave_balance"),
        ]

    def __str__(self):
        return f"{self.user.username} - {self.leave_type.name}: {self.days_remaining}"


class LeaveRequest(models.Model):
    STATUS_CHOICES = [('pending', 'Pending'), ('approved', 'Approved'),
                      ('rejected', 'Rejected'), ('cancelled', 'Cancelled')]
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    leave_type = models.ForeignKey(LeaveType, on_delete=models.CASCADE)
    start_date = models.DateField()
    end_date = models.DateField()
    days = models.PositiveIntegerField()
    reason = models.TextField()
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='pending')
    manager_comment = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_leave_requests",
    )

    class Meta:
        indexes = [
            models.Index(fields=("user", "status", "start_date")),
            models.Index(fields=("status", "created_at")),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(end_date__gte=models.F("start_date")), name="leave_end_after_start"),
            models.CheckConstraint(condition=Q(days__gt=0), name="leave_days_positive"),
        ]

    def __str__(self):
        return f"{self.user.username}: {self.start_date} to {self.end_date} ({self.status})"


class Holiday(models.Model):
    date = models.DateField(unique=True)
    name = models.CharField(max_length=120)

    class Meta:
        ordering = ("date",)

    def __str__(self):
        return f"{self.date}: {self.name}"


class Notification(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=160)
    message = models.TextField()
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [models.Index(fields=("user", "read_at", "created_at"))]


class AuditLog(models.Model):
    actor = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="leave_audit_events",
    )
    action = models.CharField(max_length=80)
    target_type = models.CharField(max_length=80)
    target_id = models.CharField(max_length=80)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [models.Index(fields=("target_type", "target_id", "created_at"))]