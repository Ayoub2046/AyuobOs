import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon?: string;
  title: string;
  message?: string;
  action?: ReactNode;
}

export default function EmptyState({ icon = 'bi-inbox', title, message, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <i className={`bi ${icon}`} aria-hidden="true" />
      <h5>{title}</h5>
      {message && <p>{message}</p>}
      {action}
    </div>
  );
}
