import { useEffect, useState } from 'react';
import { Check, Copy, FileCode2 } from 'lucide-react';
import type { ProjectFileEntry } from '../types/weather';

export function AboutPage() {
  const [files, setFiles] = useState<ProjectFileEntry[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    fetch('/api/project-files')
      .then((res) => res.json())
      .then((data) => {
        const list: ProjectFileEntry[] = data.files ?? [];
        setFiles(list);
        const preferred = list.find((f) => f.path.endsWith('train_model.py')) ?? list[0];
        if (preferred) setSelectedPath(preferred.path);
      })
      .catch(() => {
        setFiles([]);
      });
  }, []);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = () => {
    if (!activeFile) return;
    navigator.clipboard.writeText(activeFile.preview);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-12">
      {/* Intro Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-8 space-y-5">
          <p className="text-xs font-medium text-sky-700">Academic Architecture &amp; Methodology</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 [text-wrap:balance]">
            Time-series weather forecasting built on clean historical meteorology
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            This project investigates short- and medium-range weather parameter estimation using supervised regression algorithms. Unlike naive random shuffling—which leaks future seasonal anomalies into training—our pipeline enforces strict chronological 80/20 splitting so models are evaluated fairly on unseen future dates.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Algorithms Compared</h2>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
                <li>1. Linear Regression (Ridge-regularized OLS)</li>
                <li>2. Decision Tree Regressor (CART Variance Reduction)</li>
                <li>3. Random Forest Regressor (Bootstrapped Ensemble)</li>
              </ul>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Evaluation &amp; Persistence</h2>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
                <li>MAE, MSE, RMSE, and R² Score metrics</li>
                <li>CSV data cleaning &amp; lag-feature engineering</li>
                <li>SQLite database for history &amp; records</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 bg-white">
          {!imgFailed ? (
            <img
              src="/src/assets/images/climate_model_contours_1797587103316.jpg"
              alt="Atmospheric isobar and wind vector streamline contour visualization"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full lg:h-full object-cover"
            />
          ) : (
            <div className="w-full h-full min-h-[260px] bg-sky-50 flex items-center justify-center p-8 text-sky-800 text-sm">
              Atmospheric Pressure &amp; Wind Vector Modeling
            </div>
          )}
        </div>
      </section>

      {/* Technology Stack */}
      <section className="grid grid-cols-1 md:grid-cols-4 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Interactive Web Frontend</h3>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            Responsive dashboard powered by HTML5, CSS3, Tailwind CSS, Chart.js interactive graphs, and Bootstrap 5 templates in the Django package.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Backend &amp; JSON APIs</h3>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            Live Express API runtime paired with the complete Python Django project structure (views, models, URLs, and manage.py).
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Machine Learning Stack</h3>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            Pandas, NumPy, Scikit-learn, Matplotlib, Seaborn, and Joblib model serialization alongside real-time TypeScript inference.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900">Relational Database</h3>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            SQLite schema storing user profiles, cleaned historical observations, ML model evaluations, and prediction history logs.
          </p>
        </div>
      </section>

      {/* Academic Python / Django Source Explorer */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Python, Django &amp; Scikit-Learn Project Explorer</h2>
            <p className="text-xs text-slate-600 mt-1">
              Complete academic project source files inside weather_prediction/ ready for local Python execution.
            </p>
          </div>
          {activeFile && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy File'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 max-h-[460px] overflow-y-auto divide-y divide-slate-100">
            {files.map((f) => {
              const active = f.path === activeFile?.path;
              return (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setSelectedPath(f.path)}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                    active ? 'bg-sky-50 text-sky-800 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <FileCode2 className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="truncate font-mono">{f.path}</span>
                  </span>
                  <span className="text-slate-400 font-mono tabular-nums shrink-0">{f.lines}L</span>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 bg-slate-950 text-slate-100 p-5 max-h-[460px] overflow-auto">
            {activeFile ? (
              <pre className="text-xs font-mono leading-relaxed whitespace-pre">
                <code>{activeFile.preview}</code>
              </pre>
            ) : (
              <p className="text-xs text-slate-400">Loading project files...</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
