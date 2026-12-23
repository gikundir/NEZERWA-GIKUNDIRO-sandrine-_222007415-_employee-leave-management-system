from rest_framework.permissions import BasePermission

from .models import Profile


class IsManagerOrAdmin(BasePermission):
    message = "Only managers and administrators can access this resource."

    def has_permission(self, request, view):
        if request.user.is_superuser:
            return True
        return Profile.objects.filter(
            user=request.user,
            role__in=("manager", "admin"),
        ).exists()


class IsAdministrator(BasePermission):
    message = "Only administrators can access this resource."

    def has_permission(self, request, view):
        return request.user.is_superuser or Profile.objects.filter(
            user=request.user,
            role="admin",
        ).exists()
