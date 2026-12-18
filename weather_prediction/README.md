# Weather Prediction Using Machine Learning Based on Historical Weather Data

A full-stack weather prediction web application built with **Machine Learning (Linear Regression, Decision Tree Regressor, Random Forest Regressor)**, **Time-Based Train/Test Splitting**, **Chart.js**, and **SQLite**.

This repository contains both:
1. **Live Interactive Full-Stack Application** (root Express + SQLite + TypeScript ML Engine + React + Chart.js on port 3000).
2. **Complete Python / Django + Scikit-Learn + Joblib Package** inside `weather_prediction/`.

---

## Folder Structure (`weather_prediction/`)

```
weather_prediction/
├── dataset/
│   └── weather_data.csv
├── ml_model/
│   ├── train_model.py
│   ├── predict.py
│   └── saved_models/
├── weather_project/
│   ├── settings.py
│   ├── urls.py
│   └── wsgi.py
├── weather_app/
│   ├── templates/weather_app/
│   ├── static/css/
│   ├── static/js/
│   ├── models.py
│   ├── views.py
│   └── urls.py
├── manage.py
├── requirements.txt
└── README.md
```

---

## Running the Python / Django Version Locally

```bash
cd weather_prediction
python -m venv venv
source venv/bin/activate        # On Windows: venv\Scripts\activate
pip install -r requirements.txt

# 1. Clean CSV, generate EDA plots, train ML models with chronological 80/20 split, and save .joblib files
python ml_model/train_model.py

# 2. Apply Django migrations & start server
python manage.py makemigrations
python manage.py migrate
python manage.py runserver
```

Then open `http://127.0.0.1:8000/`.
