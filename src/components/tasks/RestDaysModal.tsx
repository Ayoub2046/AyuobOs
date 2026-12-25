import { useEffect, useState } from 'react';
import Modal from '../ui/Modal';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../ui/Toast';
import type { RestDaysConfig } from '../../types';
import {
  getNextRestDayInfo,
  getRestDayReason,
  isRestDay,
  localIsoDate,
  normalizeRestDaysConfig,
  REST_DAY_FULL,
  REST_DAY_LABELS,
} from '../../services/restDays';

interface RestDaysModalProps {
  open: boolean;
  onClose: () => void;
  onUpdated?: (config: RestDaysConfig) => void;
}

const WEEKLY_PRESETS: Array<{ label: string; days: number[] }> = [
  { label: 'Friday (Jumu’ah)', days: [5] },
  { label: 'Fri & Sat', days: [5, 6] },
  { label: 'Sat & Sun', days: [0, 6] },
  { label: 'Sunday Only', days: [0] },
  { label: 'Clear Weekly', days: [] },
];

export default function RestDaysModal({ open, onClose, onUpdated }: RestDaysModalProps) {
  const { settings, updateSettings } = useAuth();
  const toast = useToast();
  const todayIso = localIsoDate();

  const [config, setConfig] = useState<RestDaysConfig>(() =>
    normalizeRestDaysConfig(settings?.ui_preferences?.rest_days_config),
  );
  const [customDate, setCustomDate] = useState(todayIso);
  const [customNote, setCustomNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setConfig(normalizeRestDaysConfig(settings?.ui_preferences?.rest_days_config));
      setCustomDate(localIsoDate());
      setCustomNote('');
    }
  }, [open, settings?.ui_preferences?.rest_days_config]);

  const todayIsRest = isRestDay(todayIso, config);
  const todayReason = getRestDayReason(todayIso, config);
  const nextRest = getNextRestDayInfo(todayIso, config);

  function toggleWeeklyDay(dow: number) {
    setConfig((prev) => ({
      ...prev,
      weekly_days: prev.weekly_days.includes(dow)
        ? prev.weekly_days.filter((d) => d !== dow)
        : [...prev.weekly_days, dow].sort((a, b) => a - b),
    }));
  }

  function toggleTodayAsCustomRest() {
    setConfig((prev) => {
      const exists = prev.custom_dates.includes(todayIso);
      const nextNotes = { ...(prev.date_notes ?? {}) };
      if (exists) {
        delete nextNotes[todayIso];
        return {
          ...prev,
          custom_dates: prev.custom_dates.filter((d) => d !== todayIso),
          date_notes: nextNotes,
        };
      }
      nextNotes[todayIso] = 'Rest & Recharge Day';
      return {
        ...prev,
        custom_dates: Array.from(new Set([...prev.custom_dates, todayIso])).sort(),
        date_notes: nextNotes,
      };
    });
  }

  function addCustomDate(e: React.FormEvent) {
    e.preventDefault();
    if (!customDate || !/^\d{4}-\d{2}-\d{2}$/.test(customDate)) return;
    setConfig((prev) => {
      const nextNotes = { ...(prev.date_notes ?? {}) };
      if (customNote.trim()) nextNotes[customDate] = customNote.trim();
      return {
        ...prev,
        custom_dates: Array.from(new Set([...prev.custom_dates, customDate])).sort(),
        date_notes: nextNotes,
      };
    });
    setCustomNote('');
  }

  function removeCustomDate(iso: string) {
    setConfig((prev) => {
      const nextNotes = { ...(prev.date_notes ?? {}) };
      delete nextNotes[iso];
      return {
        ...prev,
        custom_dates: prev.custom_dates.filter((d) => d !== iso),
        date_notes: nextNotes,
      };
    });
  }

  async function handleSave() {
    try {
      setSaving(true);
      const normalized = normalizeRestDaysConfig(config);
      await updateSettings({ ui_preferences: { rest_days_config: normalized } });
      window.dispatchEvent(new CustomEvent('ayuob:rest-days-updated', { detail: normalized }));
      onUpdated?.(normalized);
      toast.success('Rest Days saved', 'Streaks, tasks, tracker & push reminders updated in Supabase.');
      onClose();
    } catch (err) {
      toast.error('Could not save Rest Days', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Rest Days & Recovery Schedule" size="lg">
      <div className="d-flex flex-column gap-3">
        {/* Status Banner */}
        <div
          className="rounded-4 p-3 d-flex flex-wrap align-items-center justify-content-between gap-3"
          style={{
            background: todayIsRest
              ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.16), rgba(139, 92, 246, 0.12))'
              : 'var(--ayuob-soft)',
            border: todayIsRest
              ? '1px solid rgba(99, 102, 241, 0.42)'
              : '1px solid var(--ayuob-border)',
          }}
        >
          <div className="d-flex align-items-center gap-3 min-w-0">
            <span
              className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
              style={{
                width: 42,
                height: 42,
                background: todayIsRest ? '#6366f1' : 'rgba(99, 102, 241, 0.14)',
                color: todayIsRest ? '#fff' : '#6366f1',
                fontSize: '1.2rem',
              }}
            >
              <i className="bi bi-moon-stars-fill" />
            </span>
            <div className="min-w-0">
              <div className="fw-bold small">
                {todayIsRest ? 'Today is a Rest & Recharge Day' : 'Today is an Active Workday'}
              </div>
              <div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>
                {todayIsRest
                  ? `${todayReason} · Streaks protected & nagging reminders paused.`
                  : nextRest
                    ? `Next rest day: ${nextRest.label} (${nextRest.daysAway === 1 ? 'tomorrow' : `in ${nextRest.daysAway} days`})`
                    : 'Choose weekly rest days or add recovery dates below to prevent burnout.'}
              </div>
            </div>
          </div>

          <button
            type="button"
            className={`btn btn-sm rounded-pill px-3 fw-semibold ${config.custom_dates.includes(todayIso) ? 'btn-outline-secondary' : 'btn-primary-ayuob'}`}
            onClick={toggleTodayAsCustomRest}
          >
            <i className={`bi ${config.custom_dates.includes(todayIso) ? 'bi-sun-fill' : 'bi-moon-stars-fill'} me-1`} />
            {config.custom_dates.includes(todayIso) ? 'Remove Today Rest' : 'Take Rest Day Today'}
          </button>
        </div>

        {/* Section 1: Weekly Recurring Rest Days */}
        <div>
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
            <div>
              <div className="small fw-bold">Weekly Recurring Rest Days</div>
              <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                Pick the days you rest every week — Daily Habit Tracker &amp; Smart Task Planner automatically honor them.
              </div>
            </div>
          </div>

          <div className="d-grid gap-2 mb-2" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
            {REST_DAY_LABELS.map((label, dow) => {
              const active = config.weekly_days.includes(dow);
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleWeeklyDay(dow)}
                  className={`rest-dow-pill ${active ? 'is-rest' : ''}`}
                  title={`${REST_DAY_FULL[dow]} (${active ? 'Rest Day' : 'Workday'})`}
                >
                  <span className="rest-dow-name">{label}</span>
                  <i className={`bi ${active ? 'bi-moon-stars-fill' : 'bi-briefcase'}`} style={{ fontSize: '0.76rem' }} />
                  <span style={{ fontSize: '0.6rem' }}>{active ? 'Rest' : 'Work'}</span>
                </button>
              );
            })}
          </div>

          <div className="d-flex flex-wrap gap-1">
            {WEEKLY_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className="btn btn-sm btn-outline-secondary rounded-pill px-2 py-0"
                style={{ fontSize: '0.7rem' }}
                onClick={() => setConfig((prev) => ({ ...prev, weekly_days: [...p.days] }))}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Section 2: Specific One-Off Rest / Holiday / Recovery Dates */}
        <div className="border-top border-ayuob pt-3">
          <div className="small fw-bold mb-1">Specific Rest / Holiday / Recovery Dates</div>
          <div className="text-muted-ayuob mb-2" style={{ fontSize: '0.72rem' }}>
            Add exam recovery days, travel days, Eid holidays, or sick days so your streaks stay 100% intact.
          </div>

          <form onSubmit={addCustomDate} className="row g-2 mb-2">
            <div className="col-12 col-sm-4">
              <input
                type="date"
                className="form-control form-control-sm"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                required
              />
            </div>
            <div className="col-12 col-sm-5">
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Reason (e.g. Family Rest, Eid, Recovery)…"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
              />
            </div>
            <div className="col-12 col-sm-3">
              <button type="submit" className="btn btn-sm btn-outline-primary w-100 fw-semibold">
                <i className="bi bi-plus-lg me-1" />Add Date
              </button>
            </div>
          </form>

          {config.custom_dates.length === 0 ? (
            <div className="small text-muted-ayuob">No specific custom rest dates added yet.</div>
          ) : (
            <div className="d-flex flex-wrap gap-2" style={{ maxHeight: 120, overflowY: 'auto' }}>
              {config.custom_dates.map((iso) => (
                <span
                  key={iso}
                  className="badge rounded-pill d-inline-flex align-items-center gap-2 px-3 py-2 fw-semibold"
                  style={{ background: 'rgba(99, 102, 241, 0.14)', color: '#4f46e5', fontSize: '0.72rem' }}
                >
                  <i className="bi bi-moon-stars-fill" />
                  <span>
                    {new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                    {config.date_notes?.[iso] ? ` · ${config.date_notes[iso]}` : ''}
                  </span>
                  <button
                    type="button"
                    className="btn-close"
                    style={{ fontSize: '0.52rem' }}
                    aria-label={`Remove rest date ${iso}`}
                    onClick={() => removeCustomDate(iso)}
                  />
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Section 3: Smart Protection Rules */}
        <div className="border-top border-ayuob pt-3 d-flex flex-column gap-2">
          <label className="d-flex align-items-start justify-content-between gap-3 p-2 px-3 rounded-3 border border-ayuob" style={{ cursor: 'pointer', background: 'var(--ayuob-soft)' }}>
            <div>
              <div className="small fw-bold">
                <i className="bi bi-shield-fill-check text-success me-1" />
                Protect Habit Streaks &amp; Consistency %
              </div>
              <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                Rest Days never break active streaks or count as missed check-ins. Checking a habit on a Rest Day still counts as a bonus win!
              </div>
            </div>
            <div className="form-check form-switch m-0 flex-shrink-0">
              <input
                type="checkbox"
                className="form-check-input"
                checked={config.protect_streaks !== false}
                onChange={(e) => setConfig((prev) => ({ ...prev, protect_streaks: e.target.checked }))}
              />
            </div>
          </label>

          <label className="d-flex align-items-start justify-content-between gap-3 p-2 px-3 rounded-3 border border-ayuob" style={{ cursor: 'pointer', background: 'var(--ayuob-soft)' }}>
            <div>
              <div className="small fw-bold">
                <i className="bi bi-bell-slash-fill text-primary me-1" />
                Pause Missing-Work Push Reminders on Rest Days
              </div>
              <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                Silences automatic 5-minute missing-work phone alerts during your Rest Days so you can genuinely recharge.
              </div>
            </div>
            <div className="form-check form-switch m-0 flex-shrink-0">
              <input
                type="checkbox"
                className="form-check-input"
                checked={config.pause_reminders !== false}
                onChange={(e) => setConfig((prev) => ({ ...prev, pause_reminders: e.target.checked }))}
              />
            </div>
          </label>
        </div>

        <div className="d-flex justify-content-end gap-2 pt-2 border-top border-ayuob">
          <button type="button" className="btn btn-outline-secondary btn-sm px-3" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-accent btn-sm px-4 fw-bold" disabled={saving} onClick={() => void handleSave()}>
            <i className="bi bi-check2-circle me-1" />
            {saving ? 'Saving…' : 'Save Rest Schedule'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
