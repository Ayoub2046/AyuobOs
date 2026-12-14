import { useCallback, useEffect, useState } from 'react';
import Modal from '../ui/Modal';
import { api } from '../../services/api';
import { useToast } from '../ui/Toast';

interface CalendarSyncData {
  token: string;
  default_reminder_minutes: number;
  include_tasks: boolean;
  httpsUrl: string;
  webcalUrl: string;
  googleSubscribeUrl: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
}

const REMINDER_OPTIONS = [
  { value: 0, label: 'At exact event time (0 min)' },
  { value: 5, label: '5 minutes before' },
  { value: 10, label: '10 minutes before' },
  { value: 15, label: '15 minutes before (Recommended)' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 1440, label: '1 day before' },
];

type GuideTab = 'iphone' | 'android' | 'outlook';

export default function PhoneCalendarSyncModal({ open, onClose }: Props) {
  const toast = useToast();
  const [config, setConfig] = useState<CalendarSyncData | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [guideTab, setGuideTab] = useState<GuideTab>('iphone');
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>('default');

  const loadConfig = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.get<CalendarSyncData>('/api/calendar/sync/config');
      setConfig(data);
    } catch (err) {
      toast.error('Could not load phone sync settings', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!open) return;
    void loadConfig();
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotifPerm(Notification.permission);
    } else {
      setNotifPerm('unsupported');
    }
  }, [open, loadConfig]);

  async function updateSyncPrefs(patch: { default_reminder_minutes?: number; include_tasks?: boolean }) {
    if (!config) return;
    try {
      setSaving(true);
      const updated = await api.patch<CalendarSyncData>('/api/calendar/sync/config', patch);
      setConfig(updated);
      toast.success('Phone reminder preferences saved', 'Your phone calendar feed updates automatically.');
    } catch (err) {
      toast.error('Could not save settings', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function regenerateLink() {
    try {
      setRotating(true);
      const updated = await api.post<CalendarSyncData>('/api/calendar/sync/regenerate', {});
      setConfig(updated);
      toast.success('New private calendar link created', 'Previous link has been revoked for your security.');
    } catch (err) {
      toast.error('Could not regenerate link', err instanceof Error ? err.message : undefined);
    } finally {
      setRotating(false);
    }
  }

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Calendar link copied!', 'Paste it into Google Calendar, Apple Calendar, or Outlook.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('Could not copy automatically — please copy from the box below.');
    }
  }

  async function enableBrowserNotifications() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPerm(perm);
      if (perm === 'granted') {
        toast.success('Live device alerts enabled!', 'You will receive on-time reminders while using AYUOB OS.');
      } else {
        toast.info('Notifications blocked in browser settings', 'You can enable them anytime in site permissions.');
      }
    } catch {
      /* ignore */
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Connect Phone Calendar & Reminders" size="lg">
      {loading && !config ? (
        <div className="py-5 text-center text-muted-ayuob small">
          <span className="spinner-border spinner-border-sm me-2" />
          Preparing your private phone calendar feed…
        </div>
      ) : config ? (
        <div className="d-flex flex-column gap-3">
          {/* Hero Explanation */}
          <div
            className="rounded-4 p-3 d-flex align-items-start gap-3"
            style={{
              background: 'linear-gradient(135deg, rgba(151, 248, 39, 0.16) 0%, rgba(37, 99, 235, 0.08) 100%)',
              border: '1px solid rgba(101, 163, 13, 0.3)',
            }}
          >
            <span
              className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: 44, height: 44, background: '#0c2444', color: '#a3f22b', fontSize: '1.35rem' }}
            >
              <i className="bi bi-phone-vibrate-fill" />
            </span>
            <div className="min-w-0">
              <div className="fw-bold small mb-1">Auto-Sync AYUOB OS Schedule to Your Phone with Reminders</div>
              <div className="text-muted-ayuob" style={{ fontSize: '0.78rem' }}>
                Subscribe once on your <strong>iPhone</strong> or <strong>Android</strong> phone. Every event you add or import from Excel/CSV syncs automatically with native phone alarms (<code>VALARM</code>) at your chosen reminder time.
              </div>
            </div>
          </div>

          {/* 1. Reminder & Sync Preferences */}
          <div className="p-3 rounded-4 border border-ayuob" style={{ background: 'var(--ayuob-soft)' }}>
            <div className="fw-bold small mb-2 d-flex align-items-center gap-2">
              <i className="bi bi-bell-fill text-warning" />
              <span>1. Phone Reminder Settings</span>
            </div>
            <div className="row g-3 align-items-center">
              <div className="col-12 col-md-6">
                <label className="form-label small fw-semibold mb-1" htmlFor="sync-rem-mins">
                  Default Reminder Time
                </label>
                <select
                  id="sync-rem-mins"
                  className="form-select form-select-sm"
                  disabled={saving}
                  value={config.default_reminder_minutes}
                  onChange={(e) => void updateSyncPrefs({ default_reminder_minutes: Number(e.target.value) })}
                >
                  {REMINDER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <div className="text-muted-ayuob mt-1" style={{ fontSize: '0.7rem' }}>
                  Per-event reminders (from Add Event or Excel import) automatically override this default.
                </div>
              </div>

              <div className="col-12 col-md-6">
                <label
                  className="d-flex align-items-center justify-content-between gap-2 p-2 px-3 rounded-3 bg-body border border-ayuob mb-0"
                  style={{ cursor: 'pointer' }}
                >
                  <div className="min-w-0">
                    <div className="small fw-semibold">Include Task Deadlines</div>
                    <div className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>
                      Also alert on your phone when pending tasks are due.
                    </div>
                  </div>
                  <span className="form-check form-switch m-0 flex-shrink-0">
                    <input
                      type="checkbox"
                      className="form-check-input notif-switch"
                      disabled={saving}
                      checked={config.include_tasks}
                      onChange={(e) => void updateSyncPrefs({ include_tasks: e.target.checked })}
                    />
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* 2. One-Tap Connect Buttons */}
          <div>
            <div className="fw-bold small mb-2 d-flex align-items-center gap-2">
              <i className="bi bi-link-45deg text-primary" />
              <span>2. Connect Your Phone (1-Tap Subscribe)</span>
            </div>
            <div className="row g-2">
              <div className="col-12 col-md-4">
                <a
                  href={config.webcalUrl}
                  className="btn btn-dark w-100 rounded-4 py-2 px-3 d-flex align-items-center justify-content-center gap-2 text-decoration-none fw-semibold small"
                >
                  <i className="bi bi-apple fs-5" />
                  <span>iPhone / Apple Cal</span>
                </a>
              </div>
              <div className="col-12 col-md-4">
                <a
                  href={config.googleSubscribeUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="btn btn-primary w-100 rounded-4 py-2 px-3 d-flex align-items-center justify-content-center gap-2 text-decoration-none fw-semibold small"
                >
                  <i className="bi bi-google fs-6" />
                  <span>Android / Google Cal</span>
                </a>
              </div>
              <div className="col-12 col-md-4">
                <a
                  href={config.httpsUrl}
                  download="ayuob-os-schedule.ics"
                  className="btn btn-accent w-100 rounded-4 py-2 px-3 d-flex align-items-center justify-content-center gap-2 text-decoration-none fw-bold small"
                >
                  <i className="bi bi-download" />
                  <span>Download .ics File</span>
                </a>
              </div>
            </div>
          </div>

          {/* 3. Private Subscription Feed URL */}
          <div className="p-3 rounded-4 border border-ayuob bg-body">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
              <label className="small fw-bold mb-0" htmlFor="cal-feed-url">
                Your Private Live Calendar Feed URL
              </label>
              <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none text-danger fw-semibold"
                style={{ fontSize: '0.73rem' }}
                disabled={rotating}
                onClick={() => void regenerateLink()}
              >
                <i className="bi bi-arrow-clockwise me-1" />
                {rotating ? 'Regenerating…' : 'Regenerate Secret Link'}
              </button>
            </div>
            <div className="input-group input-group-sm">
              <input
                id="cal-feed-url"
                type="text"
                readOnly
                className="form-control font-monospace"
                value={config.httpsUrl}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                className="btn btn-primary-ayuob px-3 fw-semibold"
                onClick={() => void copyUrl(config.httpsUrl)}
              >
                <i className={`bi ${copied ? 'bi-check-lg' : 'bi-clipboard'} me-1`} />
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <div className="text-muted-ayuob mt-1" style={{ fontSize: '0.7rem' }}>
              Keep this link private — it belongs only to your account and never includes other users&apos; schedules.
            </div>
          </div>

          {/* 4. Step-by-Step Phone Setup Guide */}
          <div className="p-3 rounded-4 border border-ayuob" style={{ background: 'var(--ayuob-soft)' }}>
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
              <span className="small fw-bold">Quick Phone Setup Guide</span>
              <div className="d-flex flex-wrap gap-1">
                {([
                  ['iphone', 'iPhone (iOS)'],
                  ['android', 'Android (Google)'],
                  ['outlook', 'Samsung / Outlook'],
                ] as [GuideTab, string][]).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`filter-chip ${guideTab === key ? 'active' : ''}`}
                    style={{ fontSize: '0.7rem', padding: '3px 10px' }}
                    onClick={() => setGuideTab(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {guideTab === 'iphone' && (
              <ol className="small mb-0 ps-3 d-flex flex-column gap-1 text-muted-ayuob">
                <li>Tap <strong>iPhone / Apple Cal</strong> above on your iPhone (or copy the link → <em>Settings → Calendar → Accounts → Add Account → Other → Add Subscribed Calendar</em>).</li>
                <li>Tap <strong>Subscribe</strong> and make sure <strong>Remove Alerts</strong> is turned <strong>OFF</strong> so iPhone rings every reminder!</li>
                <li>Your AYUOB OS events &amp; reminders now sync automatically to Apple Calendar &amp; Lock Screen.</li>
              </ol>
            )}
            {guideTab === 'android' && (
              <ol className="small mb-0 ps-3 d-flex flex-column gap-1 text-muted-ayuob">
                <li>Tap <strong>Android / Google Cal</strong> above (or open Google Calendar on desktop → <em>Other Calendars (+) → From URL</em> and paste your private link).</li>
                <li>Open the <strong>Google Calendar app</strong> on your Android phone → Menu → enable <strong>AYUOB OS Schedule</strong>.</li>
                <li>In Google Calendar settings for this calendar, verify notifications are ON to get phone alerts at your exact schedule time.</li>
              </ol>
            )}
            {guideTab === 'outlook' && (
              <ol className="small mb-0 ps-3 d-flex flex-column gap-1 text-muted-ayuob">
                <li>Copy your Private Live Calendar Feed URL above.</li>
                <li>In <strong>Outlook</strong> (Web/Mobile) go to <em>Add Calendar → Subscribe from web</em> and paste the link (or tap <strong>Download .ics File</strong> on Samsung Calendar to import instantly).</li>
                <li>All events include built-in reminder alarms (<code>VALARM</code>) and recurring rules (<code>RRULE</code>).</li>
              </ol>
            )}
          </div>

          {/* 5. In-App / PWA Push Alert Toggle */}
          {notifPerm !== 'unsupported' && (
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 p-2 px-3 rounded-3 border border-ayuob bg-body">
              <div className="d-flex align-items-center gap-2 small">
                <i className={`bi ${notifPerm === 'granted' ? 'bi-bell-fill text-success' : 'bi-bell text-primary'}`} />
                <span>
                  <strong>In-App PWA Device Reminders:</strong>{' '}
                  {notifPerm === 'granted'
                    ? 'Active — alerts pop up before your scheduled events.'
                    : 'Enable browser/PWA alerts on this phone or computer.'}
                </span>
              </div>
              {notifPerm === 'granted' ? (
                <span className="badge rounded-pill bg-success-subtle text-success-emphasis">Enabled ✓</span>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold"
                  onClick={() => void enableBrowserNotifications()}
                >
                  Enable Alerts
                </button>
              )}
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
