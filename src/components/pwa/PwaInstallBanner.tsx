import { useState } from 'react';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import Modal from '../ui/Modal';

/**
 * Floating mobile/desktop PWA install prompt + iOS Add-to-Home-Screen guide.
 * Appears cleanly when installable and dismissed only in memory for the current view.
 */
export default function PwaInstallBanner() {
  const { canInstall, isIos, installed, promptInstall } = usePwaInstall();
  const [dismissed, setDismissed] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  if (installed || dismissed || !canInstall) return null;

  async function handleInstall() {
    const res = await promptInstall();
    if (res === 'ios') setIosGuideOpen(true);
  }

  return (
    <>
      <div className="pwa-install-banner" role="region" aria-label="Install AYUOB OS App">
        <img src="/icons/icon-192.png" alt="AYUOB OS" className="pwa-install-icon" width={40} height={40} />
        <div className="flex-grow-1 min-w-0">
          <div className="fw-bold small text-white text-truncate">Install AYUOB OS App</div>
          <div style={{ fontSize: '0.72rem', color: 'rgba(226,232,240,0.82)' }}>
            {isIos ? 'Add to Home Screen for full-screen mobile access' : 'Fast full-screen experience on phone & desktop'}
          </div>
        </div>
        <button type="button" className="btn btn-accent btn-sm rounded-pill px-3 fw-bold flex-shrink-0" onClick={() => void handleInstall()}>
          <i className="bi bi-download me-1" />Install
        </button>
        <button
          type="button"
          className="btn btn-sm border-0 text-white-50 p-1 flex-shrink-0"
          aria-label="Dismiss install banner"
          onClick={() => setDismissed(true)}
        >
          <i className="bi bi-x-lg" />
        </button>
      </div>

      <Modal open={iosGuideOpen} title="Install AYUOB OS on iPhone / iPad" onClose={() => setIosGuideOpen(false)}>
        <div className="d-flex flex-column gap-3 small">
          <div className="d-flex align-items-center gap-3 p-3 rounded-4 bg-body-tertiary border border-ayuob">
            <img src="/icons/icon-192.png" alt="AYUOB OS" width={48} height={48} className="rounded-3" />
            <div>
              <div className="fw-bold">AYUOB OS</div>
              <div className="text-muted-ayuob">Full-screen app right on your Home Screen</div>
            </div>
          </div>
          <ol className="mb-0 ps-3 d-flex flex-column gap-2">
            <li>Tap the <strong>Share</strong> icon <i className="bi bi-box-arrow-up text-primary" /> in Safari's toolbar.</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong> <i className="bi bi-plus-square text-primary" />.</li>
            <li>Tap <strong>Add</strong> in the top-right corner to launch AYUOB OS like a native app.</li>
          </ol>
          <div className="d-flex justify-content-end">
            <button type="button" className="btn btn-primary-ayuob btn-sm rounded-pill px-4" onClick={() => setIosGuideOpen(false)}>
              Got it
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
