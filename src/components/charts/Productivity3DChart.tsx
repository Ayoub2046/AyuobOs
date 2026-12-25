import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ChartSeries } from './index';

export type Chart3DMode = 'towers' | 'wave';

export interface Productivity3DChartProps {
  labels: string[];
  series: ChartSeries[];
  height?: number;
  defaultMode?: Chart3DMode;
  showSummaryStrip?: boolean;
  unitBySeries?: Record<string, string>;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 56, g: 189, b: 248 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function shadeHex(hex: string, factor: number): string {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  if (factor >= 0) {
    return `rgb(${clamp(r + (255 - r) * factor)}, ${clamp(g + (255 - g) * factor)}, ${clamp(b + (255 - b) * factor)})`;
  }
  const f = 1 + factor;
  return `rgb(${clamp(r * f)}, ${clamp(g * f)}, ${clamp(b * f)})`;
}

function rgbaHex(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Build a smooth cubic Bezier SVG path through 2D points. */
function buildSmoothSpline(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const tension = 0.22;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export default function Productivity3DChart({
  labels,
  series,
  height = 285,
  defaultMode = 'towers',
  showSummaryStrip = true,
  unitBySeries = {},
}: Productivity3DChartProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<Chart3DMode>(defaultMode);
  const [hiddenSeries, setHiddenSeries] = useState<Set<string>>(() => new Set());
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [introProgress, setIntroProgress] = useState(0);

  // Smooth spring rise animation whenever data, labels, or mode changes
  const animSignature = useMemo(
    () => `${mode}:${labels.length}:${series.map((s) => s.values.join(',')).join('|')}`,
    [mode, labels.length, series],
  );

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const duration = 820;
    setIntroProgress(0);

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Smooth overshoot spring curve
      const c1 = 1.35;
      const c3 = c1 + 1;
      const eased = t === 1 ? 1 : Math.min(1.04, 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
      setIntroProgress(Math.max(0, eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animSignature]);

  const activeSeries = useMemo(() => {
    const filtered = series.filter((s) => !hiddenSeries.has(s.label));
    return filtered.length > 0 ? filtered : series;
  }, [series, hiddenSeries]);

  function toggleSeries(label: string) {
    setHiddenSeries((prev) => {
      const next = new Set(prev);
      if (next.has(label)) {
        next.delete(label);
      } else if (next.size < series.length - 1) {
        next.add(label);
      } else {
        // Reset all visible if clicking the last active one
        next.clear();
      }
      return next;
    });
  }

  // Downsample if labels > 16 in 3D Towers mode? No, up to 31 bars fits cleanly in 760px SVG viewBox!
  const count = Math.max(1, labels.length);
  const maxVal = useMemo(() => {
    let m = 0;
    for (const s of activeSeries) {
      for (const v of s.values) {
        if (Number(v) > m) m = Number(v);
      }
    }
    return m <= 0 ? 4 : m;
  }, [activeSeries]);

  const niceMax = useMemo(() => {
    if (maxVal <= 4) return 4;
    if (maxVal <= 10) return Math.ceil(maxVal / 2) * 2;
    return Math.ceil(maxVal / 4) * 4;
  }, [maxVal]);

  // Summary metrics per series + peak day
  const summaryCards = useMemo(() => {
    return series.map((s) => {
      const total = Math.round(s.values.reduce((acc, v) => acc + (Number(v) || 0), 0) * 10) / 10;
      let peakVal = 0;
      let peakLabel = labels[0] ?? '—';
      s.values.forEach((v, i) => {
        if (Number(v) >= peakVal) {
          peakVal = Number(v);
          peakLabel = labels[i] ?? peakLabel;
        }
      });
      const unit = unitBySeries[s.label] ?? (s.label.toLowerCase().includes('hour') ? 'h' : '');
      return {
        label: s.label,
        color: s.color,
        total,
        unit,
        peakVal: Math.round(peakVal * 10) / 10,
        peakLabel,
        muted: hiddenSeries.has(s.label),
      };
    });
  }, [series, labels, unitBySeries, hiddenSeries]);

  // SVG Virtual Stage Geometry
  const W = 760;
  const H = 290;
  const padL = 44;
  const padR = 28;
  const padT = 30;
  const padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const baseY = padT + plotH;

  // Isometric 3D extrusion vector (up-right depth)
  const depthX = count > 18 ? 6 : count > 10 ? 9 : 12;
  const depthY = count > 18 ? 5 : count > 10 ? 7 : 9;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({
    val: Math.round(niceMax * f * 10) / 10,
    y: baseY - plotH * f,
  }));

  const slotW = plotW / count;
  const labelStride = count > 20 ? 4 : count > 12 ? 2 : 1;

  function handlePointerMove(e: React.MouseEvent<HTMLDivElement>) {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    setTilt({
      rx: Math.max(-6, Math.min(6, -ny * 4.5)),
      ry: Math.max(-7, Math.min(7, nx * 5.5)),
    });
  }

  function handlePointerLeave() {
    setTilt({ rx: 0, ry: 0 });
    setHoverIdx(null);
  }

  const hoveredLabel = hoverIdx !== null ? labels[hoverIdx] : null;

  return (
    <div className="p3d-studio">
      {/* Top Interactive Series & 3D Mode Controls */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        {showSummaryStrip ? (
          <div className="d-flex flex-wrap align-items-center gap-2">
            {summaryCards.map((sc) => (
              <button
                key={sc.label}
                type="button"
                className={`p3d-series-pill ${sc.muted ? 'is-muted' : ''}`}
                onClick={() => toggleSeries(sc.label)}
                title={`Click to toggle ${sc.label} · Peak: ${sc.peakVal}${sc.unit} (${sc.peakLabel})`}
              >
                <span
                  className="p3d-series-orb"
                  style={{
                    background: `radial-gradient(circle at 32% 30%, #ffffff, ${sc.color} 60%, ${shadeHex(sc.color, -0.35)})`,
                    boxShadow: sc.muted ? 'none' : `0 0 10px ${rgbaHex(sc.color, 0.65)}`,
                  }}
                />
                <span className="p3d-series-name">{sc.label}</span>
                <span className="p3d-series-val" style={{ color: sc.color }}>
                  {sc.total}{sc.unit}
                </span>
              </button>
            ))}
          </div>
        ) : <div />}

        <div className="p3d-mode-switch" role="group" aria-label="3D visualization style">
          <button
            type="button"
            className={`p3d-mode-btn ${mode === 'towers' ? 'active' : ''}`}
            onClick={() => setMode('towers')}
            title="Real 3D Isometric Prism Columns"
          >
            <i className="bi bi-box-fill" />
            <span>3D Towers</span>
          </button>
          <button
            type="button"
            className={`p3d-mode-btn ${mode === 'wave' ? 'active' : ''}`}
            onClick={() => setMode('wave')}
            title="3D Extruded Neon Ribbon Waves"
          >
            <i className="bi bi-soundwave" />
            <span>3D Wave</span>
          </button>
        </div>
      </div>

      {/* 3D Perspective Stage */}
      <div
        ref={stageRef}
        className="p3d-stage-outer"
        style={{ minHeight: height }}
        onMouseMove={handlePointerMove}
        onMouseLeave={handlePointerLeave}
      >
        <div
          className="p3d-stage-inner"
          style={{
            transform: `perspective(1100px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
          }}
        >
          {/* Ambient Volumetric Glows */}
          <div className="p3d-ambient-orb p3d-ambient-a" aria-hidden="true" />
          <div className="p3d-ambient-orb p3d-ambient-b" aria-hidden="true" />
          <div className="p3d-grid-sheen" aria-hidden="true" />

          {/* Floating Holographic 3D Tooltip when hovering a day */}
          {hoverIdx !== null && hoveredLabel && (
            <div
              className="p3d-holo-tooltip"
              style={{
                left: `${Math.min(82, Math.max(18, ((hoverIdx + 0.5) / count) * 100))}%`,
              }}
            >
              <div className="p3d-holo-title">
                <i className="bi bi-stars text-warning me-1" />
                {hoveredLabel}
              </div>
              <div className="d-flex flex-column gap-1">
                {activeSeries.map((s) => {
                  const raw = Number(s.values[hoverIdx] ?? 0);
                  const val = Math.round(raw * 10) / 10;
                  const unit = unitBySeries[s.label] ?? (s.label.toLowerCase().includes('hour') ? 'h' : '');
                  return (
                    <div key={s.label} className="d-flex align-items-center justify-content-between gap-3">
                      <span className="d-inline-flex align-items-center gap-1" style={{ fontSize: '0.68rem', color: 'rgba(226,232,240,0.9)' }}>
                        <span className="rounded-circle" style={{ width: 7, height: 7, background: s.color, boxShadow: `0 0 6px ${s.color}` }} />
                        {s.label}
                      </span>
                      <strong style={{ fontSize: '0.73rem', color: '#ffffff' }}>
                        {val}{unit}
                      </strong>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Main Crisp Vector 3D Scene */}
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="p3d-svg"
            style={{ height }}
            role="img"
            aria-label="3D Animated Productivity Chart"
          >
            <defs>
              {/* Soft Neon Glow Filter */}
              <filter id={`glow-${uid}`} x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              {/* Floor Perspective Gradient */}
              <linearGradient id={`floor-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(56, 189, 248, 0.16)" />
                <stop offset="100%" stopColor="rgba(15, 23, 42, 0.04)" />
              </linearGradient>

              {/* Dynamic Per-Series 3D Face Gradients */}
              {activeSeries.map((s, sIdx) => (
                <g key={`defs-${sIdx}`}>
                  {/* Front Lit Prism Face */}
                  <linearGradient id={`front-${uid}-${sIdx}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={shadeHex(s.color, 0.25)} />
                    <stop offset="45%" stopColor={s.color} />
                    <stop offset="100%" stopColor={shadeHex(s.color, -0.35)} />
                  </linearGradient>
                  {/* Extruded Right Shaded 3D Wall */}
                  <linearGradient id={`side-${uid}-${sIdx}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor={shadeHex(s.color, -0.15)} />
                    <stop offset="100%" stopColor={shadeHex(s.color, -0.55)} />
                  </linearGradient>
                  {/* Specular Top 3D Cap */}
                  <linearGradient id={`top-${uid}-${sIdx}`} x1="0" y1="1" x2="1" y2="0">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
                    <stop offset="45%" stopColor={shadeHex(s.color, 0.42)} />
                    <stop offset="100%" stopColor={s.color} />
                  </linearGradient>
                  {/* 3D Wave Curtain Fill */}
                  <linearGradient id={`wave-area-${uid}-${sIdx}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={s.color} stopOpacity="0.46" />
                    <stop offset="65%" stopColor={s.color} stopOpacity="0.12" />
                    <stop offset="100%" stopColor={s.color} stopOpacity="0.0" />
                  </linearGradient>
                </g>
              ))}
            </defs>

            {/* 3D Isometric Back Wall & Grid Lines */}
            {yTicks.map((t, idx) => (
              <g key={`grid-${idx}`}>
                {/* Left 3D depth connector */}
                <line
                  x1={padL}
                  y1={t.y}
                  x2={padL + depthX}
                  y2={t.y - depthY}
                  stroke="rgba(148, 163, 184, 0.18)"
                  strokeWidth="1"
                />
                {/* Back wall horizontal grid line */}
                <line
                  x1={padL + depthX}
                  y1={t.y - depthY}
                  x2={padL + plotW + depthX}
                  y2={t.y - depthY}
                  stroke={idx === 0 ? 'rgba(148, 163, 184, 0.34)' : 'rgba(148, 163, 184, 0.13)'}
                  strokeDasharray={idx === 0 ? undefined : '4 5'}
                  strokeWidth="1"
                />
                {/* Y-Axis Label */}
                <text
                  x={padL - 10}
                  y={t.y + 3}
                  textAnchor="end"
                  fill="rgba(148, 163, 184, 0.85)"
                  fontSize="10.5"
                  fontWeight="600"
                >
                  {t.val}
                </text>
              </g>
            ))}

            {/* 3D Isometric Floor Platform */}
            <polygon
              points={`${padL},${baseY} ${padL + depthX},${baseY - depthY} ${padL + plotW + depthX},${baseY - depthY} ${padL + plotW},${baseY}`}
              fill={`url(#floor-${uid})`}
              stroke="rgba(56, 189, 248, 0.24)"
              strokeWidth="1"
            />

            {/* Perspective Floor Depth Ribs */}
            {labels.map((_, i) => {
              if (i % labelStride !== 0) return null;
              const x = padL + i * slotW + slotW * 0.5;
              return (
                <line
                  key={`rib-${i}`}
                  x1={x}
                  y1={baseY}
                  x2={x + depthX}
                  y2={baseY - depthY}
                  stroke="rgba(148, 163, 184, 0.14)"
                  strokeWidth="1"
                />
              );
            })}

            {/* Hover Vertical Laser Spotlight Beam */}
            {hoverIdx !== null && (
              <g>
                <rect
                  x={padL + hoverIdx * slotW + 2}
                  y={padT - depthY}
                  width={Math.max(6, slotW - 4)}
                  height={plotH + depthY}
                  rx="8"
                  fill="rgba(151, 248, 39, 0.08)"
                  stroke="rgba(151, 248, 39, 0.26)"
                  strokeDasharray="3 3"
                />
              </g>
            )}

            {/* ==================== MODE 1: REAL 3D ISOMETRIC PRISM TOWERS ==================== */}
            {mode === 'towers' && (
              <g>
                {labels.map((lbl, i) => {
                  const sCount = activeSeries.length;
                  const groupW = Math.min(54, slotW * 0.74);
                  const gap = sCount > 1 ? Math.min(4, groupW * 0.08) : 0;
                  const barW = Math.max(5, (groupW - gap * (sCount - 1)) / sCount);
                  const groupStartX = padL + i * slotW + (slotW - groupW) / 2;
                  const isHovered = hoverIdx === i;

                  // Stagger each column slightly for wave-in 3D entrance
                  const staggerDelay = (i / Math.max(1, count - 1)) * 0.22;
                  const localProg = Math.max(0, Math.min(1.04, (introProgress - staggerDelay) / (1 - staggerDelay)));

                  return (
                    <g key={`col-${lbl}-${i}`}>
                      {activeSeries.map((s, sIdx) => {
                        const rawVal = Math.max(0, Number(s.values[i] ?? 0));
                        const ratio = Math.min(1, rawVal / niceMax);
                        // Give zero values a subtle 3px 3D glass pedestal tile on the floor so every slot looks 3D!
                        const targetH = rawVal > 0 ? Math.max(10, ratio * plotH) : 3.5;
                        const h = targetH * localProg;
                        const liftY = isHovered ? -5 : 0;

                        const x = groupStartX + sIdx * (barW + gap);
                        const yTop = baseY - h + liftY;
                        const yBot = baseY + liftY;
                        const dx = Math.min(depthX, barW * 0.62);
                        const dy = Math.min(depthY, barW * 0.48);

                        return (
                          <g
                            key={`prism-${s.label}-${i}`}
                            style={{ transition: 'transform 0.2s ease' }}
                          >
                            {/* 3D Floor Glow Reflection under active towers */}
                            {rawVal > 0 && (
                              <ellipse
                                cx={x + barW * 0.5 + dx * 0.3}
                                cy={baseY + 3}
                                rx={barW * 0.68}
                                ry={3.5}
                                fill={rgbaHex(s.color, isHovered ? 0.55 : 0.28)}
                              />
                            )}

                            {/* Front 3D Prism Face */}
                            <rect
                              x={x}
                              y={yTop}
                              width={barW}
                              height={Math.max(1, yBot - yTop)}
                              rx={1.5}
                              fill={`url(#front-${uid}-${sIdx})`}
                              opacity={rawVal > 0 ? 0.96 : 0.32}
                            />

                            {/* Glass Specular Edge Stripe on Front Left */}
                            {rawVal > 0 && barW >= 7 && (
                              <rect
                                x={x + 1}
                                y={yTop + 1}
                                width={Math.max(1.2, barW * 0.16)}
                                height={Math.max(1, yBot - yTop - 2)}
                                fill="rgba(255, 255, 255, 0.28)"
                              />
                            )}

                            {/* Right Extruded 3D Side Wall */}
                            <polygon
                              points={`${x + barW},${yTop} ${x + barW + dx},${yTop - dy} ${x + barW + dx},${yBot - dy} ${x + barW},${yBot}`}
                              fill={`url(#side-${uid}-${sIdx})`}
                              opacity={rawVal > 0 ? 0.95 : 0.26}
                            />

                            {/* Top 3D Isometric Diamond/Parallelogram Cap */}
                            <polygon
                              points={`${x},${yTop} ${x + dx},${yTop - dy} ${x + barW + dx},${yTop - dy} ${x + barW},${yTop}`}
                              fill={`url(#top-${uid}-${sIdx})`}
                              opacity={rawVal > 0 ? 1 : 0.38}
                            />

                            {/* Glowing Crown Orb on Hovered or High Towers */}
                            {rawVal > 0 && (isHovered || ratio >= 0.72) && (
                              <circle
                                cx={x + barW * 0.5 + dx * 0.5}
                                cy={yTop - dy * 0.5 - 5}
                                r={isHovered ? 3.4 : 2.3}
                                fill="#ffffff"
                                stroke={s.color}
                                strokeWidth="1.6"
                                filter={`url(#glow-${uid})`}
                              />
                            )}
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
              </g>
            )}

            {/* ==================== MODE 2: REAL 3D EXTRUDED RIBBON WAVE ==================== */}
            {mode === 'wave' && (
              <g>
                {activeSeries.map((s, sIdx) => {
                  const pts = labels.map((_, i) => {
                    const rawVal = Math.max(0, Number(s.values[i] ?? 0));
                    const ratio = Math.min(1, rawVal / niceMax);
                    const h = ratio * plotH * Math.min(1, introProgress);
                    return {
                      x: padL + i * slotW + slotW * 0.5,
                      y: baseY - h,
                      val: rawVal,
                    };
                  });
                  const backPts = pts.map((p) => ({ x: p.x + depthX * 0.85, y: p.y - depthY * 0.85 }));
                  const frontLine = buildSmoothSpline(pts);
                  const backLine = buildSmoothSpline(backPts);
                  const areaPath = pts.length > 0
                    ? `${frontLine} L ${pts[pts.length - 1].x.toFixed(2)} ${baseY} L ${pts[0].x.toFixed(2)} ${baseY} Z`
                    : '';

                  // Build 3D Extruded Top Ribbon Band connecting front curve and back offset curve
                  const ribbonPolys = pts.slice(0, -1).map((p, idx) => {
                    const n = pts[idx + 1];
                    const bp = backPts[idx];
                    const bn = backPts[idx + 1];
                    return `${p.x},${p.y} ${bp.x},${bp.y} ${bn.x},${bn.y} ${n.x},${n.y}`;
                  });

                  return (
                    <g key={`wave-${s.label}-${sIdx}`}>
                      {/* Translucent 3D Glass Curtain Under Curve */}
                      {areaPath && (
                        <path d={areaPath} fill={`url(#wave-area-${uid}-${sIdx})`} />
                      )}

                      {/* 3D Extruded Depth Thickness Segments */}
                      {ribbonPolys.map((poly, pIdx) => (
                        <polygon
                          key={`rib-seg-${pIdx}`}
                          points={poly}
                          fill={`url(#top-${uid}-${sIdx})`}
                          opacity="0.62"
                        />
                      ))}

                      {/* Back Depth Edge Spline */}
                      <path
                        d={backLine}
                        fill="none"
                        stroke={shadeHex(s.color, 0.35)}
                        strokeWidth="1.4"
                        strokeOpacity="0.65"
                      />

                      {/* Main Front Glowing Neon Spline */}
                      <path
                        d={frontLine}
                        fill="none"
                        stroke={s.color}
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        filter={`url(#glow-${uid})`}
                      />

                      {/* Animated Energy Comet Traveling Along the 3D Spline */}
                      <path
                        d={frontLine}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeDasharray="22 260"
                        className="p3d-wave-comet"
                      />

                      {/* 3D Floating Data Spheres */}
                      {pts.map((p, i) => {
                        const isHov = hoverIdx === i;
                        if (!isHov && count > 16 && p.val === 0) return null;
                        return (
                          <g key={`orb-${i}`}>
                            {isHov && (
                              <circle
                                cx={p.x}
                                cy={p.y}
                                r={9}
                                fill={rgbaHex(s.color, 0.25)}
                              />
                            )}
                            <circle
                              cx={p.x}
                              cy={p.y}
                              r={isHov ? 5 : p.val > 0 ? 3.5 : 2.2}
                              fill="#ffffff"
                              stroke={s.color}
                              strokeWidth={isHov ? 2.6 : 2}
                            />
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
              </g>
            )}

            {/* X-Axis Labels */}
            {labels.map((lbl, i) => {
              const show = i % labelStride === 0 || i === count - 1 || hoverIdx === i;
              if (!show) return null;
              const x = padL + i * slotW + slotW * 0.5;
              const isHov = hoverIdx === i;
              return (
                <text
                  key={`xlbl-${i}`}
                  x={x}
                  y={baseY + 20}
                  textAnchor="middle"
                  fill={isHov ? '#97f827' : 'rgba(203, 213, 225, 0.85)'}
                  fontSize={isHov ? '11' : '10'}
                  fontWeight={isHov ? '800' : '600'}
                >
                  {lbl}
                </text>
              );
            })}

            {/* Invisible Full-Height Hit Targets for Effortless Hover / Touch Scrubbing */}
            {labels.map((lbl, i) => (
              <rect
                key={`hit-${lbl}-${i}`}
                x={padL + i * slotW}
                y={padT - depthY}
                width={slotW}
                height={plotH + depthY + 28}
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoverIdx(i)}
                onClick={() => setHoverIdx((prev) => (prev === i ? null : i))}
              />
            ))}
          </svg>
        </div>
      </div>
    </div>
  );
}
