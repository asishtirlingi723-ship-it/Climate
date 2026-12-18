from django.db import models


class UserProfile(models.Model):
    full_name = models.CharField(max_length=120)
    email = models.EmailField(unique=True)
    organization = models.CharField(max_length=120, default="Atmospheric Research")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.full_name} ({self.email})"


class HistoricalWeather(models.Model):
    date = models.DateField(db_index=True)
    location = models.CharField(max_length=80, db_index=True)
    temperature = models.FloatField()
    min_temperature = models.FloatField()
    max_temperature = models.FloatField()
    humidity = models.FloatField()
    rainfall = models.FloatField()
    wind_speed = models.FloatField()
    atmospheric_pressure = models.FloatField()

    class Meta:
        unique_together = ("date", "location")
        ordering = ["-date"]

    def __str__(self):
        return f"{self.location} - {self.date}"


class PredictionHistory(models.Model):
    target_date = models.DateField()
    location = models.CharField(max_length=80)
    input_parameters = models.JSONField(default=dict)
    predicted_temperature = models.FloatField()
    predicted_humidity = models.FloatField()
    predicted_rainfall = models.FloatField()
    predicted_wind_speed = models.FloatField()
    predicted_pressure = models.FloatField()
    weather_condition = models.CharField(max_length=60)
    model_used = models.CharField(max_length=80)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.location} ({self.target_date}) - {self.weather_condition}"


class ContactMessage(models.Model):
    name = models.CharField(max_length=120)
    email = models.EmailField()
    subject = models.CharField(max_length=180)
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.subject} from {self.name}"
