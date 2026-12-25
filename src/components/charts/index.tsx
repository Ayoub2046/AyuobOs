import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler,
  type ChartOptions,
  type Plugin,
  type ScriptableContext,
} from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import Productivity3DChart from './Productivity3DChart';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler,
);

export { Productivity3DChart };
export type { Chart3DMode, Productivity3DChartProps } from './Productivity3DChart';

const accent = '#97F827';
const ink = '#2563eb';

export interface ChartSeries {
  label: string;
  values: number[];
  color: string;
  fill?: boolean;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{3,6}$/.test(clean)) return null;
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.slice(0, 6);
  const num = parseInt(full, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function withAlpha(color: string, alpha: number): string {
  const rgb = hexToRgb(color);
  if (!rgb) return color;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

function shadeColor(color: string, amount: number): string {
  const rgb = hexToRgb(color);
  if (!rgb) return color;
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  if (amount >= 0) {
    return `rgb(${clamp(rgb.r + (255 - rgb.r) * amount)}, ${clamp(rgb.g + (255 - rgb.g) * amount)}, ${clamp(rgb.b + (255 - rgb.b) * amount)})`;
  }
  const f = 1 + amount;
  return `rgb(${clamp(rgb.r * f)}, ${clamp(rgb.g * f)}, ${clamp(rgb.b * f)})`;
}

function makeVerticalGradient(ctx: ScriptableContext<'line'>, hex: string, topAlpha = 0.42, bottomAlpha = 0.02) {
  const chart = ctx.chart;
  const { ctx: canvasCtx, chartArea } = chart;
  if (!chartArea) return withAlpha(hex, topAlpha * 0.5);
  const grad = canvasCtx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
  grad.addColorStop(0, withAlpha(hex, topAlpha));
  grad.addColorStop(0.6, withAlpha(hex, topAlpha * 0.35));
  grad.addColorStop(1, withAlpha(hex, bottomAlpha));
  return grad;
}

function makeBar3DFaceGradient(ctx: ScriptableContext<'bar'>, hex: string) {
  const chart = ctx.chart;
  const { ctx: canvasCtx, chartArea } = chart;
  if (!chartArea) return hex;
  const grad = canvasCtx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
  grad.addColorStop(0, shadeColor(hex, 0.25));
  grad.addColorStop(0.5, hex);
  grad.addColorStop(1, shadeColor(hex, -0.32));
  return grad;
}

/** Real 3D Isometric Extrusion Plugin for Chart.js Bar charts (top diamond cap + right shaded depth wall). */
const bar3DExtrudePlugin: Plugin<'bar'> = {
  id: 'ayuobBar3DExtrude',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const dx = 6;
    const dy = 5;

    chart.data.datasets.forEach((dataset, dsIndex) => {
      const meta = chart.getDatasetMeta(dsIndex);
      if (meta.hidden) return;
      const rawColor = typeof dataset.borderColor === 'string'
        ? dataset.borderColor
        : typeof dataset.backgroundColor === 'string'
          ? dataset.backgroundColor
          : '#2563eb';

      meta.data.forEach((element) => {
        const props = element.getProps(['x', 'y', 'base', 'width'], false) as {
          x: number;
          y: number;
          base: number;
          width: number;
        };
        const barH = props.base - props.y;
        if (!props.width || barH < 2) return;

        const left = props.x - props.width / 2;
        const right = props.x + props.width / 2;
        const top = props.y;
        const bottom = props.base;

        ctx.save();

        // Top 3D Specular Cap
        ctx.beginPath();
        ctx.moveTo(left, top);
        ctx.lineTo(left + dx, top - dy);
        ctx.lineTo(right + dx, top - dy);
        ctx.lineTo(right, top);
        ctx.closePath();
        ctx.fillStyle = shadeColor(rawColor, 0.34);
        ctx.fill();

        // Right 3D Extruded Depth Wall
        ctx.beginPath();
        ctx.moveTo(right, top);
        ctx.lineTo(right + dx, top - dy);
        ctx.lineTo(right + dx, bottom - dy);
        ctx.lineTo(right, bottom);
        ctx.closePath();
        ctx.fillStyle = shadeColor(rawColor, -0.38);
        ctx.fill();

        // Left Glass Rim Highlight
        ctx.beginPath();
        ctx.moveTo(left + 1, top);
        ctx.lineTo(left + 1, bottom);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.restore();
      });
    });
  },
};

/** 3D Neon Ribbon Depth Shadow Plugin for Line charts. */
const line3DGlowPlugin: Plugin<'line'> = {
  id: 'ayuobLine3DGlow',
  beforeDatasetsDraw(chart) {
    const { ctx } = chart;
    ctx.save();
    ctx.shadowColor = 'rgba(37, 99, 235, 0.28)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
  },
  afterDatasetsDraw(chart) {
    chart.ctx.restore();
  },
};

/** 3D Bevel Depth & Inner Halo Ring Plugin for Doughnut gauges. */
const doughnut3DRingPlugin: Plugin<'doughnut'> = {
  id: 'ayuobDoughnut3DRing',
  beforeDatasetsDraw(chart) {
    const { ctx } = chart;
    const meta = chart.getDatasetMeta(0);
    const first = meta?.data?.[0] as unknown as { x?: number; y?: number; outerRadius?: number; innerRadius?: number } | undefined;
    if (!first || !first.outerRadius || first.x === undefined || first.y === undefined) return;

    const { x, y, outerRadius, innerRadius = outerRadius * 0.7 } = first;
    ctx.save();

    // 3D Drop Shadow Base Ring
    ctx.beginPath();
    ctx.arc(x, y + 5, (outerRadius + innerRadius) / 2, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(2, outerRadius - innerRadius);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
    ctx.shadowBlur = 12;
    ctx.stroke();

    ctx.restore();
  },
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    const meta = chart.getDatasetMeta(0);
    const first = meta?.data?.[0] as unknown as { x?: number; y?: number; outerRadius?: number; innerRadius?: number } | undefined;
    if (!first || !first.outerRadius || first.x === undefined || first.y === undefined) return;

    const { x, y, outerRadius, innerRadius = outerRadius * 0.7 } = first;
    ctx.save();

    // Outer Specular Rim Highlight
    ctx.beginPath();
    ctx.arc(x, y, outerRadius - 1, -Math.PI * 0.85, Math.PI * 0.15);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.stroke();

    // Inner Glass Bevel Ring
    if (innerRadius > 10) {
      ctx.beginPath();
      ctx.arc(x, y, innerRadius + 0.5, 0, Math.PI * 2);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.stroke();
    }

    ctx.restore();
  },
};

const premiumTooltip = {
  backgroundColor: 'rgba(6, 19, 38, 0.94)',
  titleColor: '#f8fafc',
  bodyColor: '#e2e8f0',
  borderColor: 'rgba(151, 248, 39, 0.35)',
  borderWidth: 1,
  padding: 11,
  cornerRadius: 12,
  displayColors: true,
  boxPadding: 5,
};

const baseLineOptions: ChartOptions<'line'> = {
  responsive: true,
  maintainAspectRatio: false,
  animation: {
    duration: 900,
    easing: 'easeOutQuart',
  },
  interaction: {
    mode: 'index',
    intersect: false,
  },
  plugins: {
    legend: { display: false },
    tooltip: premiumTooltip,
  },
  scales: {
    x: {
      grid: { display: false },
      ticks: { color: '#64748b', font: { size: 10, weight: 600 } },
    },
    y: {
      beginAtZero: true,
      ticks: { precision: 0, color: '#64748b', font: { size: 10 } },
      grid: { color: 'rgba(100, 116, 139, 0.12)' },
    },
  },
};

export function LineChart({
  labels,
  values,
  label = 'Completed',
  height = 240,
}: {
  labels: string[];
  values: number[];
  label?: string;
  height?: number;
}) {
  return (
    <div className="chart-3d-card-frame" style={{ height }}>
      <Line
        plugins={[line3DGlowPlugin]}
        data={{
          labels,
          datasets: [
            {
              label,
              data: values,
              borderColor: accent,
              backgroundColor: (ctx) => makeVerticalGradient(ctx, accent, 0.38, 0.02),
              borderWidth: 3,
              pointBackgroundColor: '#ffffff',
              pointBorderColor: accent,
              pointBorderWidth: 2.5,
              pointRadius: 3.5,
              pointHoverRadius: 6,
              tension: 0.38,
              fill: true,
            },
          ],
        }}
        options={baseLineOptions}
      />
    </div>
  );
}

export function BarChart({
  labels,
  values,
  label = 'Tasks',
  height = 240,
  color = ink,
}: {
  labels: string[];
  values: number[];
  label?: string;
  height?: number;
  color?: string;
}) {
  return (
    <div className="chart-3d-card-frame" style={{ height }}>
      <Bar
        plugins={[bar3DExtrudePlugin]}
        data={{
          labels,
          datasets: [
            {
              label,
              data: values,
              borderColor: color,
              backgroundColor: (ctx) => makeBar3DFaceGradient(ctx, color),
              borderRadius: 4,
              maxBarThickness: 26,
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 10, right: 10 } },
          animation: {
            duration: 850,
            easing: 'easeOutBack',
          },
          plugins: {
            legend: { display: false },
            tooltip: premiumTooltip,
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: '#64748b', font: { size: 10, weight: 600 } } },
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
  cutout = '70%',
  borderRadius = 6,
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
  const colors = customColors ?? ['#2563eb', '#97F827', '#7c3aed', '#0ea5e9', '#f59e0b', '#14b8a6', '#16a34a'];
  return (
    <div className="position-relative chart-3d-donut-wrap" style={{ height }}>
      <Doughnut
        plugins={[doughnut3DRingPlugin]}
        data={{
          labels,
          datasets: [
            {
              data: values,
              backgroundColor: labels.map((_, i) => colors[i % colors.length]),
              hoverOffset: 7,
              borderWidth: 0,
              borderRadius,
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          cutout,
          layout: { padding: 6 },
          animation: {
            animateRotate: true,
            animateScale: true,
            duration: 1050,
            easing: 'easeOutBack',
          },
          plugins: {
            tooltip: premiumTooltip,
            legend: {
              display: showLegend,
              position: 'bottom',
              labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 9, font: { size: 10, weight: 600 } },
            },
          },
        }}
      />
      {centerLabel && (
        <div className="donut-center donut-center-3d">
          <div className="donut-value">{centerLabel}</div>
          {centerSub && <div className="donut-sub">{centerSub}</div>}
        </div>
      )}
    </div>
  );
}

/** Multi-series 3D grouped bar chart. */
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
    <div className="chart-3d-card-frame" style={{ height }}>
      <Bar
        plugins={[bar3DExtrudePlugin]}
        data={{
          labels,
          datasets: series.map((s) => ({
            label: s.label,
            data: s.values,
            borderColor: s.color,
            backgroundColor: (ctx) => makeBar3DFaceGradient(ctx, s.color),
            borderRadius: 4,
            borderSkipped: false,
            maxBarThickness: 16,
            barPercentage: 0.72,
            categoryPercentage: 0.65,
          })),
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 10, right: 10 } },
          animation: {
            duration: 900,
            easing: 'easeOutBack',
          },
          plugins: {
            tooltip: premiumTooltip,
            legend: {
              display: showLegend,
              position: 'top',
              align: 'end',
              labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 7, boxHeight: 7, font: { size: 11, weight: 600 }, color: '#64748b' },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: '#64748b', font: { size: 11, weight: 600 } } },
            y: { beginAtZero: true, ticks: { precision: 0, color: '#64748b', font: { size: 10 } }, grid: { color: 'rgba(100,116,139,0.12)' } },
          },
        }}
      />
    </div>
  );
}

/**
 * Multi-series Productivity Chart — now powered by the Real 3D Animated Isometric & Ribbon Engine!
 */
export function MultiLineChart({
  labels,
  series,
  height = 260,
  defaultMode = 'towers',
}: {
  labels: string[];
  series: ChartSeries[];
  height?: number;
  defaultMode?: 'towers' | 'wave';
}) {
  return (
    <Productivity3DChart
      labels={labels}
      series={series}
      height={height}
      defaultMode={defaultMode}
    />
  );
}
