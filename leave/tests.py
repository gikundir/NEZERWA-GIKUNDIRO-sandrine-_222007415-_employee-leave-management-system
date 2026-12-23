from datetime import timedelta

import jwt
from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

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
from .working_days import count_working_days


class LeaveApiTests(TestCase):
    def setUp(self):
        self.employee = User.objects.create_user(username="employee", email="employee@example.com")
        self.profile = Profile.objects.create(user=self.employee)
        self.leave_type, _ = LeaveType.objects.get_or_create(
            name="Annual Leave",
            defaults={"days_per_year": 20},
        )
        self.leave_type.days_per_year = 20
        self.leave_type.save(update_fields=["days_per_year"])
        self.balance = LeaveBalance.objects.create(
            user=self.employee,
            leave_type=self.leave_type,
            days_remaining=10,
        )
        self.client = APIClient()
        self.client.force_authenticate(self.employee)

    @staticmethod
    def next_monday():
        today = timezone.localdate()
        days_until_monday = (7 - today.weekday()) % 7 or 7
        return today + timedelta(days=days_until_monday)

    def test_working_day_count_excludes_weekends_and_configured_holidays(self):
        monday = self.next_monday()
        wednesday = monday + timedelta(days=2)
        Holiday.objects.create(date=wednesday, name="Test holiday")

        self.assertEqual(count_working_days(monday, monday + timedelta(days=4)), 4)
        self.assertEqual(count_working_days(monday + timedelta(days=5), monday + timedelta(days=6)), 0)

    def test_request_uses_working_days_and_creates_notification(self):
        monday = self.next_monday()
        Holiday.objects.create(date=monday + timedelta(days=2), name="Test holiday")

        response = self.client.post(
            "/api/requests/",
            {
                "leave_type": self.leave_type.pk,
                "start_date": monday.isoformat(),
                "end_date": (monday + timedelta(days=4)).isoformat(),
                "reason": "Family time",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["days"], 4)
        self.assertEqual(LeaveRequest.objects.get().status, "pending")
        self.assertEqual(self.employee.notifications.count(), 1)

    def test_pending_requests_reserve_balance_and_overlapping_dates_are_rejected(self):
        monday = self.next_monday()
        self.balance.days_remaining = 4
        self.balance.save(update_fields=["days_remaining"])
        LeaveRequest.objects.create(
            user=self.employee,
            leave_type=self.leave_type,
            start_date=monday,
            end_date=monday + timedelta(days=2),
            days=3,
            reason="Existing request",
        )

        over_balance = self.client.post(
            "/api/requests/",
            {
                "leave_type": self.leave_type.pk,
                "start_date": (monday + timedelta(days=3)).isoformat(),
                "end_date": (monday + timedelta(days=4)).isoformat(),
                "reason": "Another request",
            },
            format="json",
        )
        self.assertEqual(over_balance.status_code, 400)
        self.assertIn("Not enough balance", over_balance.data["detail"])

        overlap = self.client.post(
            "/api/requests/",
            {
                "leave_type": self.leave_type.pk,
                "start_date": (monday + timedelta(days=1)).isoformat(),
                "end_date": (monday + timedelta(days=1)).isoformat(),
                "reason": "Conflicting request",
            },
            format="json",
        )
        self.assertEqual(overlap.status_code, 400)
        self.assertIn("overlap", overlap.data["detail"])

    def test_past_dates_are_rejected(self):
        yesterday = timezone.localdate() - timedelta(days=1)
        response = self.client.post(
            "/api/requests/",
            {
                "leave_type": self.leave_type.pk,
                "start_date": yesterday.isoformat(),
                "end_date": yesterday.isoformat(),
                "reason": "Past request",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("start_date", response.data)

    def test_manager_approval_deducts_balance_and_records_reviewer(self):
        manager = User.objects.create_user(username="manager")
        Profile.objects.create(user=manager, role="manager")
        self.profile.manager = manager
        self.profile.save(update_fields=["manager"])
        leave_request = LeaveRequest.objects.create(
            user=self.employee,
            leave_type=self.leave_type,
            start_date=self.next_monday(),
            end_date=self.next_monday() + timedelta(days=1),
            days=2,
            reason="Family time",
        )
        self.client.force_authenticate(manager)

        response = self.client.post(
            f"/api/manager/requests/{leave_request.pk}/review/",
            {"action": "approve", "comment": "Approved"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.balance.refresh_from_db()
        leave_request.refresh_from_db()
        self.assertEqual(self.balance.days_remaining, 8)
        self.assertEqual(leave_request.status, "approved")
        self.assertEqual(leave_request.reviewed_by, manager)

    def test_manager_cannot_review_an_unassigned_employee(self):
        manager = User.objects.create_user(username="other-manager")
        Profile.objects.create(user=manager, role="manager")
        leave_request = LeaveRequest.objects.create(
            user=self.employee,
            leave_type=self.leave_type,
            start_date=self.next_monday(),
            end_date=self.next_monday(),
            days=1,
            reason="Family time",
        )
        self.client.force_authenticate(manager)

        response = self.client.post(
            f"/api/manager/requests/{leave_request.pk}/review/",
            {"action": "approve"},
            format="json",
        )

        self.assertEqual(response.status_code, 403)
        leave_request.refresh_from_db()
        self.balance.refresh_from_db()
        self.assertEqual(leave_request.status, "pending")
        self.assertEqual(self.balance.days_remaining, 10)

    def test_approval_with_insufficient_balance_keeps_request_pending(self):
        manager = User.objects.create_user(username="low-balance-manager")
        Profile.objects.create(user=manager, role="manager")
        self.profile.manager = manager
        self.profile.save(update_fields=["manager"])
        self.balance.days_remaining = 1
        self.balance.save(update_fields=["days_remaining"])
        leave_request = LeaveRequest.objects.create(
            user=self.employee,
            leave_type=self.leave_type,
            start_date=self.next_monday(),
            end_date=self.next_monday() + timedelta(days=1),
            days=2,
            reason="Family time",
        )
        self.client.force_authenticate(manager)

        response = self.client.post(
            f"/api/manager/requests/{leave_request.pk}/review/",
            {"action": "approve"},
            format="json",
        )

        self.assertEqual(response.status_code, 409)
        leave_request.refresh_from_db()
        self.balance.refresh_from_db()
        self.assertEqual(leave_request.status, "pending")
        self.assertEqual(self.balance.days_remaining, 1)

    def test_only_administrators_can_change_employee_access(self):
        manager = User.objects.create_user(username="assigned-manager")
        Profile.objects.create(user=manager, role="manager")
        admin = User.objects.create_user(username="administrator")
        Profile.objects.create(user=admin, role="admin")
        department = Department.objects.create(name="People")
        self.client.force_authenticate(admin)

        response = self.client.patch(
            f"/api/admin/employees/{self.profile.pk}/",
            {
                "manager_id": manager.pk,
                "department_id": department.pk,
                "role": "manager",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.role, "manager")
        self.assertEqual(self.profile.manager, manager)
        self.assertEqual(self.profile.department, department)

        self.client.force_authenticate(self.employee)
        denied = self.client.patch(
            f"/api/admin/employees/{self.profile.pk}/",
            {"role": "admin"},
            format="json",
        )
        self.assertEqual(denied.status_code, 403)

    def test_admin_employee_directory_includes_position(self):
        self.profile.position = "HR Officer"
        self.profile.save(update_fields=["position"])
        admin = User.objects.create_user(username="directory-admin")
        Profile.objects.create(user=admin, role="admin")
        self.client.force_authenticate(admin)

        response = self.client.get("/api/admin/employees/")

        self.assertEqual(response.status_code, 200)
        employee = next(row for row in response.data if row["user_id"] == self.employee.pk)
        self.assertEqual(employee["position"], "HR Officer")

    def test_manager_csv_report_is_limited_to_assigned_team_and_safe_for_spreadsheets(self):
        manager = User.objects.create_user(username="report-manager")
        Profile.objects.create(user=manager, role="manager")
        self.profile.manager = manager
        self.profile.save(update_fields=["manager"])
        LeaveRequest.objects.create(
            user=self.employee,
            leave_type=self.leave_type,
            start_date=self.next_monday(),
            end_date=self.next_monday(),
            days=1,
            reason="=1+1",
        )
        outsider = User.objects.create_user(username="outside")
        Profile.objects.create(user=outsider)
        LeaveRequest.objects.create(
            user=outsider,
            leave_type=self.leave_type,
            start_date=self.next_monday(),
            end_date=self.next_monday(),
            days=1,
            reason="Private record",
        )
        self.client.force_authenticate(manager)

        response = self.client.get("/api/reports/leave.csv")

        self.assertEqual(response.status_code, 200)
        self.assertIn("'=1+1", response.content.decode())
        self.assertNotIn("Private record", response.content.decode())


@override_settings(
    STORAGES={
        "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
        "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
    }
)
class DjangoAdminDashboardTests(TestCase):
    def setUp(self):
        admin_user = User.objects.create_superuser(
            username="site-admin",
            email="admin@example.com",
            password="test-password",
        )
        self.client.force_login(admin_user)

    def test_admin_index_shows_leavewise_and_provider_shortcuts(self):
        response = self.client.get("/admin/")

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "View Leavewise site")
        self.assertContains(response, "https://employee-leave-rw.vercel.app/admin-tools")
        self.assertContains(response, "https://supabase.com/dashboard/project/ammclecuztfcpsvjiqaa/database/settings")
        self.assertContains(response, "https://vercel.com/employee-leave/nezerwa-gikundiro-sandrine-222007415-employee-leave-management-system/settings/domains")
        self.assertContains(response, "https://dashboard.render.com/web/srv-dchd0cegekts73evrq1g")
        self.assertContains(response, "https://github.com/gikundir/NEZERWA-GIKUNDIRO-sandrine-_222007415-_employee-leave-management-system/settings/secrets/actions")


class DjangoAdminWebsiteAuthTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser(
            username="website-admin",
            email="admin@example.com",
            password="secure-test-password",
        )
        self.client = APIClient()

    def admin_token(self):
        response = self.client.post(
            "/api/admin/login/",
            {"username": "website-admin", "password": "secure-test-password"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        return response.data["token"]

    def test_django_superuser_can_sign_in_to_site_api(self):
        token = self.admin_token()

        response = self.client.get(
            "/api/me/",
            HTTP_AUTHORIZATION=f"Django-Admin {token}",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["role"], "admin")
        self.assertEqual(Profile.objects.get(user=self.admin).role, "admin")
        self.assertEqual(
            self.client.get(
                "/api/admin/summary/",
                HTTP_AUTHORIZATION=f"Django-Admin {token}",
            ).status_code,
            200,
        )

    def test_non_superuser_cannot_use_django_admin_site_login(self):
        User.objects.create_user(
            username="regular-user",
            password="secure-test-password",
            is_staff=True,
        )

        response = self.client.post(
            "/api/admin/login/",
            {"username": "regular-user", "password": "secure-test-password"},
            format="json",
        )

        self.assertEqual(response.status_code, 401)

    def test_admin_can_send_a_notification_and_view_audit_history(self):
        recipient = User.objects.create_user(
            username="notification-recipient",
            email="recipient@example.com",
        )
        token = self.admin_token()
        authorization = {"HTTP_AUTHORIZATION": f"Django-Admin {token}"}

        created = self.client.post(
            "/api/admin/notifications/",
            {"user_id": recipient.pk, "title": "Welcome", "message": "Welcome to Leavewise."},
            format="json",
            **authorization,
        )
        history = self.client.get("/api/admin/audit-logs/", **authorization)

        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.data["recipient"], "recipient@example.com")
        self.assertEqual(Notification.objects.count(), 1)
        self.assertEqual(AuditLog.objects.get().action, "notification.created")
        self.assertEqual(history.status_code, 200)
        self.assertEqual(history.data[0]["action"], "notification.created")


@override_settings(
    SUPABASE_URL="https://leave-test.supabase.co",
    SUPABASE_JWT_SECRET="test-signing-secret-long-enough-for-hs256",
)
class SupabaseAuthenticationTests(TestCase):
    def test_signed_supabase_token_creates_employee_not_privileged_user(self):
        subject = "4f1d8d85-d6f5-4ef9-b532-4d74fd28422f"
        token = jwt.encode(
            {
                "sub": subject,
                "iss": "https://leave-test.supabase.co/auth/v1",
                "aud": "authenticated",
                "role": "authenticated",
                "email": "new-employee@example.com",
                "user_metadata": {
                    "full_name": "New Employee",
                    "position": "HR Officer",
                    "role": "admin",
                },
                "exp": timezone.now() + timedelta(minutes=5),
            },
            "test-signing-secret-long-enough-for-hs256",
            algorithm="HS256",
        )
        client = APIClient()

        response = client.get("/api/me/", HTTP_AUTHORIZATION=f"Bearer {token}")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["name"], "New Employee")
        self.assertEqual(response.data["role"], "employee")
        user = User.objects.get(email="new-employee@example.com")
        self.assertEqual(Profile.objects.get(user=user).position, "HR Officer")
        self.assertFalse(user.has_usable_password())
        self.assertEqual(user.leavebalance_set.count(), LeaveType.objects.filter(is_active=True).count())

    def test_position_metadata_longer_than_profile_limit_is_rejected(self):
        token = jwt.encode(
            {
                "sub": "90f7a498-1675-44fd-858f-e8a4c726be98",
                "iss": "https://leave-test.supabase.co/auth/v1",
                "aud": "authenticated",
                "role": "authenticated",
                "email": "long-position@example.com",
                "user_metadata": {"position": "x" * 121},
                "exp": timezone.now() + timedelta(minutes=5),
            },
            "test-signing-secret-long-enough-for-hs256",
            algorithm="HS256",
        )

        response = APIClient().get("/api/me/", HTTP_AUTHORIZATION=f"Bearer {token}")

        self.assertEqual(response.status_code, 401)
        self.assertFalse(User.objects.filter(email="long-position@example.com").exists())

    def test_deactivated_user_cannot_reuse_a_valid_supabase_token(self):
        subject = "3a74d5d9-9031-4ad0-9c26-d87cddce74de"
        token = jwt.encode(
            {
                "sub": subject,
                "iss": "https://leave-test.supabase.co/auth/v1",
                "aud": "authenticated",
                "role": "authenticated",
                "email": "inactive@example.com",
                "exp": timezone.now() + timedelta(minutes=5),
            },
            "test-signing-secret-long-enough-for-hs256",
            algorithm="HS256",
        )
        client = APIClient()
        first_response = client.get("/api/me/", HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(first_response.status_code, 200)
        user = User.objects.get(email="inactive@example.com")
        user.is_active = False
        user.save(update_fields=["is_active"])

        response = client.get("/api/me/", HTTP_AUTHORIZATION=f"Bearer {token}")

        self.assertEqual(response.status_code, 401)

    def test_service_role_token_is_not_accepted_as_a_user(self):
        token = jwt.encode(
            {
                "sub": "90f7a498-1675-44fd-858f-e8a4c726be98",
                "iss": "https://leave-test.supabase.co/auth/v1",
                "aud": "authenticated",
                "role": "service_role",
                "exp": timezone.now() + timedelta(minutes=5),
            },
            "test-signing-secret-long-enough-for-hs256",
            algorithm="HS256",
        )

        response = APIClient().get("/api/me/", HTTP_AUTHORIZATION=f"Bearer {token}")

        self.assertEqual(response.status_code, 401)
        self.assertFalse(User.objects.filter(username__startswith="supabase_").exists())
