from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.contrib.auth.models import User
from django.db import transaction
from django.http import HttpResponseForbidden
from django.shortcuts import render, redirect, get_object_or_404
from django.views.decorators.http import require_POST
from .forms import LeaveRequestForm
from .models import LeaveBalance, LeaveRequest, Profile


def is_manager(user):
    profile = Profile.objects.filter(user=user).first()
    return profile is not None and profile.role == 'manager'


@login_required
def dashboard(request):
    profile = Profile.objects.filter(user=request.user).first()
    balances = LeaveBalance.objects.filter(user=request.user)
    my_requests = LeaveRequest.objects.filter(user=request.user).order_by('-created_at')
    return render(request, 'leave/dashboard.html', {
        'profile': profile,
        'balances': balances,
        'my_requests': my_requests,
    })


@login_required
def apply_leave(request):
    if request.method == 'POST':
        form = LeaveRequestForm(request.POST, user=request.user)
        if form.is_valid():
            leave = form.save(commit=False)
            leave.user = request.user
            leave.days = form.cleaned_data['days']
            leave.save()
            messages.success(request, "Your leave request was submitted.")
            return redirect('dashboard')
    else:
        form = LeaveRequestForm(user=request.user)
    return render(request, 'leave/apply.html', {'form': form})


@login_required
def manager_dashboard(request):
    if not is_manager(request.user):
        return HttpResponseForbidden("Managers only.")
    team = User.objects.filter(profile__manager=request.user)
    pending = LeaveRequest.objects.filter(user__in=team, status='pending').order_by('created_at')
    history = LeaveRequest.objects.filter(user__in=team).exclude(status='pending').order_by('-created_at')
    return render(request, 'leave/manager.html', {'pending': pending, 'history': history})


@login_required
@require_POST
def review_request(request, pk, action):
    if not is_manager(request.user):
        return HttpResponseForbidden("Managers only.")
    leave = get_object_or_404(LeaveRequest, pk=pk, user__profile__manager=request.user, status='pending')
    comment = request.POST.get('comment', '')

    if action == 'approve':
        with transaction.atomic():
            balance = LeaveBalance.objects.select_for_update().filter(
                user=leave.user, leave_type=leave.leave_type).first()
            if balance is None or balance.days_remaining < leave.days:
                messages.error(request, "Employee does not have enough balance.")
                return redirect('manager_dashboard')
            balance.days_remaining -= leave.days
            balance.save()
            leave.status = 'approved'
            leave.manager_comment = comment
            leave.save()
        messages.success(request, "Request approved.")
    elif action == 'reject':
        leave.status = 'rejected'
        leave.manager_comment = comment
        leave.save()
        messages.success(request, "Request rejected.")
    return redirect('manager_dashboard')