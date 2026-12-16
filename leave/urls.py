from django.urls import path
from django.contrib.auth import views as auth_views
from . import views
from django.urls import path
from django.contrib.auth import views as auth_views
from . import views

urlpatterns = [
    path('', views.dashboard, name='dashboard'),
    path('apply/', views.apply_leave, name='apply_leave'),
    path('manager/', views.manager_dashboard, name='manager_dashboard'),
    path('review/<int:pk>/<str:action>/', views.review_request, name='review_request'),
    path('login/', auth_views.LoginView.as_view(template_name='leave/login.html'), name='login'),
    path('logout/', auth_views.LogoutView.as_view(), name='logout'),
]
urlpatterns = [
    path('', views.dashboard, name='dashboard'),
    path('apply/', views.apply_leave, name='apply_leave'),
    path('login/', auth_views.LoginView.as_view(template_name='leave/login.html'), name='login'),
    path('logout/', auth_views.LogoutView.as_view(), name='logout'),
]