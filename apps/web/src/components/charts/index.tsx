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

export function DoughnutChart({ labels, values, height = 240 }: { labels: string[]; values: number[]; height?: number }) {
  const colors = ['#002244', '#1A2853', '#97F827', '#0ea5e9', '#f59e0b', '#94a3b8', '#16a34a'];
  return (
    <div style={{ height }}>
      <Doughnut
        data={{
          labels,
          datasets: [{ data: values, backgroundColor: labels.map((_, i) => colors[i % colors.length]), borderWidth: 0 }],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          cutout: '68%',
          plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } },
        }}
      />
    </div>
  );
}
