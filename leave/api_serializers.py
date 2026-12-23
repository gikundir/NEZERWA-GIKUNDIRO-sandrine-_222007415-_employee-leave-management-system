from rest_framework import serializers

from django.contrib.auth.models import User

from .models import Department, LeaveBalance, LeaveRequest, LeaveType, Notification


class LeaveTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveType
        fields = ("id", "name", "days_per_year")


class LeaveBalanceSerializer(serializers.ModelSerializer):
    leave_type = LeaveTypeSerializer(read_only=True)

    class Meta:
        model = LeaveBalance
        fields = ("id", "leave_type", "days_remaining")


class LeaveRequestSerializer(serializers.ModelSerializer):
    leave_type = LeaveTypeSerializer(read_only=True)
    employee_name = serializers.CharField(source="user.get_full_name", read_only=True)

    class Meta:
        model = LeaveRequest
        fields = (
            "id",
            "employee_name",
            "leave_type",
            "start_date",
            "end_date",
            "days",
            "reason",
            "status",
            "manager_comment",
            "created_at",
            "reviewed_at",
        )
        read_only_fields = fields


class LeaveRequestCreateSerializer(serializers.Serializer):
    leave_type = serializers.PrimaryKeyRelatedField(
        queryset=LeaveType.objects.filter(is_active=True)
    )
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    reason = serializers.CharField(max_length=4000, trim_whitespace=True)

    def validate(self, attrs):
        if attrs["end_date"] < attrs["start_date"]:
            raise serializers.ValidationError(
                {"end_date": "End date cannot be before start date."}
            )
        if not attrs["reason"]:
            raise serializers.ValidationError({"reason": "A reason is required."})
        return attrs


class ReviewRequestSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=("approve", "reject"))
    comment = serializers.CharField(required=False, allow_blank=True, max_length=4000)


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ("id", "title", "message", "read_at", "created_at")
        read_only_fields = fields


class AdminNotificationCreateSerializer(serializers.Serializer):
    user_id = serializers.PrimaryKeyRelatedField(
        source="user",
        queryset=User.objects.filter(is_active=True),
    )
    title = serializers.CharField(max_length=160, trim_whitespace=True)
    message = serializers.CharField(trim_whitespace=True)


class EmployeeUpdateSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=("employee", "manager", "admin"), required=False)
    manager_id = serializers.PrimaryKeyRelatedField(
        source="manager",
        queryset=User.objects.defer("password").filter(profile__role="manager", is_active=True),
        allow_null=True,
        required=False,
    )
    department_id = serializers.PrimaryKeyRelatedField(
        source="department",
        queryset=Department.objects.all(),
        allow_null=True,
        required=False,
    )
    is_active = serializers.BooleanField(required=False)


class LeaveTypeAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveType
        fields = ("id", "name", "days_per_year", "is_active")


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ("id", "name")


class HolidaySerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    date = serializers.DateField()
    name = serializers.CharField(max_length=120, trim_whitespace=True)


class LeaveBalanceAdminUpdateSerializer(serializers.Serializer):
    user_id = serializers.PrimaryKeyRelatedField(
        source="user",
        queryset=User.objects.defer("password").filter(is_active=True),
    )
    leave_type_id = serializers.PrimaryKeyRelatedField(
        source="leave_type",
        queryset=LeaveType.objects.all(),
    )
    days_remaining = serializers.IntegerField(min_value=0)
