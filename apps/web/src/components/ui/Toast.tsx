import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

export type ToastKind = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id: number;
  kind: ToastKind;
  title: string;
  message?: string;
}

export interface ToastApi {
  toast: (kind: ToastKind, title: string, message?: string) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
  warning: (title: string, message?: string) => void;
}

// A tiny global store keeps toasts working from any component position in
// the tree (including components that render the provider themselves) and
// stays safe during Astro's server rendering.
let toasts: ToastMessage[] = [];
let nextId = 1;
const listeners = new Set<(items: ToastMessage[]) => void>();

function emit() {
  for (const listener of listeners) listener([...toasts]);
}

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function pushToast(kind: ToastKind, title: string, message?: string) {
  const id = nextId++;
  toasts = [...toasts, { id, kind, title, message }];
  emit();
  setTimeout(() => dismissToast(id), 4500);
}

const noop = () => undefined;

export function useToast(): ToastApi {
  return useMemo<ToastApi>(() => ({
    toast: pushToast,
    success: (title, message) => pushToast('success', title, message),
    error: (title, message) => pushToast('error', title, message),
    info: (title, message) => pushToast('info', title, message),
    warning: (title, message) => pushToast('warning', title, message),
  }), []);
}

const icons: Record<ToastKind, string> = {
  success: 'bi-check-circle-fill text-success',
  error: 'bi-x-circle-fill text-danger',
  info: 'bi-info-circle-fill text-primary',
  warning: 'bi-exclamation-triangle-fill text-warning',
};

const borders: Record<ToastKind, string> = {
  success: 'border-success', error: 'border-danger', info: 'border-primary', warning: 'border-warning',
};

export function ToastStack() {
  const [items, setItems] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const listener = (next: ToastMessage[]) => setItems(next);
    listeners.add(listener);
    listener(toasts);
    return () => { listeners.delete(listener); };
  }, []);

  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="true">
      {items.map((t) => (
        <div key={t.id} className={`toast show border-0 shadow-sm bg-body border-start border-4 ${borders[t.kind]}`} role="alert">
          <div className="toast-body d-flex align-items-start gap-2">
            <i className={`bi ${icons[t.kind]} mt-1`} />
            <div className="flex-grow-1">
              <div className="fw-semibold">{t.title}</div>
              {t.message && <div className="small text-muted-ayuob">{t.message}</div>}
            </div>
            <button type="button" className="btn-close btn-sm" aria-label="Close" onClick={() => dismissToast(t.id)} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <ToastStack />
    </>
  );
}
