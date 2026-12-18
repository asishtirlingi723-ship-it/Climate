from django.urls import path
from . import views

urlpatterns = [
    path("", views.home_view, name="home"),
    path("predict/", views.predict_view, name="predict"),
    path("dashboard/", views.dashboard_view, name="dashboard"),
    path("about/", views.about_view, name="about"),
    path("contact/", views.contact_view, name="contact"),
    path("api/historical/", views.api_historical, name="api_historical"),
    path("api/metrics/", views.api_metrics, name="api_metrics"),
    path("api/predict/", views.api_predict, name="api_predict"),
    path("api/predictions/", views.api_predictions_history, name="api_predictions"),
    path("api/contact/", views.api_contact, name="api_contact"),
]
