import type { ReactNode } from 'react';

export type PastelVariant = 'blue' | 'green' | 'purple' | 'amber' | 'red';

interface PastelStatCardProps {
  variant: PastelVariant;
  icon: string;
  value: ReactNode;
  label: string;
  badge?: string;
  sublabel?: string;
}

const waveColors: Record<PastelVariant, string> = {
  blue: '#3b82f6',
  green: '#22c55e',
  purple: '#8b5cf6',
  amber: '#f59e0b',
  red: '#ef4444',
};

/** Light-tinted KPI stat card matching AYUOB OS sub-dashboard mockups. */
export default function PastelStatCard({ variant, icon, value, label, badge, sublabel }: PastelStatCardProps) {
  const stroke = waveColors[variant];
  const gradId = `pastel-wave-${variant}`;

  return (
    <div className={`stat-pastel stat-pastel-${variant} h-100`}>
      <div className="d-flex align-items-center gap-3 position-relative" style={{ zIndex: 1 }}>
        <span className="stat-pastel-ico" aria-hidden="true">
          <i className={`bi ${icon}`} />
        </span>
        <div className="min-w-0 flex-grow-1">
          <div className="d-flex align-items-start justify-content-between gap-2">
            <div className="stat-pastel-val">{value}</div>
            {badge && <span className="stat-pastel-badge">{badge}</span>}
          </div>
          <div className="stat-pastel-lbl text-truncate">{label}</div>
          {sublabel && <div className="stat-pastel-sub text-truncate">{sublabel}</div>}
        </div>
      </div>
      <svg className="stat-pastel-wave" viewBox="0 0 240 44" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d="M90 42 C 122 38, 134 14, 164 24 S 206 28, 240 6 L 240 44 L 90 44 Z" fill={`url(#${gradId})`} />
        <path d="M90 42 C 122 38, 134 14, 164 24 S 206 28, 240 6" fill="none" stroke={stroke} strokeWidth="2" opacity="0.65" />
      </svg>
    </div>
  );
}
