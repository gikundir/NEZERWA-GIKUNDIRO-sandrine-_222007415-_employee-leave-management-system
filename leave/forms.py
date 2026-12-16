from datetime import date
from django import forms
from .models import LeaveRequest, LeaveBalance


class LeaveRequestForm(forms.ModelForm):
    class Meta:
        model = LeaveRequest
        fields = ['leave_type', 'start_date', 'end_date', 'reason']
        widgets = {
            'start_date': forms.DateInput(attrs={'type': 'date'}),
            'end_date': forms.DateInput(attrs={'type': 'date'}),
            'reason': forms.Textarea(attrs={'rows': 3}),
        }

    def __init__(self, *args, user=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.user = user

    def clean(self):
        cleaned = super().clean()
        start = cleaned.get('start_date')
        end = cleaned.get('end_date')
        leave_type = cleaned.get('leave_type')
        if not (start and end and leave_type):
            return cleaned

        if end < start:
            raise forms.ValidationError("End date cannot be before start date.")
        if start < date.today():
            raise forms.ValidationError("Start date cannot be in the past.")

        days = (end - start).days + 1

        overlap = LeaveRequest.objects.filter(
            user=self.user,
            status__in=['pending', 'approved'],
            start_date__lte=end,
            end_date__gte=start,
        ).exists()
        if overlap:
            raise forms.ValidationError("You already have a leave request in these dates.")

        balance = LeaveBalance.objects.filter(user=self.user, leave_type=leave_type).first()
        if balance is None:
            raise forms.ValidationError("You have no balance for this leave type.")
        if days > balance.days_remaining:
            raise forms.ValidationError(
                f"Not enough balance. You requested {days} days but have {balance.days_remaining}.")

        cleaned['days'] = days
        return cleaned