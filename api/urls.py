from django.urls import path

from . import views

urlpatterns = [
    path('process/', views.process_medical_text, name='process-medical-text'),
]
