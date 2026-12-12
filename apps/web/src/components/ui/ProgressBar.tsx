interface ProgressBarProps {
  value: number;
  label?: string;
  showValue?: boolean;
  height?: number;
  color?: string;
}

export default function ProgressBar({ value, label, showValue = true, height = 8, color }: ProgressBarProps) {
  const pct = Math.max(0, Math.min(100, Math.round(value || 0)));
  return (
    <div className="w-100">
      {(label || showValue) && (
        <div className="d-flex justify-content-between small text-muted-ayuob mb-1">
          <span>{label}</span>
          {showValue && <span>{pct}%</span>}
        </div>
      )}
      <div className="progress" style={{ height }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Progress'}>
        <div className="progress-bar" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}
