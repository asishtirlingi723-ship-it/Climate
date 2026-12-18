function getCsrfToken() {
  const match = document.cookie.match(/csrftoken=([^;]+)/);
  return match ? match[1] : "";
}

document.addEventListener("DOMContentLoaded", async () => {
  const predictForm = document.getElementById("djangoPredictForm");
  if (predictForm) {
    predictForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const location = document.getElementById("citySelect").value;
      const target_date = document.getElementById("dateInput").value;
      const out = document.getElementById("predictionOutput");
      const errEl = document.getElementById("predictError");
      errEl.classList.add("d-none");

      const res = await fetch("/api/predict/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": getCsrfToken(),
        },
        body: JSON.stringify({ location, target_date }),
      });
      const data = await res.json();
      if (!res.ok) {
        errEl.textContent = data.error || "Prediction failed";
        errEl.classList.remove("d-none");
        return;
      }
      const p = data.prediction;
      out.innerHTML = `
        <h3 class="h5 fw-bold text-primary">${p.location} — ${p.target_date}</h3>
        <p class="display-5 fw-bold">${p.predicted_temperature}°C <span class="fs-5 text-secondary">${p.weather_condition}</span></p>
        <div class="row text-center mt-3">
          <div class="col"><strong>Humidity</strong><div>${p.predicted_humidity}%</div></div>
          <div class="col"><strong>Rainfall</strong><div>${p.predicted_rainfall} mm</div></div>
          <div class="col"><strong>Wind</strong><div>${p.predicted_wind_speed} km/h</div></div>
          <div class="col"><strong>Pressure</strong><div>${p.predicted_pressure} hPa</div></div>
        </div>
      `;
    });
  }

  const contactForm = document.getElementById("djangoContactForm");
  if (contactForm) {
    contactForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const status = document.getElementById("contactStatus");
      const res = await fetch("/api/contact/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": getCsrfToken(),
        },
        body: JSON.stringify({
          name: document.getElementById("cName").value,
          email: document.getElementById("cEmail").value,
          subject: document.getElementById("cSubject").value,
          message: document.getElementById("cMsg").value,
        }),
      });
      const data = await res.json();
      status.textContent = res.ok ? `Inquiry #${data.id} saved.` : data.error || "Submission failed.";
      status.className = res.ok ? "mt-3 small text-success" : "mt-3 small text-danger";
      if (res.ok) contactForm.reset();
    });
  }

  const tempCanvas = document.getElementById("tempChart");
  if (tempCanvas && typeof Chart !== "undefined") {
    const res = await fetch("/api/historical/?city=New York&limit=60");
    const json = await res.json();
    const rows = json.historical || [];
    const labels = rows.map((r) => r.date);
    const mkChart = (id, label, values, color, type = "line") => {
      const ctx = document.getElementById(id);
      if (!ctx) return;
      new Chart(ctx, {
        type,
        data: { labels, datasets: [{ label, data: values, borderColor: color, backgroundColor: color }] },
        options: { responsive: true },
      });
    };
    mkChart("tempChart", "Temperature (°C)", rows.map((r) => r.temperature), "#0284c7");
    mkChart("rainChart", "Rainfall (mm)", rows.map((r) => r.rainfall), "#0ea5e9", "bar");
    mkChart("humidityChart", "Humidity (%)", rows.map((r) => r.humidity), "#0369a1");
    mkChart("windChart", "Wind Speed (km/h)", rows.map((r) => r.wind_speed), "#334155");
  }
});
