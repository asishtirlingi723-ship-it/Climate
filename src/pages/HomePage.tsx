import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { CitySummary, OverviewResponse, PageId } from '../types/weather';
import { WeatherIcon } from '../components/WeatherIcon';

interface HomePageProps {
  overview: OverviewResponse | null;
  loading: boolean;
  onNavigate: (page: PageId, city?: string) => void;
}

export function HomePage({ overview, loading, onNavigate }: HomePageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState<string>('New York');
  const [imageFailed, setImageFailed] = useState(false);

  const cities = overview?.citySummaries ?? [];

  const filteredCities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return cities;
    return cities.filter(
      (c) =>
        c.location.toLowerCase().includes(q) ||
        c.latestCondition.toLowerCase().includes(q)
    );
  }, [cities, searchQuery]);

  const activeSummary: CitySummary | undefined = useMemo(() => {
    return (
      cities.find((c) => c.location === selectedCity) ??
      filteredCities[0] ??
      cities[0]
    );
  }, [cities, filteredCities, selectedCity]);

  const bestTempModel = useMemo(() => {
    return overview?.evaluations.find(
      (e) => e.target_variable === 'temperature' && e.is_best === 1
    );
  }, [overview]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (filteredCities.length > 0) {
      setSelectedCity(filteredCities[0].location);
    }
  };

  return (
    <div className="space-y-12">
      {/* Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-2xl p-8">
          <div className="space-y-5">
            <p className="text-xs font-medium text-sky-700 tracking-wide">
              Historical Meteorology · Time-Split Machine Learning
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight text-slate-900 leading-[1.15] [text-wrap:balance]">
              Predict atmospheric conditions from historical station records
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              ClimaCast ML trains Linear Regression, Decision Tree, and Random Forest models on multi-year daily weather observations using chronological train/test splitting to forecast temperature, humidity, rainfall, wind speed, and pressure without future data leakage.
            </p>

            {/* Quick City Weather Search */}
            <form onSubmit={handleSearchSubmit} className="pt-2">
              <label htmlFor="home-city-search" className="block text-xs font-medium text-slate-600 mb-2">
                Search station city or condition
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="home-city-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      const match = cities.find((c) =>
                        c.location.toLowerCase().includes(e.target.value.trim().toLowerCase())
                      );
                      if (match) setSelectedCity(match.location);
                    }}
                    placeholder="Search New York, London, Tokyo, Mumbai, Sydney, San Francisco..."
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 focus:bg-white transition-colors"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('predict', activeSummary?.location ?? 'New York')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Predict Weather
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          </div>

          {/* Selected Station Current Snapshot */}
          <div className="mt-8 pt-6 border-t border-slate-100">
            {loading || !activeSummary ? (
              <div className="h-16 bg-slate-100 rounded-lg animate-pulse" />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center">
                    <WeatherIcon condition={activeSummary.latestCondition} className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>Latest Station Observation</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{activeSummary.latestDate}</span>
                    </div>
                    <p className="text-lg font-semibold text-slate-900">
                      {activeSummary.location} — {activeSummary.latestCondition}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  <div>
                    <p className="text-xs text-slate-500">Temp</p>
                    <p className="text-xl font-semibold font-mono tabular-nums text-slate-900">
                      {activeSummary.latestTemp}°C
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Humidity</p>
                    <p className="text-xl font-semibold font-mono tabular-nums text-slate-900">
                      {activeSummary.latestHumidity}%
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Wind</p>
                    <p className="text-xl font-semibold font-mono tabular-nums text-slate-900">
                      {activeSummary.latestWindSpeed} km/h
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Hero Visual */}
        <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-slate-200 bg-sky-900 min-h-[320px]">
          {!imageFailed ? (
            <img
              src="/src/assets/images/hero_weather_observatory_1797587101973.jpg"
              alt="Coastal automated meteorological weather station under a clear blue sky"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="w-full h-full lg:h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-sky-600 to-blue-900 flex items-center justify-center p-8 text-white">
              <p className="text-sm font-medium">Automated Meteorological Telemetry Station</p>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-6 text-white">
            <p className="text-xs text-sky-200 font-medium">
              Multi-City Synoptic Network · {overview?.cleaningReport.cities.length ?? 6} Stations
            </p>
            <p className="text-base font-semibold mt-1">
              {overview?.cleaningReport.dateStart ?? '2023-01-01'} to {overview?.cleaningReport.dateEnd ?? '2025-12-31'}
            </p>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Clean Weather Records</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {overview ? overview.cleaningReport.cleanedRows.toLocaleString() : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {overview ? `${overview.cleaningReport.duplicatesRemoved} duplicates removed` : 'Loading dataset'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Chronological Split Date</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {overview ? overview.cleaningReport.splitDate : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {overview
              ? `${overview.cleaningReport.trainRows} train / ${overview.cleaningReport.testRows} test`
              : '80% train / 20% test'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Best Temperature R² Score</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-sky-700 mt-1">
            {bestTempModel ? bestTempModel.r2.toFixed(4) : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {bestTempModel ? `${bestTempModel.algorithm} · RMSE ${bestTempModel.rmse}°C` : 'Evaluating models'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Predicted Parameters</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">5 + Sky</p>
          <p className="text-xs text-slate-500 mt-1">Temp, Humidity, Rain, Wind, Pressure</p>
        </div>
      </section>

      {/* Station Overview Grid */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Station Weather Overview</h2>
            <p className="text-sm text-slate-600 mt-1">
              Select any station to inspect historical trends or generate a machine learning forecast.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dashboard', activeSummary?.location)}
            className="text-sm font-medium text-sky-700 hover:text-sky-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            Open Analytics Dashboard
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {filteredCities.length === 0 && !loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <p className="text-sm text-slate-600">No stations matched "{searchQuery}".</p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-3 px-4 py-2 text-xs font-medium text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredCities.map((city) => {
              const isSelected = city.location === activeSummary?.location;
              return (
                <div
                  key={city.location}
                  onClick={() => setSelectedCity(city.location)}
                  className={`bg-white rounded-xl p-5 border transition-colors cursor-pointer ${
                    isSelected ? 'border-sky-600 bg-sky-50/30' : 'border-slate-200 hover:border-sky-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        {city.latestDate} · {city.recordCount.toLocaleString()} records
                      </p>
                      <h3 className="text-lg font-semibold text-slate-900 mt-1">{city.location}</h3>
                      <p className="text-sm text-slate-600">{city.latestCondition}</p>
                    </div>
                    <div className="flex flex-col items-end">
                      <WeatherIcon condition={city.latestCondition} className="w-7 h-7" />
                      <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
                        {city.latestTemp}°C
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 mt-5 pt-4 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-slate-500 block">Humidity</span>
                      <span className="font-mono tabular-nums font-medium text-slate-800">{city.latestHumidity}%</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Rainfall</span>
                      <span className="font-mono tabular-nums font-medium text-slate-800">{city.latestRainfall} mm</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Pressure</span>
                      <span className="font-mono tabular-nums font-medium text-slate-800">{city.latestPressure} hPa</span>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigate('predict', city.location);
                      }}
                      className="text-xs font-semibold text-sky-700 hover:text-sky-800 cursor-pointer"
                    >
                      Predict {city.location}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigate('dashboard', city.location);
                      }}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      View Charts
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Prediction Pipeline Overview */}
      <section className="bg-white border border-slate-200 rounded-2xl p-8">
        <h2 className="text-xl font-bold text-slate-900">How the Prediction Pipeline Works</h2>
        <p className="text-sm text-slate-600 mt-1 max-w-2xl">
          Every forecast flows through an automated preprocessing, time-ordered validation, and regression selection pipeline.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-6 pt-6 border-t border-slate-100">
          <div>
            <p className="text-xs font-mono text-sky-700 font-semibold">01. Ingestion &amp; Cleaning</p>
            <h3 className="text-base font-semibold text-slate-900 mt-1.5">Deduplication &amp; Imputation</h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Historical CSV logs are checked for duplicate date-city pairs, sorted chronologically, and missing sensor values are imputed using strictly prior city medians.
            </p>
          </div>
          <div>
            <p className="text-xs font-mono text-sky-700 font-semibold">02. Time-Based ML Training</p>
            <h3 className="text-base font-semibold text-slate-900 mt-1.5">Zero Future Leakage</h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Linear Regression, Decision Tree, and Random Forest models train on the earliest 80% of dates and evaluate MAE, MSE, RMSE, and R² on the final 20% holdout window.
            </p>
          </div>
          <div>
            <p className="text-xs font-mono text-sky-700 font-semibold">03. Forecast &amp; Persistence</p>
            <h3 className="text-base font-semibold text-slate-900 mt-1.5">JSON API &amp; SQLite History</h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              User forecast requests run through the best-performing regressor per parameter, classify sky conditions, and store every query in SQLite for auditability.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
