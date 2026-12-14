import { useState } from 'react';
import Modal from '../ui/Modal';
import { api } from '../../services/api';
import { useToast } from '../ui/Toast';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

const DAYS = [
  { num: 0, short: 'Sun' },
  { num: 1, short: 'Mon' },
  { num: 2, short: 'Tue' },
  { num: 3, short: 'Wed' },
  { num: 4, short: 'Thu' },
  { num: 5, short: 'Fri' },
  { num: 6, short: 'Sat' },
];

const COLORS = ['#22c55e', '#2563eb', '#7c3aed', '#f59e0b', '#0ea5e9', '#ec4899'];

const PRESETS: Array<{ title: string; type: 'habit' | 'lesson' | 'project'; color: string; days: number[]; icon: string }> = [
  { title: 'Reading Quran', type: 'habit', color: '#22c55e', days: [0, 1, 2, 3, 4, 5, 6], icon: 'bi-book-half' },
  { title: 'Gym / Push Up', type: 'habit', color: '#f59e0b', days: [0, 1, 2, 3, 4, 5, 6], icon: 'bi-heart-pulse-fill' },
  { title: 'Daily Study Session', type: 'lesson', color: '#2563eb', days: [0, 1, 2, 3, 4, 5, 6], icon: 'bi-mortarboard-fill' },
  { title: 'Evening Adhkar & Reflection', type: 'habit', color: '#7c3aed', days: [0, 1, 2, 3, 4, 5, 6], icon: 'bi-moon-stars-fill' },
];

export default function QuickCycleTaskModal({ open, onClose, onCreated }: Props) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [itemType, setItemType] = useState<'habit' | 'lesson' | 'project'>('habit');
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [color, setColor] = useState('#22c55e');
  const [busy, setBusy] = useState(false);

  function toggleDay(dayNum: number) {
    setDays((prev) => {
      if (prev.includes(dayNum)) {
        return prev.length > 1 ? prev.filter((d) => d !== dayNum) : prev;
      }
      return [...prev, dayNum].sort((a, b) => a - b);
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = title.trim();
    if (!cleaned) {
      toast.error('Please enter a daily cycle task title');
      return;
    }
    try {
      setBusy(true);
      const monthlyTarget = Math.max(1, Math.min(31, Math.round((days.length / 7) * 30)));
      await api.post('/api/tracker', {
        title: cleaned,
        item_type: itemType,
        assigned_days: days,
        monthly_target: monthlyTarget,
        color,
      });
      toast.success(
        `Daily Cycle "${cleaned}" added!`,
        'It will appear automatically in Today’s Tasks & Daily Habit Tracker on every assigned day.',
      );
      setTitle('');
      setItemType('habit');
      setDays([0, 1, 2, 3, 4, 5, 6]);
      setColor('#22c55e');
      window.dispatchEvent(new CustomEvent('ayuob:tracker-updated'));
      onCreated?.();
      onClose();
    } catch (err) {
      toast.error('Could not add daily cycle task', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Assign Daily Cycle Task" size="md">
      <form onSubmit={handleSubmit}>
        <p className="small text-muted-ayuob mb-3">
          Daily Cycle tasks (like <strong>Reading Quran</strong> or <strong>Gym / Push Up</strong>) sync with your <strong>Daily Habit Tracker</strong> and automatically reset unchecked every assigned morning in <strong>Today&apos;s Tasks</strong>.
        </p>

        {/* Quick Presets */}
        <div className="mb-3">
          <div className="small fw-semibold mb-1 text-muted-ayuob">Quick Presets</div>
          <div className="d-flex flex-wrap gap-1">
            {PRESETS.map((p) => (
              <button
                key={p.title}
                type="button"
                className="filter-chip"
                onClick={() => {
                  setTitle(p.title);
                  setItemType(p.type);
                  setDays(p.days);
                  setColor(p.color);
                }}
              >
                <i className={`bi ${p.icon} me-1`} style={{ color: p.color }} />
                {p.title}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-3">
          <label className="form-label small fw-semibold" htmlFor="qct-title">Cycle Task Name *</label>
          <input
            id="qct-title"
            className="form-control"
            placeholder="e.g. Reading Quran, Gym / Push Up, 30m Python Practice..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        <div className="row g-3 mb-3">
          <div className="col-7">
            <label className="form-label small fw-semibold">Category Type</label>
            <div className="d-flex flex-wrap gap-1">
              {([
                ['habit', 'Daily Habit', 'bi-arrow-repeat'],
                ['lesson', 'Lesson', 'bi-book-fill'],
                ['project', 'Project', 'bi-folder-fill'],
              ] as const).map(([key, label, icon]) => (
                <button
                  key={key}
                  type="button"
                  className={`filter-chip ${itemType === key ? 'active' : ''}`}
                  onClick={() => setItemType(key)}
                >
                  <i className={`bi ${icon} me-1`} />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="col-5">
            <label className="form-label small fw-semibold">Accent Color</label>
            <div className="d-flex align-items-center gap-2 pt-1">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  onClick={() => setColor(c)}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    background: c,
                    border: color === c ? '3px solid #0c2444' : '2px solid transparent',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="mb-4">
          <div className="d-flex justify-content-between align-items-center mb-1">
            <label className="form-label small fw-semibold mb-0">Repeat Days</label>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                style={{ fontSize: '0.72rem' }}
                onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}
              >
                Every day
              </button>
              <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                style={{ fontSize: '0.72rem' }}
                onClick={() => setDays([1, 2, 3, 4, 5])}
              >
                Weekdays
              </button>
            </div>
          </div>
          <div className="d-flex flex-wrap gap-1">
            {DAYS.map((d) => {
              const active = days.includes(d.num);
              return (
                <button
                  key={d.num}
                  type="button"
                  className={`filter-chip flex-grow-1 justify-content-center ${active ? 'active' : ''}`}
                  onClick={() => toggleDay(d.num)}
                >
                  {d.short}
                </button>
              );
            })}
          </div>
        </div>

        <div className="d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-outline-secondary rounded-pill px-3" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="proj-lime-btn" disabled={busy}>
            <i className="bi bi-arrow-repeat" />
            <span>{busy ? 'Saving…' : 'Add Daily Cycle'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
