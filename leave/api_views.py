import csv
from datetime import date

from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.core import signing
from django.db import connection, transaction
from django.db.models import Count, Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from .api_serializers import (
    LeaveBalanceSerializer,
    LeaveBalanceAdminUpdateSerializer,
    DepartmentSerializer,
    EmployeeUpdateSerializer,
    HolidaySerializer,
    LeaveTypeAdminSerializer,
    LeaveRequestCreateSerializer,
    LeaveRequestSerializer,
    LeaveTypeSerializer,
    AdminNotificationCreateSerializer,
    NotificationSerializer,
    ReviewRequestSerializer,
)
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
from .permissions import IsAdministrator, IsManagerOrAdmin
from .working_days import count_working_days


class SupabaseAPIView(APIView):
    def dispatch(self, request, *args, **kwargs):
        if settings.SUPABASE_RLS_ENABLED and connection.vendor == "postgresql":
            with transaction.atomic():
                return super().dispatch(request, *args, **kwargs)
        return super().dispatch(request, *args, **kwargs)


class DjangoAdminLoginThrottle(AnonRateThrottle):
    scope = "django_admin_login"


class DjangoAdminLoginView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [DjangoAdminLoginThrottle]

    def post(self, request):
        username = request.data.get("username")
        password = request.data.get("password")
        if not isinstance(username, str) or not isinstance(password, str) or not username or not password:
            return Response(
                {"detail": "Enter your Django administrator username and password."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = authenticate(request, username=username, password=password)
        if user is None or not user.is_active or not user.is_staff or not user.is_superuser:
            return Response(
                {"detail": "Invalid administrator credentials."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        Profile.objects.get_or_create(user=user, defaults={"role": "admin"})
        token = signing.dumps(
            {"user_id": user.pk},
            salt="leave.django-admin-api",
            compress=True,
        )
        response = Response(
            {
                "token": token,
                "expires_in": settings.DJANGO_ADMIN_API_TOKEN_MAX_AGE,
            }
        )
        response["Cache-Control"] = "no-store"
        return response


class HealthView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({"status": "ok"})


class MeView(SupabaseAPIView):
    def get(self, request):
        profile = Profile.objects.select_related("department").filter(user=request.user).first()
        if profile is None and not request.user.is_superuser:
            return Response(
                {"detail": "This account does not have a Leavewise profile."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(
            {
                "id": request.user.pk,
                "email": request.user.email,
                "name": request.user.get_full_name() or request.user.email or request.user.username,
                "role": "admin" if request.user.is_superuser else profile.role,
                "department": profile.department.name if profile and profile.department else None,
            }
        )


class DashboardView(SupabaseAPIView):
    def get(self, request):
        balances = LeaveBalance.objects.filter(user=request.user).select_related("leave_type")
        requests = (
            LeaveRequest.objects.filter(user=request.user)
            .select_related("leave_type", "user")
            .defer("user__password")
        )
        return Response(
            {
                "balances": LeaveBalanceSerializer(balances, many=True).data,
                "recent_requests": LeaveRequestSerializer(
                    requests.order_by("-created_at")[:5], many=True
                ).data,
                "stats": {
                    "available_days": balances.aggregate(total=Sum("days_remaining"))["total"] or 0,
                    "pending": requests.filter(status="pending").count(),
                    "approved": requests.filter(status="approved").count(),
                    "rejected": requests.filter(status="rejected").count(),
                },
                "upcoming_leave": LeaveRequestSerializer(
                requests.filter(status="approved", start_date__gte=timezone.localdate())
                    .order_by("start_date")[:5],
                    many=True,
                ).data,
            }
        )


class LeaveTypeListView(SupabaseAPIView):
    def get(self, request):
        types = LeaveType.objects.filter(is_active=True).order_by("name")
        return Response(LeaveTypeSerializer(types, many=True).data)


class LeaveRequestListCreateView(SupabaseAPIView):
    def get(self, request):
        requests = (
            LeaveRequest.objects.filter(user=request.user)
            .select_related("leave_type", "user")
            .defer("user__password")
        )
        status_filter = request.query_params.get("status")
        if status_filter in dict(LeaveRequest.STATUS_CHOICES):
            requests = requests.filter(status=status_filter)
        return Response(LeaveRequestSerializer(requests.order_by("-created_at"), many=True).data)

    def post(self, request):
        serializer = LeaveRequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        if values["start_date"] < timezone.localdate():
            return Response(
                {"start_date": "Leave applications cannot start in the past."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        days = count_working_days(values["start_date"], values["end_date"])
        if days < 1:
            return Response(
                {"detail": "The selected dates contain no working days."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        uses_postgres_rls = settings.SUPABASE_RLS_ENABLED and connection.vendor == "postgresql"
        with transaction.atomic():
            if uses_postgres_rls:
                with connection.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT result, created_request_id
                        FROM public.leave_submit_request(%s, %s, %s, %s)
                        """,
                        [
                            values["leave_type"].pk,
                            values["start_date"],
                            values["end_date"],
                            values["reason"],
                        ],
                    )
                    outcome, created_request_id = cursor.fetchone()
                error_responses = {
                    "not_authenticated": (status.HTTP_401_UNAUTHORIZED, "Sign in before applying for leave."),
                    "invalid_request": (status.HTTP_400_BAD_REQUEST, "Provide valid dates and a reason."),
                    "invalid_leave_type": (status.HTTP_400_BAD_REQUEST, "Choose an active leave type."),
                    "no_working_days": (status.HTTP_400_BAD_REQUEST, "The selected dates contain no working days."),
                    "no_balance": (status.HTTP_400_BAD_REQUEST, "No balance is configured for this leave type."),
                    "overlap": (status.HTTP_400_BAD_REQUEST, "These dates overlap a pending or approved request."),
                    "insufficient_balance": (status.HTTP_400_BAD_REQUEST, "There is not enough available leave balance."),
                }
                if outcome == "past_date":
                    return Response(
                        {"start_date": "Leave applications cannot start in the past."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if outcome in error_responses:
                    response_status, detail = error_responses[outcome]
                    return Response({"detail": detail}, status=response_status)
                if outcome != "ok" or created_request_id is None:
                    raise RuntimeError(f"Unexpected result from leave submission function: {outcome}")
                leave_request = get_object_or_404(
                    LeaveRequest.objects.select_related("user", "leave_type")
                    .defer("user__password"),
                    pk=created_request_id,
                )
            else:
                balance = LeaveBalance.objects.select_for_update().filter(
                    user=request.user, leave_type=values["leave_type"]
                ).first()
                if balance is None:
                    return Response(
                        {"detail": "No balance is configured for this leave type."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                overlap = LeaveRequest.objects.filter(
                    user=request.user,
                    status__in=("pending", "approved"),
                    start_date__lte=values["end_date"],
                    end_date__gte=values["start_date"],
                ).exists()
                if overlap:
                    return Response(
                        {"detail": "These dates overlap a pending or approved request."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                pending_days = LeaveRequest.objects.filter(
                    user=request.user,
                    leave_type=values["leave_type"],
                    status="pending",
                ).aggregate(total=Sum("days"))["total"] or 0
                available = balance.days_remaining - pending_days
                if days > available:
                    return Response(
                        {"detail": f"Not enough balance; {available} working days remain."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                leave_request = LeaveRequest.objects.create(
                    user=request.user,
                    leave_type=values["leave_type"],
                    start_date=values["start_date"],
                    end_date=values["end_date"],
                    days=days,
                    reason=values["reason"],
                )
            if not uses_postgres_rls:
                Notification.objects.create(
                    user=request.user,
                    title="Leave request submitted",
                    message=f"Your {values['leave_type'].name} request for {days} working days was submitted.",
                )
                AuditLog.objects.create(
                    actor=request.user,
                    action="leave_request.submitted",
                    target_type="leave_request",
                    target_id=str(leave_request.pk),
                )

        return Response(
            LeaveRequestSerializer(leave_request).data,
            status=status.HTTP_201_CREATED,
        )


class ManagerRequestListView(SupabaseAPIView):
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]

    def get(self, request):
        requests = LeaveRequest.objects.select_related(
            "user", "leave_type", "user__profile"
        ).defer("user__password").filter(status="pending")
        if not Profile.objects.filter(user=request.user, role="admin").exists():
            requests = requests.filter(user__profile__manager=request.user)
        return Response(LeaveRequestSerializer(requests.order_by("created_at"), many=True).data)


class ReviewRequestView(SupabaseAPIView):
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]

    def post(self, request, pk):
        serializer = ReviewRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data

        uses_postgres_rls = settings.SUPABASE_RLS_ENABLED and connection.vendor == "postgresql"
        with transaction.atomic():
            if uses_postgres_rls:
                with connection.cursor() as cursor:
                    cursor.execute(
                        "SELECT public.leave_review_request(%s, %s, %s)",
                        [pk, values["action"], values.get("comment", "")],
                    )
                    outcome = cursor.fetchone()[0]
                error_responses = {
                    "not_found": (status.HTTP_404_NOT_FOUND, "Leave request not found."),
                    "not_pending": (status.HTTP_409_CONFLICT, "This request has already been reviewed."),
                    "invalid_decision": (status.HTTP_400_BAD_REQUEST, "Invalid review decision."),
                    "forbidden": (status.HTTP_403_FORBIDDEN, "You are not assigned to review this request."),
                    "insufficient_balance": (
                        status.HTTP_409_CONFLICT,
                        "The employee no longer has enough leave balance.",
                    ),
                }
                if outcome in error_responses:
                    response_status, detail = error_responses[outcome]
                    return Response(
                        {"detail": detail},
                        status=response_status,
                    )
                if outcome != "ok":
                    raise RuntimeError(f"Unexpected result from leave review function: {outcome}")
                leave_request = get_object_or_404(
                    LeaveRequest.objects.select_related("user", "leave_type")
                    .defer("user__password"),
                    pk=pk,
                )
            else:
                leave_request = get_object_or_404(
                    LeaveRequest.objects.select_for_update().select_related(
                        "user", "leave_type", "user__profile"
                    ).defer("user__password"),
                    pk=pk,
                    status="pending",
                )
                is_admin = Profile.objects.filter(user=request.user, role="admin").exists()
                if not is_admin and not Profile.objects.filter(
                    user=leave_request.user, manager=request.user
                ).exists():
                    return Response(
                        {"detail": "You are not authorized to review this request."},
                        status=status.HTTP_403_FORBIDDEN,
                    )

                if values["action"] == "approve":
                    balance = LeaveBalance.objects.select_for_update().filter(
                        user=leave_request.user, leave_type=leave_request.leave_type
                    ).first()
                    if balance is None or balance.days_remaining < leave_request.days:
                        return Response(
                            {"detail": "The employee no longer has enough leave balance."},
                            status=status.HTTP_409_CONFLICT,
                        )
                    balance.days_remaining -= leave_request.days
                    balance.save(update_fields=["days_remaining"])
                    leave_request.status = "approved"
                else:
                    leave_request.status = "rejected"

                leave_request.manager_comment = values.get("comment", "")
                leave_request.reviewed_by = request.user
                leave_request.reviewed_at = timezone.now()
                leave_request.save(
                    update_fields=[
                        "status",
                        "manager_comment",
                        "reviewed_by",
                        "reviewed_at",
                        "updated_at",
                    ]
                )

            if not uses_postgres_rls:
                Notification.objects.create(
                    user=leave_request.user,
                    title=f"Leave request {leave_request.status}",
                    message=(
                        f"Your {leave_request.leave_type.name} request was "
                        f"{leave_request.status}."
                    ),
                )
                AuditLog.objects.create(
                    actor=request.user,
                    action=f"leave_request.{leave_request.status}",
                    target_type="leave_request",
                    target_id=str(leave_request.pk),
                    details={"comment": leave_request.manager_comment},
                )

        return Response(LeaveRequestSerializer(leave_request).data)


class NotificationListView(SupabaseAPIView):
    def get(self, request):
        notifications = Notification.objects.filter(user=request.user)[:50]
        return Response(NotificationSerializer(notifications, many=True).data)


class MarkNotificationReadView(SupabaseAPIView):
    def post(self, request, pk):
        notification = get_object_or_404(Notification, pk=pk, user=request.user)
        if notification.read_at is None:
            notification.read_at = timezone.now()
            notification.save(update_fields=["read_at"])
        return Response(NotificationSerializer(notification).data)


class AdminSummaryView(SupabaseAPIView):
    permission_classes = [IsAuthenticated, IsAdministrator]

    def get(self, request):
        return Response(
            {
                "employees": Profile.objects.filter(
                    role="employee", user__is_active=True
                ).count(),
                "managers": Profile.objects.filter(
                    role="manager", user__is_active=True
                ).count(),
                "requests": LeaveRequest.objects.count(),
                "pending": LeaveRequest.objects.filter(status="pending").count(),
                "approved": LeaveRequest.objects.filter(status="approved").count(),
                "rejected": LeaveRequest.objects.filter(status="rejected").count(),
                "leave_types": LeaveType.objects.count(),
                "departments": Department.objects.count(),
                "holidays": Holiday.objects.count(),
                "notifications": Notification.objects.count(),
                "request_status": list(
                    LeaveRequest.objects.values("status").annotate(count=Count("id"))
                ),
            }
        )


class AdminNotificationListCreateView(SupabaseAPIView):
    permission_classes = [IsAuthenticated, IsAdministrator]

    def get(self, request):
        notifications = Notification.objects.select_related("user").defer(
            "user__password"
        ).order_by("-created_at")[:100]
        return Response(
            [
                {
                    **NotificationSerializer(notification).data,
                    "user_id": notification.user_id,
                    "recipient": notification.user.get_full_name() or notification.user.email,
                    "email": notification.user.email,
                }
                for notification in notifications
            ]
        )

    def post(self, request):
        serializer = AdminNotificationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        notification = Notification.objects.create(**serializer.validated_data)
        AuditLog.objects.create(
            actor=request.user,
            action="notification.created",
            target_type="notification",
            target_id=str(notification.pk),
            details={"user_id": notification.user_id, "title": notification.title},
        )
        return Response(
            {
                **NotificationSerializer(notification).data,
                "user_id": notification.user_id,
                "recipient": notification.user.get_full_name() or notification.user.email,
                "email": notification.user.email,
            },
            status=status.HTTP_201_CREATED,
        )


class AdminAuditLogListView(SupabaseAPIView):
    permission_classes = [IsAuthenticated, IsAdministrator]

    def get(self, request):
        entries = AuditLog.objects.select_related("actor").defer(
            "actor__password"
        ).order_by("-created_at")[:100]
        return Response(
            [
                {
                    "id": entry.pk,
                    "actor": (
                        entry.actor.get_full_name() or entry.actor.email or entry.actor.username
                        if entry.actor
                        else "System"
                    ),
                    "action": entry.action,
                    "target_type": entry.target_type,
                    "target_id": entry.target_id,
                    "details": entry.details,
                    "created_at": entry.created_at,
                }
                for entry in entries
            ]
        )


class AdminEmployeeListView(SupabaseAPIView):
    permission_classes = [IsAuthenticated, IsAdministrator]

    def get(self, request):
        profiles = Profile.objects.select_related(
            "user", "manager", "department"
        ).defer("user__password", "manager__password").order_by("user__last_name", "user__first_name")
        return Response(
            [
                {
                    "id": profile.pk,
                    "user_id": profile.user_id,
                    "name": profile.user.get_full_name() or profile.user.email,
                    "email": profile.user.email,
                    "position": profile.position,
                    "role": profile.role,
                    "department_id": profile.department_id,
                    "department": profile.department.name if profile.department else None,
                    "manager_id": profile.manager_id,
                    "manager_name": (
                        profile.manager.get_full_name() or profile.manager.email
                        if profile.manager
                        else None
                    ),
                    "is_active": profile.user.is_active,
                }
                for profile in profiles
            ]
        )


class AdminEmployeeDetailView(SupabaseAPIView):
    permission_classes = [IsAuthenticated, IsAdministrator]

    def patch(self, request, pk):
        profile = get_object_or_404(
            Profile.objects.select_related("user", "manager", "department")
            .defer("user__password", "manager__password"),
            pk=pk,
        )
        serializer = EmployeeUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        changes = serializer.validated_data
        if changes.get("manager") and changes["manager"].pk == profile.user_id:
            return Response(
                {"manager_id": "An employee cannot be assigned to themselves."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        next_role = changes.get("role", profile.role)
        next_active = changes.get("is_active", profile.user.is_active)
        if profile.user_id == request.user.pk and (next_role != "admin" or not next_active):
            return Response(
                {"detail": "You cannot remove your own administrator access."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if (
            profile.role == "admin"
            and (next_role != "admin" or not next_active)
            and Profile.objects.filter(role="admin", user__is_active=True).count() <= 1
        ):
            return Response(
                {"detail": "At least one active administrator must remain."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        changed_profile_fields = []
        if "role" in changes:
            profile.role = changes["role"]
            changed_profile_fields.append("role")
        if "manager" in changes:
            profile.manager = changes["manager"]
            changed_profile_fields.append("manager")
        if "department" in changes:
            profile.department = changes["department"]
            changed_profile_fields.append("department")
        if changed_profile_fields:
            profile.save(update_fields=changed_profile_fields)
        if "is_active" in changes and profile.user.is_active != changes["is_active"]:
            profile.user.is_active = changes["is_active"]
            profile.user.save(update_fields=["is_active"])

        AuditLog.objects.create(
            actor=request.user,
            action="employee.updated",
            target_type="profile",
            target_id=str(profile.pk),
            details={key: str(value) for key, value in changes.items()},
        )
        return Response({"id": profile.pk, "role": profile.role, "is_active": profile.user.is_active})


class AdminLeaveTypeListView(SupabaseAPIView):
    permission_classes = [IsAuthenticated, IsAdministrator]

    def get(self, request):
        leave_types = LeaveType.objects.order_by("name")
        return Response(LeaveTypeAdminSerializer(leave_types, many=True).data)

    def post(self, request):
        serializer = LeaveTypeAdminSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        leave_type = serializer.save()
        AuditLog.objects.create(
            actor=request.user,
            action="leave_type.created",
            target_type="leave_type",
            target_id=str(leave_type.pk),
        )
        return Response(
            LeaveTypeAdminSerializer(leave_type).data,
            status=status.HTTP_201_CREATED,
        )


class AdminLeaveTypeDetailView(SupabaseAPIView):
    permission_classes = [IsAuthenticated, IsAdministrator]

    def patch(self, request, pk):
        leave_type = get_object_or_404(LeaveType, pk=pk)
        serializer = LeaveTypeAdminSerializer(leave_type, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        leave_type = serializer.save()
        AuditLog.objects.create(
            actor=request.user,
            action="leave_type.updated",
            target_type="leave_type",
            target_id=str(leave_type.pk),
        )
        return Response(LeaveTypeAdminSerializer(leave_type).data)


class AdminDepartmentListView(SupabaseAPIView):
    permission_classes = [IsAuthenticated, IsAdministrator]

    def get(self, request):
        return Response(DepartmentSerializer(Department.objects.order_by("name"), many=True).data)

    def post(self, request):
        serializer = DepartmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        department = serializer.save()
        return Response(DepartmentSerializer(department).data, status=status.HTTP_201_CREATED)


class AdminHolidayListView(SupabaseAPIView):
    permission_classes = [IsAuthenticated, IsAdministrator]

    def get(self, request):
        holidays = Holiday.objects.order_by("date")
        return Response(HolidaySerializer(holidays, many=True).data)

    def post(self, request):
        serializer = HolidaySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        holiday, _ = Holiday.objects.update_or_create(
            date=serializer.validated_data["date"],
            defaults={"name": serializer.validated_data["name"]},
        )
        return Response(HolidaySerializer(holiday).data, status=status.HTTP_200_OK)


class AdminLeaveBalanceListView(SupabaseAPIView):
    permission_classes = [IsAuthenticated, IsAdministrator]

    def get(self, request):
        balances = LeaveBalance.objects.select_related(
            "user", "leave_type"
        ).defer("user__password").order_by("user__last_name", "leave_type__name")
        return Response(
            [
                {
                    "id": balance.pk,
                    "user_id": balance.user_id,
                    "employee": balance.user.get_full_name() or balance.user.email,
                    "leave_type_id": balance.leave_type_id,
                    "leave_type": balance.leave_type.name,
                    "days_remaining": balance.days_remaining,
                }
                for balance in balances
            ]
        )

    def post(self, request):
        serializer = LeaveBalanceAdminUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        balance, created = LeaveBalance.objects.update_or_create(
            user=values["user"],
            leave_type=values["leave_type"],
            defaults={"days_remaining": values["days_remaining"]},
        )
        AuditLog.objects.create(
            actor=request.user,
            action="leave_balance.allocated",
            target_type="leave_balance",
            target_id=str(balance.pk),
            details={"days_remaining": balance.days_remaining},
        )
        return Response(
            {
                "id": balance.pk,
                "user_id": balance.user_id,
                "leave_type_id": balance.leave_type_id,
                "days_remaining": balance.days_remaining,
                "created": created,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class LeaveReportCSVView(SupabaseAPIView):
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]

    @staticmethod
    def _safe_cell(value):
        text = str(value or "")
        if text.lstrip().startswith(("=", "+", "-", "@")):
            return f"'{text}"
        return text

    def get(self, request):
        requests = LeaveRequest.objects.select_related(
            "user", "leave_type", "user__profile"
        ).defer("user__password")
        if not Profile.objects.filter(user=request.user, role="admin").exists():
            requests = requests.filter(user__profile__manager=request.user)

        for param, field in (("from", "start_date__gte"), ("to", "end_date__lte")):
            value = request.query_params.get(param)
            if value:
                try:
                    requests = requests.filter(**{field: date.fromisoformat(value)})
                except ValueError:
                    return Response(
                        {param: "Use a valid YYYY-MM-DD date."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

        requested_status = request.query_params.get("status")
        if requested_status:
            if requested_status not in dict(LeaveRequest.STATUS_CHOICES):
                return Response(
                    {"status": "Choose a valid leave request status."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            requests = requests.filter(status=requested_status)

        response = HttpResponse(content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="leave-report.csv"'
        writer = csv.writer(response)
        writer.writerow(
            ("Employee", "Email", "Leave type", "Start date", "End date", "Working days", "Status", "Reason", "Manager note")
        )
        for leave_request in requests.order_by("-created_at"):
            writer.writerow(
                [
                    self._safe_cell(leave_request.user.get_full_name()),
                    self._safe_cell(leave_request.user.email),
                    self._safe_cell(leave_request.leave_type.name),
                    leave_request.start_date,
                    leave_request.end_date,
                    leave_request.days,
                    leave_request.status,
                    self._safe_cell(leave_request.reason),
                    self._safe_cell(leave_request.manager_comment),
                ]
            )
        return response
