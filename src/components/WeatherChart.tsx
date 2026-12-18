import { useEffect, useRef } from 'react';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartConfiguration,
} from 'chart.js';

Chart.register(
  LineController,
  BarController,
  LineElement,
  BarElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Filler,
  Tooltip,
  Legend
);

export interface ChartDatasetInput {
  label: string;
  data: number[];
  borderColor: string;
  backgroundColor: string;
  type?: 'line' | 'bar';
  fill?: boolean;
  borderDash?: number[];
}

interface WeatherChartProps {
  title: string;
  unit: string;
  labels: string[];
  datasets: ChartDatasetInput[];
  chartType?: 'line' | 'bar';
  heightClass?: string;
}

export function WeatherChart({
  title,
  unit,
  labels,
  datasets,
  chartType = 'line',
  heightClass = 'h-64',
}: WeatherChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const config: ChartConfiguration = {
      type: chartType,
      data: {
        labels,
        datasets: datasets.map((ds) => ({
          label: ds.label,
          data: ds.data,
          borderColor: ds.borderColor,
          backgroundColor: ds.backgroundColor,
          borderWidth: 2,
          pointRadius: labels.length > 45 ? 0 : 2.5,
          pointHoverRadius: 4,
          tension: 0.28,
          fill: ds.fill ?? false,
          borderDash: ds.borderDash,
          borderRadius: chartType === 'bar' ? 4 : undefined,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: {
              boxWidth: 12,
              boxHeight: 12,
              color: '#334155',
              font: {
                family: "'DM Sans', sans-serif",
                size: 12,
              },
            },
          },
          tooltip: {
            backgroundColor: '#0f172a',
            titleColor: '#f8fafc',
            bodyColor: '#e2e8f0',
            padding: 10,
            cornerRadius: 8,
            titleFont: {
              family: "'JetBrains Mono', monospace",
              size: 11,
            },
            bodyFont: {
              family: "'JetBrains Mono', monospace",
              size: 12,
            },
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y} ${unit}`,
            },
          },
        },
        scales: {
          x: {
            grid: {
              display: false,
            },
            ticks: {
              maxTicksLimit: 7,
              color: '#64748b',
              font: {
                family: "'JetBrains Mono', monospace",
                size: 10,
              },
            },
          },
          y: {
            grid: {
              color: 'rgba(148, 163, 184, 0.16)',
            },
            ticks: {
              color: '#64748b',
              font: {
                family: "'JetBrains Mono', monospace",
                size: 11,
              },
              callback: (v) => `${v}`,
            },
          },
        },
      },
    };

    chartRef.current = new Chart(canvas, config);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [labels, datasets, chartType, unit, title]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex items-baseline justify-between gap-4 mb-3">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <span className="text-xs font-mono text-slate-500 tabular-nums">{unit}</span>
      </div>
      <div className={`relative w-full ${heightClass}`}>
        <canvas ref={canvasRef} />
      </div>
    </div>
  );
}
