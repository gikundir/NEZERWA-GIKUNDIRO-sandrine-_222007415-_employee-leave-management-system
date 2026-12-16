from django.contrib import admin
from .models import Profile, LeaveType, LeaveBalance, LeaveRequest

admin.site.register(Profile)
admin.site.register(LeaveType)
admin.site.register(LeaveBalance)
admin.site.register(LeaveRequest)
