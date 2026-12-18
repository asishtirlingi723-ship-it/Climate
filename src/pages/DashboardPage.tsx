import { useEffect, useMemo, useState } from 'react';
import { Award } from 'lucide-react';
import type { HistoricalResponse, OverviewResponse } from '../types/weather';
import { WeatherChart } from '../components/WeatherChart';

interface DashboardPageProps {
  overview: OverviewResponse | null;
  initialCity?: string;
}

export function DashboardPage({ overview, initialCity }: DashboardPageProps) {
  const cities = overview?.cleaningReport.cities ?? ['New York', 'London', 'Tokyo', 'Mumbai', 'Sydney', 'San Francisco'];
  const [selectedCity, setSelectedCity] = useState(initialCity || 'New York');
  const [windowDays, setWindowDays] = useState<number>(60);
  const [data, setData] = useState<HistoricalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialCity) setSelectedCity(initialCity);
  }, [initialCity]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/weather/historical?city=${encodeURIComponent(selectedCity)}&limit=${windowDays}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load historical telemetry.');
        return res.json();
      })
      .then((json: HistoricalResponse) => {
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCity, windowDays]);

  const comparisons = data?.comparisons ?? [];
  const compLabels = useMemo(() => comparisons.map((c) => c.date.slice(5)), [comparisons]);
  const histRecords = data?.historical ?? [];
  const histLabels = useMemo(() => histRecords.map((r) => r.date.slice(5)), [histRecords]);

  const groupedEvaluations = useMemo(() => {
    if (!overview) return [];
    const targets = ['temperature', 'humidity', 'rainfall', 'wind_speed', 'atmospheric_pressure'];
    return targets.map((t) => ({
      target: t,
      rows: overview.evaluations.filter((e) => e.target_variable === t),
    }));
  }, [overview]);

  return (
    <div className="space-y-10">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Weather Analytics &amp; Model Dashboard</h1>
          <p className="text-sm text-slate-600 mt-1">
            Interactive Chart.js visualizations comparing historical observations against chronological test-set predictions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
            {cities.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedCity(c)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCity === c ? 'bg-sky-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
            {[30, 60, 90].map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setWindowDays(days)}
                className={`px-3 py-1.5 text-xs font-mono tabular-nums font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  windowDays === days ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {days}D
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
          {error}
        </div>
      )}

      {/* 4 Core Chart.js Graphs */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <WeatherChart
            title={`Temperature: Actual vs ML Predicted (${selectedCity})`}
            unit="°C"
            labels={compLabels}
            datasets={[
              {
                label: 'Actual Temp',
                data: comparisons.map((c) => c.actualTemp),
                borderColor: '#0284c7',
                backgroundColor: 'rgba(2, 132, 199, 0.10)',
                fill: true,
              },
              {
                label: 'Predicted Temp',
                data: comparisons.map((c) => c.predictedTemp),
                borderColor: '#0f172a',
                backgroundColor: 'rgba(15, 23, 42, 0.05)',
                borderDash: [5, 4],
              },
            ]}
          />

          <WeatherChart
            title={`Rainfall: Actual vs ML Predicted (${selectedCity})`}
            unit="mm"
            chartType="bar"
            labels={compLabels}
            datasets={[
              {
                label: 'Actual Rainfall',
                data: comparisons.map((c) => c.actualRainfall),
                borderColor: '#0369a1',
                backgroundColor: 'rgba(2, 132, 199, 0.72)',
              },
              {
                label: 'Predicted Rainfall',
                data: comparisons.map((c) => c.predictedRainfall),
                borderColor: '#38bdf8',
                backgroundColor: 'rgba(56, 189, 248, 0.45)',
              },
            ]}
          />

          <WeatherChart
            title={`Relative Humidity Trend (${selectedCity})`}
            unit="%"
            labels={histLabels}
            datasets={[
              {
                label: 'Historical Humidity',
                data: histRecords.map((r) => r.humidity),
                borderColor: '#0ea5e9',
                backgroundColor: 'rgba(14, 165, 233, 0.12)',
                fill: true,
              },
            ]}
          />

          <WeatherChart
            title={`Wind Speed: Actual vs ML Predicted (${selectedCity})`}
            unit="km/h"
            labels={compLabels}
            datasets={[
              {
                label: 'Actual Wind',
                data: comparisons.map((c) => c.actualWind),
                borderColor: '#0284c7',
                backgroundColor: 'rgba(2, 132, 199, 0.08)',
              },
              {
                label: 'Predicted Wind',
                data: comparisons.map((c) => c.predictedWind),
                borderColor: '#64748b',
                backgroundColor: 'rgba(100, 116, 139, 0.05)',
                borderDash: [4, 4],
              },
            ]}
          />
        </div>
      )}

      {/* ML Accuracy Comparison Metrics */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Machine Learning Model Performance Comparison</h2>
            <p className="text-xs text-slate-500 mt-1">
              Evaluated strictly on the chronological 20% test split (dates ≥ {overview?.cleaningReport.splitDate ?? '2025-05-26'}).
            </p>
          </div>
          <p className="text-xs font-mono tabular-nums text-slate-500">
            Train N = {overview?.cleaningReport.trainRows.toLocaleString() ?? '—'} · Test N ={' '}
            {overview?.cleaningReport.testRows.toLocaleString() ?? '—'}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 text-left">
                <th className="py-3 pr-4 font-medium">Target Parameter</th>
                <th className="py-3 px-3 font-medium">Algorithm</th>
                <th className="py-3 px-3 font-medium text-right">MAE</th>
                <th className="py-3 px-3 font-medium text-right">MSE</th>
                <th className="py-3 px-3 font-medium text-right">RMSE</th>
                <th className="py-3 px-3 font-medium text-right">R² Score</th>
                <th className="py-3 pl-4 font-medium">Selection</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {groupedEvaluations.map((group) =>
                group.rows.map((ev, idx) => (
                  <tr
                    key={`${ev.target_variable}-${ev.algorithm}`}
                    className={ev.is_best === 1 ? 'bg-sky-50/50' : 'hover:bg-slate-50'}
                  >
                    <td className="py-2.5 pr-4 font-medium text-slate-900 capitalize">
                      {idx === 0 ? ev.target_variable.replace('_', ' ') : ''}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{ev.algorithm}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">{ev.mae.toFixed(4)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">{ev.mse.toFixed(4)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 font-medium">
                      {ev.rmse.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 font-medium">
                      {ev.r2.toFixed(4)}
                    </td>
                    <td className="py-2.5 pl-4 text-xs">
                      {ev.is_best === 1 ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <Award className="w-3.5 h-3.5" aria-hidden="true" />
                          Selected Best
                        </span>
                      ) : (
                        <span className="text-slate-400">Baseline</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Historical vs Predicted Comparison Table & EDA Correlations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Recent Test-Split Verification ({selectedCity})
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 text-left">
                  <th className="py-2.5 pr-3 font-medium">Date</th>
                  <th className="py-2.5 px-3 font-medium text-right">Actual °C</th>
                  <th className="py-2.5 px-3 font-medium text-right">Pred °C</th>
                  <th className="py-2.5 px-3 font-medium text-right">Error Δ</th>
                  <th className="py-2.5 px-3 font-medium text-right">Actual Hum</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Pred Hum</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparisons.slice(-10).reverse().map((pt) => {
                  const err = Number((pt.predictedTemp - pt.actualTemp).toFixed(1));
                  return (
                    <tr key={pt.date} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-800">{pt.date}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">{pt.actualTemp}°C</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sky-700 font-medium">
                        {pt.predictedTemp}°C
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                        {err > 0 ? `+${err}` : err}°C
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                        {pt.actualHumidity}%
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-sky-700">
                        {pt.predictedHumidity}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">EDA &amp; Cleaning Summary</h2>
            <p className="text-xs text-slate-500 mt-1">Exploratory statistics across all 6 weather stations.</p>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Raw CSV Observations</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {overview?.cleaningReport.rawRows.toLocaleString() ?? '—'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Duplicate Records Removed</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {overview?.cleaningReport.duplicatesRemoved ?? '—'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-600">Missing Values Imputed</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {overview?.cleaningReport.missingValuesImputed ?? '—'}
              </span>
            </div>
          </div>

          <div className="pt-2">
            <h3 className="text-xs font-semibold text-slate-700 mb-3">Pearson Feature Correlations (r)</h3>
            <div className="space-y-2">
              {(overview?.correlations ?? []).map((pair) => (
                <div key={`${pair.x}-${pair.y}`} className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">
                    {pair.x} / {pair.y}
                  </span>
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      pair.r >= 0 ? 'text-sky-700' : 'text-amber-700'
                    }`}
                  >
                    {pair.r > 0 ? `+${pair.r.toFixed(3)}` : pair.r.toFixed(3)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
