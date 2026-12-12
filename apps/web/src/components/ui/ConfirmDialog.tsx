import { useState, type ReactNode } from 'react';
import Modal from './Modal';

interface ConfirmDialogProps {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
  trigger: (open: () => void) => ReactNode;
}

/** Confirmation dialog wrapper — required before destructive actions. */
export function ConfirmDialog({ title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, onConfirm, trigger }: ConfirmDialogProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleConfirm() {
    try {
      setBusy(true);
      await onConfirm();
      setOpen(false);
    } catch {
      // Keep the dialog open; the calling page reports the failure via toast.
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {trigger(() => setOpen(true))}
      <Modal open={open} onClose={() => (busy ? undefined : setOpen(false))} title={title} size="sm">
        <p className="text-muted-ayuob small mb-4">{message}</p>
        <div className="d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-outline-secondary btn-sm" disabled={busy} onClick={() => setOpen(false)}>
            {cancelLabel}
          </button>
          <button type="button" className={`btn btn-sm ${danger ? 'btn-danger' : 'btn-primary-ayuob'}`} disabled={busy} onClick={handleConfirm}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </Modal>
    </>
  );
}

/** Hook-style helper for simple confirm flows. */
export function useConfirm() {
  return { ConfirmDialog };
}
