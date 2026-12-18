from django.contrib import admin
from .models import ContactMessage, HistoricalWeather, PredictionHistory, UserProfile

admin.site.register(UserProfile)
admin.site.register(HistoricalWeather)
admin.site.register(PredictionHistory)
admin.site.register(ContactMessage)
