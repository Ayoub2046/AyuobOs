import type { ReactNode } from 'react';

export default function ErrorBanner({ error, onRetry, children }: { error: string | null; onRetry?: () => void; children?: ReactNode }) {
  if (!error) return <>{children}</>;
  return (
    <div className="alert alert-danger d-flex justify-content-between align-items-center" role="alert">
      <span><i className="bi bi-exclamation-triangle me-2" />{error}</span>
      {onRetry && <button type="button" className="btn btn-sm btn-outline-danger" onClick={onRetry}>Retry</button>}
    </div>
  );
}
