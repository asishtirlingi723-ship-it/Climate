import json
from pathlib import Path
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.http import require_http_methods
from ml_model.predict import load_metadata, predict_weather
from .models import ContactMessage, HistoricalWeather, PredictionHistory

DATASET_CSV = Path(__file__).resolve().parent.parent / "dataset" / "weather_data.csv"


def home_view(request):
    return render(request, "weather_app/home.html")


def predict_view(request):
    history = PredictionHistory.objects.all()[:20]
    return render(request, "weather_app/predict.html", {"history": history})


def dashboard_view(request):
    return render(request, "weather_app/dashboard.html")


def about_view(request):
    return render(request, "weather_app/about.html")


def contact_view(request):
    return render(request, "weather_app/contact.html")


@require_http_methods(["GET"])
def api_historical(request):
    city = request.GET.get("city", "New York")
    limit = min(365, max(14, int(request.GET.get("limit", 90))))
    records = list(
        HistoricalWeather.objects.filter(location=city)
        .order_by("-date")[:limit]
        .values(
            "date",
            "location",
            "temperature",
            "min_temperature",
            "max_temperature",
            "humidity",
            "rainfall",
            "wind_speed",
            "atmospheric_pressure",
        )
    )
    records.reverse()
    return JsonResponse({"city": city, "historical": records})


@require_http_methods(["GET"])
def api_metrics(request):
    meta = load_metadata()
    return JsonResponse(
        {
            "cleaning_report": meta["cleaning_report"],
            "split_date": meta["split_date"],
            "evaluations": meta["evaluations"],
            "best_models": meta["best_models"],
        }
    )


@require_http_methods(["POST"])
def api_predict(request):
    try:
        payload = json.loads(request.body.decode("utf-8"))
        location = payload.get("location")
        target_date = payload.get("target_date")
        if not location or not target_date:
            return JsonResponse({"error": "Both location and target_date are required."}, status=400)

        result = predict_weather(
            location=location,
            target_date=target_date,
            prev_temp=payload.get("prev_temp"),
            prev_humidity=payload.get("prev_humidity"),
            prev_pressure=payload.get("prev_pressure"),
            prev_wind=payload.get("prev_wind"),
        )

        record = PredictionHistory.objects.create(
            target_date=target_date,
            location=location,
            input_parameters=payload,
            predicted_temperature=result["predicted_temperature"],
            predicted_humidity=result["predicted_humidity"],
            predicted_rainfall=result["predicted_rainfall"],
            predicted_wind_speed=result["predicted_wind_speed"],
            predicted_pressure=result["predicted_pressure"],
            weather_condition=result["weather_condition"],
            model_used=result["best_models"]["Temperature"],
        )

        return JsonResponse({"prediction": result, "record_id": record.id})
    except Exception as exc:
        return JsonResponse({"error": str(exc)}, status=400)


@require_http_methods(["GET"])
def api_predictions_history(request):
    rows = list(
        PredictionHistory.objects.all()[:30].values(
            "id",
            "target_date",
            "location",
            "predicted_temperature",
            "predicted_humidity",
            "predicted_rainfall",
            "predicted_wind_speed",
            "predicted_pressure",
            "weather_condition",
            "model_used",
            "created_at",
        )
    )
    return JsonResponse({"predictions": rows})


@require_http_methods(["POST"])
def api_contact(request):
    try:
        payload = json.loads(request.body.decode("utf-8"))
        msg = ContactMessage.objects.create(
            name=payload["name"].strip(),
            email=payload["email"].strip(),
            subject=payload["subject"].strip(),
            message=payload["message"].strip(),
        )
        return JsonResponse({"success": True, "id": msg.id})
    except Exception as exc:
        return JsonResponse({"error": str(exc)}, status=400)
