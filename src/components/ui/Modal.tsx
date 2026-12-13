import { useEffect, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  footer?: ReactNode;
}

export default function Modal({ open, onClose, title, children, size = 'md', footer }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose(); }
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);

  if (!open) return null;

  const sizeClass = size === 'sm' ? 'modal-sm' : size === 'lg' ? 'modal-lg' : size === 'xl' ? 'modal-xl' : '';

  return (
    <div className="modal d-block" role="dialog" aria-modal="true" aria-labelledby="ayuob-modal-title" tabIndex={-1}>
      <div className="modal-backdrop show" onClick={onClose} />
      <div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable ${sizeClass}`} style={{ zIndex: 1055, position: 'relative' }}>
        <div className="modal-content card-ayuob">
          <div className="modal-header border-ayuob">
            <h5 className="modal-title" id="ayuob-modal-title">{title}</h5>
            <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
          </div>
          <div className="modal-body">{children}</div>
          {footer && <div className="modal-footer border-ayuob">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
