import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Droplets, Gauge, Loader2, MapPin, SlidersHorizontal, Trash2, Wind } from 'lucide-react';
import type { OverviewResponse, PredictionHistoryRow, PredictionResult } from '../types/weather';
import { WeatherIcon } from '../components/WeatherIcon';

interface PredictionPageProps {
  overview: OverviewResponse | null;
  initialCity?: string;
}

export function PredictionPage({ overview, initialCity }: PredictionPageProps) {
  const cities = overview?.cleaningReport.cities ?? ['New York', 'London', 'Tokyo', 'Mumbai', 'Sydney', 'San Francisco'];

  const [location, setLocation] = useState(initialCity || 'New York');
  const [targetDate, setTargetDate] = useState('2026-07-15');
  const [showOverrides, setShowOverrides] = useState(false);
  const [overridePrevTemp, setOverridePrevTemp] = useState('');
  const [overrideHumidity, setOverrideHumidity] = useState('');
  const [overridePressure, setOverridePressure] = useState('');
  const [overrideWind, setOverrideWind] = useState('');

  const [predicting, setPredicting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictionResult | null>(null);

  const [history, setHistory] = useState<PredictionHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyCityFilter, setHistoryCityFilter] = useState('All');

  useEffect(() => {
    if (initialCity) setLocation(initialCity);
  }, [initialCity]);

  const fetchHistory = async (cityFilter = historyCityFilter) => {
    setHistoryLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '25' });
      if (cityFilter !== 'All') qs.set('city', cityFilter);
      const res = await fetch(`/api/predictions?${qs.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setHistory(data.predictions ?? []);
      }
    } catch {
      // Keep previous list on transient read failure
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory(historyCityFilter);
  }, [historyCityFilter]);

  const handlePredict = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPredicting(true);

    try {
      const payload: Record<string, unknown> = {
        location,
        targetDate,
      };
      if (showOverrides) {
        if (overridePrevTemp !== '') payload.overridePrevTemp = Number(overridePrevTemp);
        if (overrideHumidity !== '') payload.overrideHumidity = Number(overrideHumidity);
        if (overridePressure !== '') payload.overridePressure = Number(overridePressure);
        if (overrideWind !== '') payload.overrideWind = Number(overrideWind);
      }

      const res = await fetch('/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Prediction request failed.');
      }

      setResult(data.prediction);
      await fetchHistory(historyCityFilter);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPredicting(false);
    }
  };

  const handleDeleteHistory = async (id: number) => {
    try {
      const res = await fetch(`/api/predictions/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setHistory((prev) => prev.filter((item) => item.id !== id));
      }
    } catch {
      // Ignore transient delete error
    }
  };

  const activeCityBaseline = overview?.citySummaries.find((c) => c.location === location);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Weather Forecast Prediction</h1>
          <p className="text-sm text-slate-600 mt-1">
            Select a station city and target date to compute weather predictions using the best-performing trained regression models.
          </p>
        </div>
        {activeCityBaseline && (
          <p className="text-xs font-mono tabular-nums text-slate-500">
            Station Mean Temp: {activeCityBaseline.meanTemp}°C · Mean Humidity: {activeCityBaseline.meanHumidity}%
          </p>
        )}
      </div>

      {/* Main Split: Form + Forecast Output */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form Card */}
        <form
          onSubmit={handlePredict}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
        >
          <h2 className="text-base font-semibold text-slate-900">Forecast Parameters</h2>

          <div>
            <label htmlFor="predict-city" className="block text-xs font-medium text-slate-700 mb-1.5">
              City / Meteorological Station
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <select
                id="predict-city"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600 focus:bg-white"
              >
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="predict-date" className="block text-xs font-medium text-slate-700 mb-1.5">
              Target Forecast Date
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id="predict-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                required
                className="w-full pl-10 pr-4 py-2.5 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600 focus:bg-white"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowOverrides((v) => !v)}
              className="inline-flex items-center gap-2 text-xs font-medium text-sky-700 hover:text-sky-800 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              {showOverrides ? 'Hide Synoptic Input Overrides' : 'Customize Prior-Day Atmospheric Inputs (Optional)'}
            </button>

            {showOverrides && (
              <div className="grid grid-cols-2 gap-3 mt-4">
                <div>
                  <label htmlFor="override-temp" className="block text-xs text-slate-600 mb-1">
                    Prior Temp (°C)
                  </label>
                  <input
                    id="override-temp"
                    type="number"
                    step="0.1"
                    placeholder="Auto seasonal"
                    value={overridePrevTemp}
                    onChange={(e) => setOverridePrevTemp(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label htmlFor="override-hum" className="block text-xs text-slate-600 mb-1">
                    Prior Humidity (%)
                  </label>
                  <input
                    id="override-hum"
                    type="number"
                    step="0.1"
                    min="10"
                    max="100"
                    placeholder="Auto seasonal"
                    value={overrideHumidity}
                    onChange={(e) => setOverrideHumidity(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label htmlFor="override-press" className="block text-xs text-slate-600 mb-1">
                    Pressure (hPa)
                  </label>
                  <input
                    id="override-press"
                    type="number"
                    step="0.1"
                    min="960"
                    max="1050"
                    placeholder="1013.0"
                    value={overridePressure}
                    onChange={(e) => setOverridePressure(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label htmlFor="override-wind" className="block text-xs text-slate-600 mb-1">
                    Prior Wind (km/h)
                  </label>
                  <input
                    id="override-wind"
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="Auto seasonal"
                    value={overrideWind}
                    onChange={(e) => setOverrideWind(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>
            )}
          </div>

          {error && (
            <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={predicting}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {predicting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {predicting ? 'Running ML Inference...' : 'Predict Weather'}
          </button>
        </form>

        {/* Prediction Results Output */}
        <div className="lg:col-span-7 space-y-6">
          {!result && !predicting ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 mx-auto flex items-center justify-center">
                <WeatherIcon condition="Partly Cloudy" className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">Ready for Weather Inference</h3>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Choose a city and target date on the left, then click Predict Weather to generate a multi-parameter forecast and save it to SQLite history.
              </p>
            </div>
          ) : predicting ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-sky-600 animate-spin mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-700">Evaluating trained regressors for {location}...</p>
            </div>
          ) : (
            result && (
              <>
                <div className="bg-gradient-to-br from-sky-600 to-blue-700 text-white rounded-2xl p-7">
                  <div className="flex flex-wrap items-start justify-between gap-6">
                    <div>
                      <p className="text-xs text-sky-100 font-medium">
                        ML Forecast · {result.location} · <span className="font-mono tabular-nums">{result.targetDate}</span>
                      </p>
                      <div className="flex items-baseline gap-4 mt-2">
                        <span className="text-5xl font-bold font-mono tabular-nums">
                          {result.predictedTemperature}°C
                        </span>
                        <span className="text-lg font-medium text-sky-100">{result.weatherCondition}</span>
                      </div>
                      <p className="text-xs font-mono tabular-nums text-sky-100 mt-2">
                        Expected Min {result.predictedMinTemperature}°C · Max {result.predictedMaxTemperature}°C
                      </p>
                    </div>
                    <div className="w-16 h-16 rounded-2xl bg-white/15 flex items-center justify-center">
                      <WeatherIcon condition={result.weatherCondition} className="w-9 h-9 text-white" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-7 pt-5 border-t border-white/20">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs text-sky-100">
                        <Droplets className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Humidity</span>
                      </div>
                      <p className="text-lg font-semibold font-mono tabular-nums mt-1">
                        {result.predictedHumidity}%
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-xs text-sky-100">
                        <Droplets className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Rainfall</span>
                      </div>
                      <p className="text-lg font-semibold font-mono tabular-nums mt-1">
                        {result.predictedRainfall} mm
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-xs text-sky-100">
                        <Wind className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Wind Speed</span>
                      </div>
                      <p className="text-lg font-semibold font-mono tabular-nums mt-1">
                        {result.predictedWindSpeed} km/h
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-xs text-sky-100">
                        <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Pressure</span>
                      </div>
                      <p className="text-lg font-semibold font-mono tabular-nums mt-1">
                        {result.predictedPressure} hPa
                      </p>
                    </div>
                  </div>
                </div>

                {/* Cross-Algorithm Comparison for This Prediction */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Algorithm Output Comparison for {result.location} ({result.targetDate})
                    </h3>
                    <span className="text-xs text-emerald-700 inline-flex items-center gap-1 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Saved to SQLite history
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs text-slate-500 text-left">
                          <th className="py-2.5 pr-4 font-medium">Parameter</th>
                          <th className="py-2.5 px-3 font-medium text-right">Linear Reg.</th>
                          <th className="py-2.5 px-3 font-medium text-right">Decision Tree</th>
                          <th className="py-2.5 px-3 font-medium text-right">Random Forest</th>
                          <th className="py-2.5 pl-4 font-medium">Selected Best Model</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {result.modelBreakdown.map((row) => (
                          <tr key={row.target} className="hover:bg-slate-50/80">
                            <td className="py-2.5 pr-4 font-medium text-slate-800 capitalize">
                              {row.target.replace('_', ' ')}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {row.linearRegression}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {row.decisionTree}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {row.randomForest}
                            </td>
                            <td className="py-2.5 pl-4 text-xs font-medium text-sky-700">
                              {row.selectedModel}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )
          )}
        </div>
      </div>

      {/* Saved Prediction History Table */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Saved Prediction History</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Persisted in SQLite table prediction_history with target parameters and selected ML model.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setHistoryCityFilter('All')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                historyCityFilter === 'All'
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              All Cities
            </button>
            {cities.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setHistoryCityFilter(c)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  historyCityFilter === c
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {historyLoading ? (
          <div className="space-y-2 py-4">
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            <div className="h-10 bg-slate-100 rounded-lg animate-pulse" />
          </div>
        ) : history.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No saved predictions yet for this filter. Run a prediction above to populate history.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 text-left">
                  <th className="py-3 pr-4 font-medium">Target Date</th>
                  <th className="py-3 px-3 font-medium">City</th>
                  <th className="py-3 px-3 font-medium text-right">Temp</th>
                  <th className="py-3 px-3 font-medium text-right">Humidity</th>
                  <th className="py-3 px-3 font-medium text-right">Rainfall</th>
                  <th className="py-3 px-3 font-medium text-right">Wind</th>
                  <th className="py-3 px-3 font-medium">Condition</th>
                  <th className="py-3 px-3 font-medium">Model</th>
                  <th className="py-3 pl-3 font-medium text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-mono tabular-nums text-slate-900">{row.target_date}</td>
                    <td className="py-3 px-3 font-medium text-slate-800">{row.location}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                      {row.predicted_temperature}°C
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.predicted_humidity}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.predicted_rainfall} mm
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.predicted_wind_speed} km/h
                    </td>
                    <td className="py-3 px-3 text-slate-700">{row.weather_condition}</td>
                    <td className="py-3 px-3 text-xs text-slate-600">{row.model_used}</td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteHistory(row.id)}
                        aria-label={`Delete prediction ${row.id}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
