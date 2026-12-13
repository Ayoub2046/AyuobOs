import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  BarElement, ArcElement, Tooltip, Legend, Filler,
} from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import type { ChartOptions } from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend, Filler);

const accent = '#97F827';
const ink = '#002244';

const baseOptions: ChartOptions<'line'> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: {
    x: { grid: { display: false }, ticks: { color: '#64748b', font: { size: 10 } } },
    y: { beginAtZero: true, ticks: { precision: 0, color: '#64748b', font: { size: 10 } }, grid: { color: 'rgba(100,116,139,0.12)' } },
  },
};

export function LineChart({ labels, values, label = 'Completed', height = 240 }: { labels: string[]; values: number[]; label?: string; height?: number }) {
  return (
    <div style={{ height }}>
      <Line
        data={{
          labels,
          datasets: [{
            label,
            data: values,
            borderColor: accent,
            backgroundColor: 'rgba(151,248,39,0.12)',
            borderWidth: 2,
            pointBackgroundColor: ink,
            pointRadius: 2,
            tension: 0.3,
            fill: true,
          }],
        }}
        options={baseOptions}
      />
    </div>
  );
}

export function BarChart({ labels, values, label = 'Tasks', height = 240, color = ink }: { labels: string[]; values: number[]; label?: string; height?: number; color?: string }) {
  return (
    <div style={{ height }}>
      <Bar
        data={{
          labels,
          datasets: [{ label, data: values, backgroundColor: color, borderRadius: 4, maxBarThickness: 28 }],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false }, ticks: { color: '#64748b', font: { size: 10 } } },
            y: { beginAtZero: true, ticks: { precision: 0, color: '#64748b' }, grid: { color: 'rgba(100,116,139,0.12)' } },
          },
        }}
      />
    </div>
  );
}

export function DoughnutChart({
  labels,
  values,
  height = 240,
  colors: customColors,
  showLegend = true,
  centerLabel,
  centerSub,
  cutout = '68%',
  borderRadius = 0,
}: {
  labels: string[];
  values: number[];
  height?: number;
  colors?: string[];
  showLegend?: boolean;
  centerLabel?: string;
  centerSub?: string;
  cutout?: string;
  borderRadius?: number;
}) {
  const colors = customColors ?? ['#002244', '#1A2853', '#97F827', '#0ea5e9', '#f59e0b', '#94a3b8', '#16a34a'];
  return (
    <div className="position-relative" style={{ height }}>
      <Doughnut
        data={{
          labels,
          datasets: [{
            data: values,
            backgroundColor: labels.map((_, i) => colors[i % colors.length]),
            borderWidth: 0,
            borderRadius,
          }],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          cutout,
          plugins: { legend: { display: showLegend, position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } },
        }}
      />
      {centerLabel && (
        <div className="donut-center">
          <div className="donut-value">{centerLabel}</div>
          {centerSub && <div className="donut-sub">{centerSub}</div>}
        </div>
      )}
    </div>
  );
}

export interface ChartSeries {
  label: string;
  values: number[];
  color: string;
  fill?: boolean;
}

function withAlpha(hex: string, alpha: number): string {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Multi-series grouped bar chart (e.g. project statistics over months). */
export function GroupedBarChart({
  labels,
  series,
  height = 220,
  showLegend = false,
}: {
  labels: string[];
  series: ChartSeries[];
  height?: number;
  showLegend?: boolean;
}) {
  return (
    <div style={{ height }}>
      <Bar
        data={{
          labels,
          datasets: series.map((s) => ({
            label: s.label,
            data: s.values,
            backgroundColor: s.color,
            borderRadius: 6,
            borderSkipped: false,
            maxBarThickness: 16,
            barPercentage: 0.72,
            categoryPercentage: 0.65,
          })),
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: showLegend,
              position: 'top',
              align: 'end',
              labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 6, boxHeight: 6, font: { size: 11 }, color: '#64748b' },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: '#64748b', font: { size: 11 } } },
            y: { beginAtZero: true, ticks: { precision: 0, color: '#64748b', font: { size: 10 } }, grid: { color: 'rgba(100,116,139,0.12)' } },
          },
        }}
      />
    </div>
  );
}

/** Multi-series line chart (e.g. completed tasks vs focus hours). */
export function MultiLineChart({ labels, series, height = 260 }: { labels: string[]; series: ChartSeries[]; height?: number }) {
  return (
    <div style={{ height }}>
      <Line
        data={{
          labels,
          datasets: series.map((s) => ({
            label: s.label,
            data: s.values,
            borderColor: s.color,
            backgroundColor: s.fill ? withAlpha(s.color, 0.12) : 'transparent',
            fill: Boolean(s.fill),
            tension: 0.35,
            borderWidth: 2,
            pointRadius: 3,
            pointHoverRadius: 4,
            pointBackgroundColor: s.color,
            pointBorderColor: s.color,
          })),
        }}
        options={{
          ...baseOptions,
          plugins: {
            legend: {
              display: true,
              position: 'top',
              align: 'end',
              labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 6, boxHeight: 6, font: { size: 11 }, color: '#64748b' },
            },
          },
          scales: {
            ...baseOptions.scales,
            y: { ...(baseOptions.scales?.y as object), beginAtZero: true, ticks: { precision: 1, color: '#64748b', font: { size: 10 } } },
          },
        }}
      />
    </div>
  );
}
