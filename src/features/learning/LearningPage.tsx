import { useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import ResourceManager, { type Field, type Column } from '../../components/ui/ResourceManager';
import { useAuth } from '../../hooks/useAuth';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import { subscribeRealtimeSync } from '../../services/realtimeSync';
import { localIsoDate } from '../../services/restDays';
import PastelStatCard from '../../components/ui/PastelStatCard';
import ProgressBar from '../../components/ui/ProgressBar';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import { MultiLineChart } from '../../components/charts';
import { useToast } from '../../components/ui/Toast';
import ImportButton from '../../components/import/ImportButton';
import type { Course, LearningPath, LearningSession, Skill } from '../../types';
import { resolveLearningTrack, TRACK_CONFIGS } from './learningTracks';
import CodeStudio from './CodeStudio';
import LearningFoldersPanel from './LearningFoldersPanel';
import PythonMasteryHub from './PythonMasteryHub';
import LinkedVideosWidget from '../../components/video/LinkedVideosWidget';
import type { UniversityVideoItem } from '../../services/videoHub';

const statuses = ['Not Started', 'In Progress', 'Completed'];

function makeFields(categories: string[]) {
  const pathFields: Field[] = [
    { key: 'title', label: 'Title', required: true },
    { key: 'category', label: 'Category', type: 'select', options: categories },
    { key: 'status', label: 'Status', type: 'select', options: statuses },
    { key: 'progress', label: 'Progress %', type: 'number' },
    { key: 'target_date', label: 'Target date', type: 'date' },
    { key: 'description', label: 'Description', type: 'textarea' },
  ];
  const courseFields: Field[] = [
    { key: 'title', label: 'Course title', required: true },
    { key: 'provider', label: 'Provider' },
    { key: 'category', label: 'Category', type: 'select', options: categories },
    { key: 'status', label: 'Status', type: 'select', options: statuses },
    { key: 'progress', label: 'Progress %', type: 'number' },
    { key: 'hours_total', label: 'Total hours', type: 'number' },
    { key: 'hours_completed', label: 'Hours completed', type: 'number' },
    { key: 'url', label: 'Course URL', type: 'url' },
    { key: 'certificate_name', label: 'Certificate name' },
    { key: 'certificate_url', label: 'Certificate URL', type: 'url' },
    { key: 'description', label: 'Description', type: 'textarea' },
  ];
  const skillFields: Field[] = [
    { key: 'name', label: 'Skill', required: true },
    { key: 'category', label: 'Category', type: 'select', options: categories },
    { key: 'level', label: 'Current level (0-100)', type: 'number' },
    { key: 'target_level', label: 'Target level (0-100)', type: 'number' },
    { key: 'last_assessed_at', label: 'Last assessed', type: 'date' },
    { key: 'notes', label: 'Notes', type: 'textarea' },
  ];
  return { pathFields, courseFields, skillFields };
}

const sessionFields: Field[] = [
  { key: 'title', label: 'Session title', required: true },
  { key: 'session_date', label: 'Date', type: 'date' },
  { key: 'duration_minutes', label: 'Duration (minutes)', type: 'number', required: true },
  { key: 'notes', label: 'Notes', type: 'textarea' },
  { key: 'resource_url', label: 'Resource URL', type: 'url' },
];

const pathColumns: Column[] = [
  { key: 'title', label: 'Path', render: (r: LearningPath) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'category', label: 'Category' },
  { key: 'status', label: 'Status' },
  { key: 'progress', label: 'Progress', render: (r: LearningPath) => <div style={{ minWidth: 120 }}><ProgressBar value={Number(r.progress)} showValue={false} /></div> },
];
const courseColumns: Column[] = [
  { key: 'title', label: 'Course', render: (r: Course) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'provider', label: 'Provider' },
  { key: 'category', label: 'Category' },
  { key: 'status', label: 'Status' },
  { key: 'hours_completed', label: 'Hours', render: (r: Course) => `${r.hours_completed} / ${r.hours_total}` },
];
const sessionColumns: Column[] = [
  { key: 'title', label: 'Session', render: (r: LearningSession) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'session_date', label: 'Date', render: (r: LearningSession) => new Date(r.session_date).toLocaleDateString() },
  { key: 'duration_minutes', label: 'Minutes' },
  { key: 'notes', label: 'Notes' },
];
const skillColumns: Column[] = [
  { key: 'name', label: 'Skill', render: (r: Skill) => <span className="fw-semibold small">{r.name}</span> },
  { key: 'category', label: 'Category' },
  { key: 'level', label: 'Level', render: (r: Skill) => <div style={{ minWidth: 120 }}><ProgressBar value={Number(r.level)} label={`${r.level} / ${r.target_level}`} /></div> },
];

function pathVisual(category: string): { icon: string; color: string; bg: string; bar: string } {
  const c = (category || '').toLowerCase();
  // Health Science visuals
  if (c.includes('anatomy') || c.includes('physio')) return { icon: 'bi-heart-pulse-fill', color: '#dc2626', bg: 'rgba(239,68,68,0.12)', bar: '#ef4444' };
  if (c.includes('pharma')) return { icon: 'bi-capsule-pill', color: '#0284c7', bg: 'rgba(14,165,233,0.14)', bar: '#0ea5e9' };
  if (c.includes('clinical') || c.includes('osce') || c.includes('nursing')) return { icon: 'bi-hospital-fill', color: '#0f766e', bg: 'rgba(13,148,136,0.14)', bar: '#14b8a6' };
  if (c.includes('public health') || c.includes('epidemi')) return { icon: 'bi-globe2', color: '#15803d', bg: 'rgba(34,197,94,0.14)', bar: '#22c55e' };
  if (c.includes('microbio') || c.includes('patholog') || c.includes('biochem')) return { icon: 'bi-eyedropper', color: '#7c3aed', bg: 'rgba(124,58,237,0.12)', bar: '#8b5cf6' };
  // Agricultural Science visuals
  if (c.includes('crop') || c.includes('agronom') || c.includes('horticult')) return { icon: 'bi-tree-fill', color: '#15803d', bg: 'rgba(34,197,94,0.14)', bar: '#22c55e' };
  if (c.includes('soil') || c.includes('irrigat') || c.includes('water')) return { icon: 'bi-droplet-fill', color: '#0284c7', bg: 'rgba(14,165,233,0.14)', bar: '#0ea5e9' };
  if (c.includes('pest') || c.includes('plant path')) return { icon: 'bi-bug-fill', color: '#dc2626', bg: 'rgba(239,68,68,0.12)', bar: '#f97316' };
  if (c.includes('livestock') || c.includes('animal')) return { icon: 'bi-shield-plus', color: '#b45309', bg: 'rgba(245,158,11,0.15)', bar: '#f59e0b' };
  if (c.includes('climate') || c.includes('agribus') || c.includes('food')) return { icon: 'bi-sun-fill', color: '#4d7c0f', bg: 'rgba(132,204,22,0.18)', bar: '#84cc16' };
  // Tech visuals
  if (c.includes('python')) return { icon: 'bi-filetype-py', color: '#2563eb', bg: 'rgba(37,99,235,0.12)', bar: '#22c55e' };
  if (c.includes('machine') || c.includes('deep') || c.includes('nlp')) return { icon: 'bi-cpu-fill', color: '#0c2444', bg: 'rgba(12,36,68,0.1)', bar: '#22c55e' };
  if (c.includes('data')) return { icon: 'bi-bar-chart-line-fill', color: '#0284c7', bg: 'rgba(2,132,199,0.12)', bar: '#f59e0b' };
  if (c.includes('design')) return { icon: 'bi-palette-fill', color: '#7c3aed', bg: 'rgba(124,58,237,0.12)', bar: '#8b5cf6' };
  return { icon: 'bi-diagram-3-fill', color: '#2563eb', bg: 'rgba(59,130,246,0.12)', bar: '#3b82f6' };
}

function courseCover(category: string): { gradient: string; icon: string } {
  const c = (category || '').toLowerCase();
  if (c.includes('anatomy') || c.includes('clinical') || c.includes('nursing') || c.includes('pharma') || c.includes('public health')) {
    return { gradient: 'linear-gradient(135deg, #062135 0%, #0d4b5a 60%, #14b8a6 100%)', icon: 'bi-heart-pulse-fill' };
  }
  if (c.includes('crop') || c.includes('soil') || c.includes('agronom') || c.includes('livestock') || c.includes('irrigat') || c.includes('climate')) {
    return { gradient: 'linear-gradient(135deg, #07241a 0%, #14532d 60%, #65a30d 100%)', icon: 'bi-tree-fill' };
  }
  if (c.includes('machine') || c.includes('deep') || c.includes('python')) {
    return { gradient: 'linear-gradient(135deg, #061830 0%, #0d3b66 60%, #1d70a2 100%)', icon: 'bi-cpu-fill' };
  }
  if (c.includes('full-stack') || c.includes('software')) {
    return { gradient: 'linear-gradient(135deg, #0c1b33 0%, #14366e 60%, #0ea5e9 100%)', icon: 'bi-code-slash' };
  }
  if (c.includes('data')) {
    return { gradient: 'linear-gradient(135deg, #102a5c 0%, #1d4ed8 60%, #3b82f6 100%)', icon: 'bi-database-fill' };
  }
  return { gradient: 'linear-gradient(135deg, #0b2447 0%, #19376d 60%, #576cbc 100%)', icon: 'bi-mortarboard-fill' };
}

function skillBarColor(index: number): string {
  const palette = ['#22c55e', '#2563eb', '#7c3aed', '#f59e0b', '#0ea5e9'];
  return palette[index % palette.length];
}

function computeStreak(sessions: LearningSession[]): number {
  if (!sessions.length) return 0;
  const days = new Set(sessions.map((s) => s.session_date.slice(0, 10)));
  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 365; i += 1) {
    const key = d.toISOString().slice(0, 10);
    if (days.has(key)) {
      streak += 1;
      d.setDate(d.getDate() - 1);
    } else if (i === 0) {
      // Allow streak to stay alive if user hasn't studied yet today
      d.setDate(d.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diff / 60000));
  if (mins < 60) return `${mins || 1}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

type Tab = 'overview' | 'folders' | 'python' | 'paths' | 'courses' | 'sessions' | 'skills' | 'code';

export default function LearningPage() {
  return (
    <ProtectedRoute>
      <LearningPageContent />
    </ProtectedRoute>
  );
}

function LearningPageContent() {
  const { session, profile, settings } = useAuth();
  const userId = session?.user?.id ?? null;
  const track = resolveLearningTrack(profile, settings);
  const isTechUser = track === 'tech';
  const trackCfg = TRACK_CONFIGS[track];
  const { pathFields, courseFields, skillFields } = useMemo(() => makeFields(trackCfg.categories), [trackCfg.categories]);
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('overview');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [practiceLessonId, setPracticeLessonId] = useState<string | null>(null);
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(30);
  const [sessionModal, setSessionModal] = useState<{ open: boolean; pathId: string; title: string; duration: number; notes: string }>({
    open: false,
    pathId: '',
    title: '',
    duration: 45,
    notes: '',
  });
  const [savingSession, setSavingSession] = useState(false);
  const [videoModalPath, setVideoModalPath] = useState<LearningPath | null>(null);

  const paths = useApiList<LearningPath>('/api/learning/paths', { page_size: 100 });
  const courses = useApiList<Course>('/api/learning/courses', { page_size: 100 });
  const sessions = useApiList<LearningSession>('/api/learning/sessions', { page_size: 200, sort: 'session_date', dir: 'desc' });
  const skills = useApiList<Skill>('/api/learning/skills', { page_size: 100 });
  const videos = useApiList<UniversityVideoItem>('/api/university', { item_type: 'video', entity_type: 'learning_path' });

  useEffect(() => {
    return subscribeRealtimeSync({
      userId,
      topics: ['study', 'all'],
      tables: ['learning_sessions', 'courses'],
      onEvent: () => {
        void Promise.all([paths.silentReload(), courses.silentReload(), sessions.silentReload(), skills.silentReload()]);
      },
      debounceMs: 240,
      pollIntervalMs: 30_000,
    });
  }, [userId, paths.silentReload, courses.silentReload, sessions.silentReload, skills.silentReload]);

  const videosByPathId = useMemo(() => {
    const map = new Map<string, UniversityVideoItem[]>();
    for (const v of videos.items) {
      if (!v.linked_entity_id) continue;
      const list = map.get(v.linked_entity_id) ?? [];
      list.push(v);
      map.set(v.linked_entity_id, list);
    }
    return map;
  }, [videos.items]);

  const pathColumnsWithVideo: Column[] = useMemo(
    () => [
      ...pathColumns,
      {
        key: 'video',
        label: 'Connected Video',
        render: (r: LearningPath) => {
          const linked = videosByPathId.get(r.id) ?? [];
          if (linked.length > 0) {
            return (
              <button
                type="button"
                className="proj-soft-lime-btn py-1 px-2"
                style={{ fontSize: '0.72rem' }}
                onClick={(e) => {
                  e.stopPropagation();
                  setVideoModalPath(r);
                }}
              >
                <i className="bi bi-youtube text-danger" />
                <span>Watch ({linked.length})</span>
              </button>
            );
          }
          return (
            <button
              type="button"
              className="proj-action-pill py-1 px-2"
              style={{ fontSize: '0.72rem' }}
              onClick={(e) => {
                e.stopPropagation();
                setVideoModalPath(r);
              }}
            >
              <i className="bi bi-plus-circle text-danger" />
              <span>Connect Video</span>
            </button>
          );
        },
      },
    ],
    [videosByPathId],
  );

  const firstName = profile?.full_name?.split(' ')[0] || 'there';

  function reloadAll() {
    void Promise.all([paths.silentReload(), courses.silentReload(), sessions.silentReload(), skills.silentReload(), videos.silentReload()]);
  }

  const metrics = useMemo(() => {
    const totalCourses = courses.items.length;
    const completedCourses = courses.items.filter((c) => c.status === 'Completed' || Number(c.progress) >= 100).length;
    const totalMinutes = sessions.items.reduce((sum, s) => sum + Number(s.duration_minutes || 0), 0);
    const totalHours = Math.round((totalMinutes / 60) * 10) / 10;

    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    const weekHours = Math.round((sessions.items.filter((s) => s.session_date >= weekAgo).reduce((sum, s) => sum + Number(s.duration_minutes || 0), 0) / 60) * 10) / 10;

    const progressSource = courses.items.length ? courses.items.map((c) => Number(c.progress || 0)) : paths.items.map((p) => Number(p.progress || 0));
    const avgProgress = progressSource.length
      ? Math.round(progressSource.reduce((a, b) => a + b, 0) / progressSource.length)
      : 0;

    const monthPrefix = new Date().toISOString().slice(0, 7);
    const addedCoursesMonth = courses.items.filter((c) => c.created_at?.slice(0, 7) === monthPrefix).length;
    const completedCoursesMonth = courses.items.filter((c) => c.completed_at?.slice(0, 7) === monthPrefix).length;
    const streak = computeStreak(sessions.items);

    return { totalCourses, completedCourses, totalHours, weekHours, avgProgress, addedCoursesMonth, completedCoursesMonth, streak };
  }, [courses.items, paths.items, sessions.items]);

  const analyticsSeries = useMemo(() => {
    const count = rangeDays;
    const step = count === 30 ? 5 : count === 14 ? 2 : 1;
    const keys = Array.from({ length: count }, (_, i) => {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - (count - 1 - i));
      return d.toISOString().slice(0, 10);
    });
    const buckets = keys.filter((_, idx) => idx % step === 0 || idx === keys.length - 1);
    const labels = buckets.map((k) =>
      new Date(`${k}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }),
    );
    const studyHours = buckets.map((k, idx) => {
      const prev = idx === 0 ? k : buckets[idx - 1];
      const mins = sessions.items
        .filter((s) => (step === 1 ? s.session_date.slice(0, 10) === k : s.session_date.slice(0, 10) > prev && s.session_date.slice(0, 10) <= k))
        .reduce((sum, s) => sum + Number(s.duration_minutes || 0), 0);
      return Math.round((mins / 60) * 10) / 10;
    });
    const sessionCounts = buckets.map((k, idx) => {
      const prev = idx === 0 ? k : buckets[idx - 1];
      return sessions.items.filter((s) => (step === 1 ? s.session_date.slice(0, 10) === k : s.session_date.slice(0, 10) > prev && s.session_date.slice(0, 10) <= k)).length;
    });
    return { labels, studyHours, sessionCounts };
  }, [sessions.items, rangeDays]);

  const recentFeed = useMemo(() => {
    const items: { id: string; icon: string; badgeClass: string; text: string; date: string }[] = [];
    for (const s of sessions.items.slice(0, 5)) {
      items.push({
        id: `s-${s.id}`,
        icon: 'bi-check-circle-fill',
        badgeClass: 'bg-success-subtle text-success',
        text: `Studied: ${s.title} (${s.duration_minutes} min)`,
        date: s.created_at || s.session_date,
      });
    }
    for (const c of courses.items.slice(0, 5)) {
      items.push({
        id: `c-${c.id}`,
        icon: c.status === 'Completed' ? 'bi-patch-check-fill' : 'bi-play-circle-fill',
        badgeClass: c.status === 'Completed' ? 'bg-success-subtle text-success' : 'bg-primary-subtle text-primary',
        text: `${c.status === 'Completed' ? 'Completed' : 'Started'}: ${c.title}`,
        date: c.updated_at || c.created_at,
      });
    }
    return items.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
  }, [sessions.items, courses.items]);

  async function saveQuickSession(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionModal.title.trim()) {
      toast.error('Please enter a session title');
      return;
    }
    try {
      setSavingSession(true);
      await api.post('/api/learning/sessions', {
        title: sessionModal.title.trim(),
        learning_path_id: sessionModal.pathId || null,
        session_date: localIsoDate(new Date()),
        duration_minutes: Math.max(1, Number(sessionModal.duration) || 30),
        notes: sessionModal.notes || null,
      });
      toast.success('Study session logged');
      setSessionModal({ open: false, pathId: '', title: '', duration: 45, notes: '' });
      reloadAll();
    } catch (err) {
      toast.error('Could not log study session', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingSession(false);
    }
  }

  return (
    <AppShell title="Learning" subtitle="Learning paths, courses, study sessions and skills" breadcrumbs={['Learning']} hideHeader>
        {/* Top Dark Hero Banner */}
        <div
          className="hero-banner-dark mb-4"
          style={trackCfg.heroGradient ? { background: trackCfg.heroGradient } : undefined}
        >
          <svg className="hero-banner-art" viewBox="0 0 380 140" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
            <defs>
              <radialGradient id="learn-glow" cx="72%" cy="38%" r="55%">
                <stop offset="0%" stopColor={trackCfg.heroAccent} stopOpacity="0.28" />
                <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="380" height="140" fill="url(#learn-glow)" />
            <path d="M120 140 C 190 40, 270 110, 380 20 L380 140 Z" fill={trackCfg.heroAccent} opacity="0.16" />
          </svg>

          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 position-relative" style={{ zIndex: 1 }}>
            <div className="d-flex align-items-center gap-3">
              <span
                className="rounded-4 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: 62, height: 62, background: trackCfg.badgeBg, border: `1px solid ${trackCfg.heroAccent}55`, fontSize: '1.8rem', color: trackCfg.heroAccent }}
              >
                <i className={`bi ${trackCfg.icon}`} />
              </span>
              <div>
                {track !== 'tech' && (
                  <span
                    className="badge rounded-pill mb-1 fw-bold"
                    style={{ background: trackCfg.badgeBg, color: trackCfg.badgeColor, border: `1px solid ${trackCfg.heroAccent}44`, fontSize: '0.68rem' }}
                  >
                    <i className={`bi ${trackCfg.icon} me-1`} />
                    {trackCfg.badge}
                  </span>
                )}
                <h1 className="fw-bold mb-1" style={{ fontSize: '1.5rem' }}>
                  {trackCfg.heroGreeting} <span style={{ color: trackCfg.heroAccent }}>{firstName}!</span> <span aria-hidden="true">👋</span>
                </h1>
                <p className="mb-1" style={{ color: 'rgba(255,255,255,0.84)', fontSize: '0.88rem' }}>
                  {trackCfg.heroSubtitle}
                </p>
                <div className="fst-italic" style={{ color: 'rgba(255,255,255,0.68)', fontSize: '0.78rem' }}>
                  {trackCfg.heroQuote}
                </div>
              </div>
            </div>

            <div className="d-flex flex-wrap align-items-center gap-2">
              <div className="view-switcher" style={{ background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.16)' }} role="group" aria-label="Learning sections">
                {([
                  ['overview', 'Overview'],
                  ['folders', 'Folders'],
                  ...(isTechUser ? ([['python', 'Python Mastery']] as [Tab, string][]) : []),
                  ['paths', 'Paths'],
                  ['courses', 'Courses'],
                  ['sessions', 'Sessions'],
                  ['skills', 'Skills'],
                  ...(isTechUser ? ([['code', 'Code Studio']] as [Tab, string][]) : []),
                ] as [Tab, string][]).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`view-switcher-btn ${tab === key ? 'active' : ''}`}
                    style={tab === key ? { background: '#97f827', color: '#08172b' } : { color: '#e2e8f0' }}
                    onClick={() => setTab(key)}
                  >
                    {key === 'folders' && <i className="bi bi-folder2-open me-1" />}
                    {key === 'python' && <i className="bi bi-filetype-py me-1" />}
                    {key === 'code' && <i className="bi bi-code-slash me-1" />}
                    {label}
                  </button>
                ))}
              </div>
              <ImportButton
                entity="courses"
                size="sm"
                label="Import"
                className="btn-light text-dark border-0 rounded-3 px-3 py-2"
                onImported={reloadAll}
              />
              <a
                href="/learning/new"
                className="btn btn-accent btn-sm rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1 text-decoration-none fw-bold"
              >
                <i className="bi bi-plus-lg" />
                <span>New Learning Path</span>
              </a>
            </div>
          </div>
        </div>

        {/* 4 Pastel KPI Cards */}
        <div className="row g-3 mb-4">
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="blue"
              icon={track === 'health_science' ? 'bi-heart-pulse-fill' : track === 'agricultural_science' ? 'bi-tree-fill' : 'bi-book-fill'}
              value={courses.loading ? '…' : metrics.totalCourses}
              label={trackCfg.kpiLabels.courses}
              badge={`↑ +${metrics.addedCoursesMonth}`}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="green"
              icon="bi-check-lg"
              value={courses.loading ? '…' : metrics.completedCourses}
              label={trackCfg.kpiLabels.completed}
              badge={`↑ +${metrics.completedCoursesMonth}`}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="purple"
              icon="bi-clock-fill"
              value={sessions.loading ? '…' : `${metrics.totalHours}h`}
              label={trackCfg.kpiLabels.hours}
              badge={`↑ +${metrics.weekHours}h`}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="amber"
              icon="bi-star-fill"
              value={courses.loading && paths.loading ? '…' : `${metrics.avgProgress}%`}
              label={trackCfg.kpiLabels.progress}
              badge={`${paths.items.length} paths`}
            />
          </div>
        </div>

        {tab === 'overview' ? (
          <>
            {/* Tech-Only Interactive Code Studio & VS Code / Google Drive Launch Banner */}
            {isTechUser && (
              <div
                className="dash-card mb-3 d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3"
                style={{
                  background: 'linear-gradient(120deg, #07172d 0%, #0d274b 58%, #103766 100%)',
                  borderColor: 'rgba(151, 248, 39, 0.3)',
                  color: '#f8fafc',
                }}
              >
                <div className="d-flex align-items-center gap-3 min-w-0">
                  <span
                    className="rounded-4 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                    style={{
                      width: 52,
                      height: 52,
                      background: 'rgba(151, 248, 39, 0.16)',
                      border: '1px solid rgba(151, 248, 39, 0.45)',
                      color: '#97f827',
                      fontSize: '1.45rem',
                    }}
                  >
                    <i className="bi bi-code-square" />
                  </span>
                  <div className="min-w-0">
                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <h3 className="h6 fw-bold mb-0 text-white">AYUOB OS Code Studio</h3>
                      <span className="badge rounded-pill fw-semibold" style={{ background: '#97f827', color: '#08172b', fontSize: '0.66rem' }}>
                        Tech Track Only
                      </span>
                      <span className="badge rounded-pill fw-semibold" style={{ background: 'rgba(56, 189, 248, 0.18)', color: '#7dd3fc', fontSize: '0.66rem' }}>
                        <i className="bi bi-google me-1" />Google Drive &amp; VS Code · 0 MB Supabase
                      </span>
                    </div>
                    <div className="small mt-1" style={{ color: 'rgba(226, 232, 240, 0.82)' }}>
                      Practice Python, JavaScript, HTML/CSS &amp; SQL right here, or sync your VS Code folders directly with Google Drive.
                    </div>
                  </div>
                </div>
                <div className="d-flex flex-wrap gap-2 flex-shrink-0">
                  <button
                    type="button"
                    className="btn btn-accent btn-sm rounded-pill px-3 fw-bold"
                    onClick={() => setTab('python')}
                  >
                    <i className="bi bi-filetype-py me-1" />Python Mastery (36 Lessons)
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-light btn-sm rounded-pill px-3 fw-semibold"
                    onClick={() => setTab('code')}
                  >
                    <i className="bi bi-play-fill me-1" />Open Code Studio
                  </button>
                  <a
                    href="/learning/code"
                    className="btn btn-outline-light btn-sm rounded-pill px-3 fw-semibold text-decoration-none"
                  >
                    <i className="bi bi-arrows-fullscreen me-1" />Full-Screen IDE
                  </a>
                </div>
              </div>
            )}

            {/* Learning Subject Folders Quick Strip (All Tracks — Python, Math, Data Science, etc.) */}
            <LearningFoldersPanel
              paths={paths.items}
              courses={courses.items}
              track={track}
              isTechUser={isTechUser}
              compactStrip
              onSwitchToFoldersTab={(fid) => {
                if (fid) setSelectedFolderId(fid);
                setTab('folders');
              }}
            />

            {/* Field-Specific Academic Curriculum Strip (Health Science & Agricultural Science ONLY) */}
            {trackCfg.quickModules.length > 0 && (
              <div className="dash-card mb-3">
                <div className="dash-card-head">
                  <div>
                    <h3 className="dash-card-title">
                      <i className={`bi ${trackCfg.icon}`} style={{ color: track === 'health_science' ? '#0f766e' : '#15803d' }} />
                      {trackCfg.sectionTitles.curriculumTitle}
                    </h3>
                    <div className="text-muted-ayuob" style={{ fontSize: '0.76rem', marginTop: 2 }}>
                      {trackCfg.sectionTitles.curriculumSubtitle}
                    </div>
                  </div>
                  <div className="d-flex flex-wrap gap-2">
                    <a href="/learning/sessions/new" className="btn btn-outline-secondary btn-sm rounded-pill px-3 fw-semibold text-decoration-none">
                      <i className="bi bi-clock-history me-1" />
                      {track === 'health_science' ? 'Log Clinical / Ward Hour' : 'Log Field / Lab Practical'}
                    </a>
                    <a href="/learning/courses/new" className="btn btn-accent btn-sm rounded-pill px-3 fw-bold text-decoration-none">
                      <i className="bi bi-plus-lg me-1" />
                      {track === 'health_science' ? 'Add Medical Course' : 'Add Agri Course'}
                    </a>
                  </div>
                </div>

                <div className="row g-2">
                  {trackCfg.quickModules.map((mod) => {
                    const modCourses = courses.items.filter((c) => c.category === mod.category).length;
                    const modPaths = paths.items.filter((p) => p.category === mod.category).length;
                    return (
                      <div key={mod.title} className="col-12 col-sm-6 col-lg-4">
                        <a
                          href={`/learning/courses/new?category=${encodeURIComponent(mod.category)}`}
                          className="d-flex align-items-center gap-3 p-3 rounded-4 border border-ayuob text-decoration-none text-reset h-100"
                          style={{ background: 'var(--ayuob-soft)', transition: 'border-color 0.14s ease, transform 0.12s ease' }}
                        >
                          <span
                            className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                            style={{ width: 44, height: 44, background: mod.bg, color: mod.color, fontSize: '1.25rem' }}
                          >
                            <i className={`bi ${mod.icon}`} />
                          </span>
                          <div className="min-w-0 flex-grow-1">
                            <div className="fw-bold small text-truncate">{mod.title}</div>
                            <div className="text-muted-ayuob text-truncate" style={{ fontSize: '0.72rem' }}>{mod.subtitle}</div>
                            <div className="mt-1 d-flex align-items-center gap-2" style={{ fontSize: '0.68rem' }}>
                              <span className="badge rounded-pill" style={{ background: mod.bg, color: mod.color }}>
                                {modCourses} course{modCourses === 1 ? '' : 's'}
                              </span>
                              {modPaths > 0 && <span className="text-muted-ayuob">{modPaths} track{modPaths === 1 ? '' : 's'}</span>}
                            </div>
                          </div>
                          <i className="bi bi-plus-circle text-muted-ayuob" />
                        </a>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Row 3: My Learning Paths + Skills Progress */}
            <div className="row g-3 mb-3 align-items-stretch">
              <div className="col-12 col-xl-9">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-book-half text-primary" />
                      {trackCfg.sectionTitles.paths}
                    </h3>
                    <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setTab('paths')}>
                      View All →
                    </button>
                  </div>

                  {paths.loading ? (
                    <LoadingSkeleton cards={4} />
                  ) : paths.items.length === 0 ? (
                    <EmptyState
                      icon="bi-signpost-split"
                      title="No learning paths yet"
                      message={
                        track === 'health_science'
                          ? 'Create structured tracks for Anatomy, Pharmacology, Clinical Rotations, or Public Health.'
                          : track === 'agricultural_science'
                            ? 'Create structured tracks for Crop Agronomy, Soil Fertility, Plant Pathology, or Livestock.'
                            : 'Create structured learning tracks for AI, Python, or Full-Stack development.'
                      }
                      action={<a href="/learning/new" className="btn btn-accent btn-sm text-decoration-none">Add Learning Path</a>}
                    />
                  ) : (
                    <div className="row g-3">
                      {paths.items.slice(0, 4).map((p, idx) => {
                        const vis = pathVisual(p.category);
                        const pct = Math.round(Number(p.progress) || 0);
                        const linkedCourses = courses.items.filter((c) => c.learning_path_id === p.id).length;
                        const pathVideos = videosByPathId.get(p.id) ?? [];
                        const totalSec = pathVideos.reduce((acc, v) => acc + (v.video_sections?.length ?? 0), 0);
                        const doneSec = pathVideos.reduce(
                          (acc, v) => acc + (v.video_sections?.filter((s) => s.completed).length ?? 0),
                          0,
                        );
                        return (
                          <div className="col-12 col-sm-6 col-xl-3" key={p.id}>
                            <div className={`learning-path-card ${idx === 0 ? 'featured' : ''}`}>
                              <div className="d-flex justify-content-between align-items-center mb-1">
                                {pathVideos.length > 0 ? (
                                  <span
                                    className="badge rounded-pill fw-semibold d-inline-flex align-items-center gap-1"
                                    style={{ background: '#fee2e2', color: '#dc2626', fontSize: '0.62rem' }}
                                  >
                                    <i className="bi bi-youtube" />
                                    {pathVideos.length} Video{pathVideos.length === 1 ? '' : 's'}
                                  </span>
                                ) : (
                                  <span />
                                )}
                                {pct >= 75 ? (
                                  <i className="bi bi-check-circle-fill text-success" />
                                ) : (
                                  <i className="bi bi-lightning-charge-fill text-muted-ayuob opacity-50" />
                                )}
                              </div>
                              <span
                                className="rounded-4 d-inline-flex align-items-center justify-content-center mx-auto mb-2"
                                style={{ width: 48, height: 48, background: vis.bg, color: vis.color, fontSize: '1.45rem' }}
                              >
                                <i className={`bi ${vis.icon}`} />
                              </span>
                              <div className="fw-bold mb-1" style={{ fontSize: '0.88rem' }}>{p.title}</div>
                              <p className="text-muted-ayuob mb-3" style={{ fontSize: '0.73rem', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: 34 }}>
                                {p.description || p.category}
                              </p>

                              <div className="mt-auto text-start">
                                <div className="d-flex align-items-center gap-2 mb-1">
                                  <div className="progress flex-grow-1" style={{ height: 6 }}>
                                    <div className="progress-bar" style={{ width: `${pct}%`, backgroundColor: vis.bar }} />
                                  </div>
                                  <strong style={{ fontSize: '0.74rem' }}>{pct}%</strong>
                                </div>
                                <div className="text-muted-ayuob mb-2" style={{ fontSize: '0.7rem' }}>
                                  {totalSec > 0
                                    ? `${doneSec}/${totalSec} video sections`
                                    : linkedCourses > 0
                                      ? `${linkedCourses} course(s)`
                                      : p.status}
                                </div>
                                {pathVideos.length > 0 ? (
                                  <div className="d-flex gap-1">
                                    <button
                                      type="button"
                                      className="btn btn-primary-ayuob btn-sm flex-grow-1 rounded-3 fw-semibold"
                                      onClick={() => setVideoModalPath(p)}
                                    >
                                      <i className="bi bi-play-circle-fill me-1" />
                                      Watch &amp; Track
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-outline-secondary btn-sm rounded-3 px-2"
                                      title="Log study session"
                                      onClick={() => setSessionModal({ open: true, pathId: p.id, title: `${p.title} study session`, duration: 45, notes: '' })}
                                    >
                                      <i className="bi bi-clock-history" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="d-flex flex-column gap-1">
                                    <button
                                      type="button"
                                      className="btn btn-primary-ayuob btn-sm w-100 rounded-3 fw-semibold"
                                      onClick={() => setSessionModal({ open: true, pathId: p.id, title: `${p.title} study session`, duration: 45, notes: '' })}
                                    >
                                      Continue Learning →
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-link btn-sm p-0 text-decoration-none fw-semibold text-danger"
                                      style={{ fontSize: '0.72rem' }}
                                      onClick={() => setVideoModalPath(p)}
                                    >
                                      <i className="bi bi-youtube me-1" />
                                      Connect Video &amp; Auto-Track
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="col-12 col-xl-3">
                <div className="dash-card d-flex flex-column">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-bar-chart-steps text-primary" />
                      {trackCfg.sectionTitles.skills}
                    </h3>
                    <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setTab('skills')}>
                      View All →
                    </button>
                  </div>

                  {skills.loading ? (
                    <LoadingSkeleton rows={5} />
                  ) : skills.items.length === 0 ? (
                    <EmptyState
                      icon="bi-bar-chart-steps"
                      title="No skills tracked"
                      message={
                        track === 'health_science'
                          ? 'Track clinical skills like Vitals, OSCE History, Pharmacology Dosing, and Lab Diagnostics.'
                          : track === 'agricultural_science'
                            ? 'Track field competencies like Soil Testing, Drip Irrigation, Crop Rotation, and Pest ID.'
                            : 'Assess your skill levels and targets.'
                      }
                      action={<a href="/learning/skills/new" className="btn btn-accent btn-sm text-decoration-none">Add Skill</a>}
                    />
                  ) : (
                    <div className="d-flex flex-column gap-3">
                      {skills.items.slice(0, 5).map((sk, idx) => {
                        const lvl = Math.min(100, Math.max(0, Math.round(Number(sk.level) || 0)));
                        const bar = skillBarColor(idx);
                        return (
                          <div key={sk.id} className="d-flex align-items-center gap-2">
                            <span
                              className="rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0"
                              style={{ width: 28, height: 28, background: `${bar}20`, color: bar, fontSize: '0.82rem' }}
                            >
                              <i className="bi bi-stars" />
                            </span>
                            <div className="flex-grow-1 min-w-0">
                              <div className="d-flex justify-content-between align-items-center mb-1">
                                <span className="small fw-semibold text-truncate">{sk.name}</span>
                                <span className="small fw-bold ms-2" style={{ fontSize: '0.74rem' }}>{lvl}%</span>
                              </div>
                              <div className="progress" style={{ height: 6 }}>
                                <div className="progress-bar" style={{ width: `${lvl}%`, backgroundColor: bar }} />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Row 4: My Courses + Learning Analytics + Streak/Quick Actions */}
            <div className="row g-3 mb-3 align-items-stretch">
              <div className="col-12 col-xl-9">
                <div className="row g-3 h-100">
                  <div className="col-12 col-lg-7">
                    <div className="dash-card">
                      <div className="dash-card-head">
                        <h3 className="dash-card-title">
                          <i className="bi bi-play-circle-fill text-primary" />
                          {trackCfg.sectionTitles.courses}
                        </h3>
                        <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setTab('courses')}>
                          View All →
                        </button>
                      </div>

                      {courses.loading ? (
                        <LoadingSkeleton cards={3} />
                      ) : courses.items.length === 0 ? (
                        <EmptyState
                          icon="bi-mortarboard"
                          title="No courses yet"
                          message="Add your current courses and certifications."
                          action={<a href="/learning/courses/new" className="btn btn-accent btn-sm text-decoration-none">Add Course</a>}
                        />
                      ) : (
                        <div className="row g-2">
                          {courses.items.slice(0, 3).map((c) => {
                            const cov = courseCover(c.category);
                            const pct = Math.round(Number(c.progress) || 0);
                            const remainingHours = Math.max(0, Math.round((Number(c.hours_total || 0) - Number(c.hours_completed || 0)) * 10) / 10);
                            const badgeStyle = c.status === 'Completed'
                              ? { background: '#97f827', color: '#08172b' }
                              : c.status === 'In Progress'
                                ? { background: '#22c55e', color: '#fff' }
                                : { background: '#e2e8f0', color: '#1e293b' };
                            return (
                              <div className="col-12 col-md-4" key={c.id}>
                                <div className="course-card-v2">
                                  <div className="course-cover-v2" style={{ background: cov.gradient }}>
                                    <i className={`bi ${cov.icon}`} style={{ fontSize: '1.9rem', color: '#38bdf8', opacity: 0.9 }} />
                                    <span
                                      className="position-absolute badge rounded-pill fw-semibold"
                                      style={{ right: 8, bottom: 8, fontSize: '0.62rem', ...badgeStyle }}
                                    >
                                      {c.status}
                                    </span>
                                  </div>
                                  <div className="fw-bold small mb-2" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: 36 }}>
                                    {c.title}
                                  </div>
                                  <div className="mt-auto">
                                    <div className="d-flex align-items-center gap-2 mb-2">
                                      <div className="progress flex-grow-1" style={{ height: 5 }}>
                                        <div className="progress-bar" style={{ width: `${pct}%`, backgroundColor: '#22c55e' }} />
                                      </div>
                                      <span className="fw-semibold" style={{ fontSize: '0.68rem' }}>{pct}%</span>
                                    </div>
                                    <div className="d-flex align-items-center justify-content-between pt-2 border-top border-ayuob text-muted-ayuob" style={{ fontSize: '0.68rem' }}>
                                      <span>
                                        {c.status === 'Completed' ? (
                                          <><i className="bi bi-check-circle-fill text-success me-1" />Completed</>
                                        ) : remainingHours > 0 ? (
                                          <><i className="bi bi-clock me-1" />{remainingHours}h left</>
                                        ) : (
                                          <><i className="bi bi-play-fill me-1" />Start Course</>
                                        )}
                                      </span>
                                      {c.url ? (
                                        <a href={c.url} target="_blank" rel="noreferrer noopener" className="text-reset" aria-label={`Open ${c.title}`}>
                                          <i className="bi bi-arrow-right" />
                                        </a>
                                      ) : (
                                        <button type="button" className="btn btn-sm p-0 border-0 text-reset" onClick={() => setTab('courses')} aria-label={`Manage ${c.title}`}>
                                          <i className="bi bi-arrow-right" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="col-12 col-lg-5">
                    <div className="dash-card">
                      <div className="dash-card-head">
                        <h3 className="dash-card-title">
                          <i className="bi bi-bar-chart-fill text-primary" />
                          Learning Analytics
                        </h3>
                        <select
                          className="form-select form-select-sm w-auto rounded-pill px-3"
                          aria-label="Analytics range"
                          value={rangeDays}
                          onChange={(e) => setRangeDays(Number(e.target.value) as 7 | 14 | 30)}
                        >
                          <option value={30}>Last 30 Days</option>
                          <option value={14}>Last 14 Days</option>
                          <option value={7}>Last 7 Days</option>
                        </select>
                      </div>
                      <MultiLineChart
                        labels={analyticsSeries.labels}
                        series={[
                          { label: 'Study Hours', values: analyticsSeries.studyHours, color: '#2563eb', fill: true },
                          { label: 'Sessions', values: analyticsSeries.sessionCounts, color: '#22c55e', fill: true },
                        ]}
                        height={200}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-xl-3 d-flex flex-column gap-3">
                {/* My Streak */}
                <div className="dash-card">
                  <div className="dash-card-head mb-2">
                    <h3 className="dash-card-title">
                      <i className="bi bi-fire text-warning" />
                      {trackCfg.sectionTitles.streak}
                    </h3>
                  </div>
                  <div className="d-flex align-items-center justify-content-center gap-3 py-1">
                    <span
                      className="rounded-circle d-inline-flex align-items-center justify-content-center"
                      style={{ width: 54, height: 54, background: 'rgba(245, 158, 11, 0.14)', color: '#f97316', fontSize: '1.8rem' }}
                    >
                      <i className="bi bi-fire" />
                    </span>
                    <div>
                      <div className="fw-bold" style={{ fontSize: '1.7rem', lineHeight: 1 }}>{metrics.streak}</div>
                      <div className="small text-muted-ayuob fw-semibold">Days</div>
                    </div>
                  </div>
                  <div className="text-center mt-2">
                    <span className="badge rounded-pill px-3 py-1 fw-semibold" style={{ background: 'rgba(245, 158, 11, 0.16)', color: '#b45309', fontSize: '0.72rem' }}>
                      {metrics.streak > 0 ? 'Keep going! 🔥' : 'Log a session today! 🔥'}
                    </span>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="dash-card">
                  <div className="dash-card-head mb-2">
                    <h3 className="dash-card-title">
                      <i className="bi bi-lightning-charge-fill text-warning" />
                      Quick Actions
                    </h3>
                  </div>
                  <div className="row g-2">
                    <div className="col-6">
                      <a href="/learning/courses/new" className="cal-quick-tile text-decoration-none">
                        <i className="bi bi-book text-primary fs-5" />
                        <span>Add Course</span>
                      </a>
                    </div>
                    <div className="col-6">
                      <a href="/learning/sessions/new" className="cal-quick-tile text-decoration-none">
                        <i className="bi bi-clock-history text-success fs-5" />
                        <span>Log Session</span>
                      </a>
                    </div>
                    <div className="col-6">
                      <a href="/notes/new?category=Academic" className="cal-quick-tile">
                        <i className="bi bi-journal-plus text-purple fs-5" />
                        <span>Take Notes</span>
                      </a>
                    </div>
                    <div className="col-6">
                      <a href="/goals/new" className="cal-quick-tile">
                        <i className="bi bi-bullseye text-warning fs-5" />
                        <span>Learning Goal</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 5: Recent Activity + Achieve More Promo Banner */}
            <div className="row g-3">
              <div className="col-12 col-xl-8">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-clock-history text-primary" />
                      Recent Activity
                    </h3>
                    <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setTab('sessions')}>
                      View All →
                    </button>
                  </div>
                  {sessions.loading && courses.loading ? (
                    <LoadingSkeleton rows={3} />
                  ) : recentFeed.length === 0 ? (
                    <EmptyState icon="bi-journal-text" title="No learning activity yet" message="Log a study session or add a course to start tracking." />
                  ) : (
                    recentFeed.map((item) => (
                      <div className="activity-row align-items-center" key={item.id}>
                        <span className={`notif-ico ${item.badgeClass}`} style={{ width: 28, height: 28, fontSize: '0.8rem' }}>
                          <i className={`bi ${item.icon}`} />
                        </span>
                        <div className="flex-grow-1 min-w-0">
                          <div className="small fw-medium text-truncate">{item.text}</div>
                        </div>
                        <span className="notif-time">{timeAgo(item.date)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="col-12 col-xl-4">
                <div className="promo-dark-card h-100 d-flex flex-column justify-content-center">
                  <svg className="promo-art" viewBox="0 0 110 100" aria-hidden="true">
                    <circle cx="30" cy="24" r="2" fill="#97f827" opacity="0.8" />
                    <path d="M52 26 H86 L80 56 C78 66, 60 66, 58 56 Z" fill="#f59e0b" opacity="0.55" />
                    <rect x="64" y="64" width="10" height="14" fill="#fbbf24" opacity="0.55" />
                    <rect x="52" y="78" width="34" height="6" rx="3" fill="#fbbf24" opacity="0.65" />
                  </svg>
                  <div className="position-relative" style={{ zIndex: 1 }}>
                    <h4 className="fw-bold mb-1" style={{ fontSize: '1.08rem', color: '#fff' }}>
                      {trackCfg.sectionTitles.promoTitle}
                    </h4>
                    <p className="promo-sub mb-3">{trackCfg.sectionTitles.promoSub}</p>
                    <button type="button" className="btn btn-accent btn-sm rounded-pill px-3 fw-semibold" onClick={() => setTab('paths')}>
                      Explore Resources →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="mb-3">
            {tab === 'folders' && (
              <LearningFoldersPanel
                paths={paths.items}
                courses={courses.items}
                track={track}
                isTechUser={isTechUser}
                initialFolderId={selectedFolderId}
                onOpenPythonHub={() => setTab('python')}
                onOpenVideoModal={(p) => setVideoModalPath(p)}
                onOpenQuickSession={(pathId) => setSessionModal({ open: true, pathId, title: '', duration: 45, notes: '' })}
              />
            )}
            {tab === 'python' && isTechUser && (
              <PythonMasteryHub
                onPracticeInCodeStudio={(lesson) => {
                  setPracticeLessonId(lesson.id);
                  setTab('code');
                }}
                onSyncedWorkspace={reloadAll}
              />
            )}
            {tab === 'paths' && (
              <ResourceManager<LearningPath>
                title="Learning paths"
                path="/api/learning/paths"
                fields={pathFields}
                columns={pathColumnsWithVideo}
                query={{ page_size: 100 }}
                icon="bi-signpost-split-fill"
                createHref="/learning/new"
                importEntity="learning_paths"
                onChanged={reloadAll}
              />
            )}
            {tab === 'courses' && (
              <ResourceManager<Course>
                title="Courses"
                path="/api/learning/courses"
                fields={courseFields}
                columns={courseColumns}
                query={{ page_size: 100 }}
                icon="bi-mortarboard"
                createHref="/learning/courses/new"
                importEntity="courses"
                onChanged={reloadAll}
              />
            )}
            {tab === 'sessions' && (
              <ResourceManager<LearningSession>
                title="Study sessions"
                path="/api/learning/sessions"
                fields={sessionFields}
                columns={sessionColumns}
                query={{ page_size: 100, sort: 'session_date', dir: 'desc' }}
                icon="bi-journal-text"
                createHref="/learning/sessions/new"
                importEntity="sessions"
                initial={{ session_date: new Date().toISOString().slice(0, 10) }}
                onChanged={reloadAll}
              />
            )}
            {tab === 'skills' && (
              <ResourceManager<Skill>
                title="Skills"
                path="/api/learning/skills"
                fields={skillFields}
                columns={skillColumns}
                query={{ page_size: 100 }}
                icon="bi-bar-chart-steps"
                createHref="/learning/skills/new"
                importEntity="skills"
                onChanged={reloadAll}
              />
            )}
            {tab === 'code' && isTechUser && (
              <CodeStudio initialLessonId={practiceLessonId} onSessionLogged={reloadAll} />
            )}
          </div>
        )}

        {/* Quick Log Study Session Modal */}
        <Modal
          open={sessionModal.open}
          onClose={() => setSessionModal((s) => ({ ...s, open: false }))}
          title="Log study session"
        >
          <form onSubmit={saveQuickSession} noValidate>
            <div className="mb-3">
              <label className="form-label small fw-semibold" htmlFor="ls-title">Session title *</label>
              <input
                id="ls-title"
                className="form-control"
                placeholder="e.g. Deep Learning Backpropagation"
                value={sessionModal.title}
                onChange={(e) => setSessionModal((s) => ({ ...s, title: e.target.value }))}
              />
            </div>
            <div className="row g-3 mb-3">
              <div className="col-6">
                <label className="form-label small fw-semibold" htmlFor="ls-path">Learning path</label>
                <select
                  id="ls-path"
                  className="form-select"
                  value={sessionModal.pathId}
                  onChange={(e) => setSessionModal((s) => ({ ...s, pathId: e.target.value }))}
                >
                  <option value="">General</option>
                  {paths.items.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              </div>
              <div className="col-6">
                <label className="form-label small fw-semibold" htmlFor="ls-dur">Duration (min)</label>
                <input
                  id="ls-dur"
                  type="number"
                  min={1}
                  max={720}
                  className="form-control"
                  value={sessionModal.duration}
                  onChange={(e) => setSessionModal((s) => ({ ...s, duration: Number(e.target.value) }))}
                />
              </div>
            </div>
            <div className="mb-4">
              <label className="form-label small fw-semibold" htmlFor="ls-notes">Notes</label>
              <textarea
                id="ls-notes"
                rows={3}
                className="form-control"
                value={sessionModal.notes}
                onChange={(e) => setSessionModal((s) => ({ ...s, notes: e.target.value }))}
              />
            </div>
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" onClick={() => setSessionModal((s) => ({ ...s, open: false }))}>Cancel</button>
              <button type="submit" className="btn btn-accent" disabled={savingSession}>{savingSession ? 'Saving…' : 'Save session'}</button>
            </div>
          </form>
        </Modal>

        {/* Learning Path Video Theater & Auto-Tracker Modal */}
        <Modal
          open={Boolean(videoModalPath)}
          onClose={() => setVideoModalPath(null)}
          title={videoModalPath ? `${videoModalPath.title} — Video & Auto-Tracker` : 'Learning Path Video'}
          size="xl"
        >
          {videoModalPath && (
            <LinkedVideosWidget
              entityType="learning_path"
              entityId={videoModalPath.id}
              entityTitle={videoModalPath.title}
              courseName={videoModalPath.category}
              defaultSections={courses.items
                .filter((c) => c.learning_path_id === videoModalPath.id)
                .map((c) => c.title)}
              onProgressSynced={() => reloadAll()}
            />
          )}
        </Modal>
    </AppShell>
  );
}
