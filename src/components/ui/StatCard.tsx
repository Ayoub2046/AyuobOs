import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: ReactNode;
  icon?: string;
  trend?: ReactNode;
  hint?: string;
}

export default function StatCard({ label, value, icon = 'bi-graph-up', trend, hint }: StatCardProps) {
  return (
    <div className="card-ayuob stat-card h-100">
      <div className="d-flex align-items-start justify-content-between">
        <div>
          <div className="stat-label">{label}</div>
          <div className="stat-value">{value}</div>
          {trend !== undefined ? <div className="stat-trend">{trend}</div> : hint ? <div className="stat-trend">{hint}</div> : null}
        </div>
        <span className="stat-icon" aria-hidden="true"><i className={`bi ${icon}`} /></span>
      </div>
    </div>
  );
}
