import { useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import ResourceManager, { type Field, type Column } from '../../components/ui/ResourceManager';
import { useApiData } from '../../hooks/useApi';
import StatCard from '../../components/ui/StatCard';
import ProgressBar from '../../components/ui/ProgressBar';
import type { Course, LearningPath, LearningSession, Skill } from '../../types';

const categories = ['Machine Learning', 'Deep Learning', 'Natural Language Processing', 'Python', 'Data Science', 'Software Engineering', 'Full-Stack Development', 'Research Methodology', 'Entrepreneurship', 'Graphic and UI/UX Design'];
const statuses = ['Not Started', 'In Progress', 'Completed'];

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
const sessionFields: Field[] = [
  { key: 'title', label: 'Session title', required: true },
  { key: 'session_date', label: 'Date', type: 'date' },
  { key: 'duration_minutes', label: 'Duration (minutes)', type: 'number', required: true },
  { key: 'notes', label: 'Notes', type: 'textarea' },
  { key: 'resource_url', label: 'Resource URL', type: 'url' },
];
const skillFields: Field[] = [
  { key: 'name', label: 'Skill', required: true },
  { key: 'category', label: 'Category', type: 'select', options: categories },
  { key: 'level', label: 'Current level (0-100)', type: 'number' },
  { key: 'target_level', label: 'Target level (0-100)', type: 'number' },
  { key: 'last_assessed_at', label: 'Last assessed', type: 'date' },
  { key: 'notes', label: 'Notes', type: 'textarea' },
];

const pathColumns: Column[] = [
  { key: 'title', label: 'Path', render: (r: LearningPath) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'category', label: 'Category' },
  { key: 'status', label: 'Status' },
  { key: 'progress', label: 'Progress', render: (r: LearningPath) => <div style={{ minWidth: 120 }}><ProgressBar value={Number(r.progress)} showValue={false} /></div> },
];
const courseColumns: Column[] = [
  { key: 'title', label: 'Course', render: (r: Course) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'provider', label: 'Provider' }, { key: 'category', label: 'Category' }, { key: 'status', label: 'Status' },
  { key: 'hours_completed', label: 'Hours', render: (r: Course) => `${r.hours_completed} / ${r.hours_total}` },
];
const sessionColumns: Column[] = [
  { key: 'title', label: 'Session', render: (r: LearningSession) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'session_date', label: 'Date', render: (r: LearningSession) => new Date(r.session_date).toLocaleDateString() },
  { key: 'duration_minutes', label: 'Minutes' }, { key: 'notes', label: 'Notes' },
];
const skillColumns: Column[] = [
  { key: 'name', label: 'Skill', render: (r: Skill) => <span className="fw-semibold small">{r.name}</span> },
  { key: 'category', label: 'Category' },
  { key: 'level', label: 'Level', render: (r: Skill) => <div style={{ minWidth: 120 }}><ProgressBar value={Number(r.level)} label={`${r.level} / ${r.target_level}`} /></div> },
];

export default function LearningPage() {
  const [tab, setTab] = useState<'paths' | 'courses' | 'sessions' | 'skills'>('paths');
  const stats = useApiData<{ stats: { learning_minutes: number; focus_sessions: number } }>('/api/analytics/summary');

  return (
    <ProtectedRoute>
      <AppShell title="Learning" subtitle="Learning paths, courses, study sessions and skills" breadcrumbs={['Learning']}>
        <div className="row g-3 mb-3">
          <div className="col-6 col-lg-3"><StatCard label="Study hours (30d)" value={((stats.data?.stats?.learning_minutes ?? 0) / 60).toFixed(1)} icon="bi-clock-history" /></div>
          <div className="col-6 col-lg-3"><StatCard label="Focus sessions (30d)" value={stats.data?.stats?.focus_sessions ?? 0} icon="bi-stopwatch" /></div>
          <div className="col-6 col-lg-3"><StatCard label="Tracked categories" value={categories.length} icon="bi-collection" /></div>
          <div className="col-6 col-lg-3"><StatCard label="Daily time available" value="~2h" icon="bi-calendar2-week" hint="From your owner profile" /></div>
        </div>
        <ul className="nav nav-tabs border-ayuob mb-3">{([['paths', 'Learning paths'], ['courses', 'Courses'], ['sessions', 'Study sessions'], ['skills', 'Skills']] as const).map(([key, label]) => (
          <li className="nav-item" key={key}><button className={`nav-link ${tab === key ? 'active' : ''}`} onClick={() => setTab(key)}>{label}</button></li>
        ))}</ul>
        {tab === 'paths' && <ResourceManager<LearningPath> title="Learning paths" path="/api/learning/paths" fields={pathFields} columns={pathColumns} query={{ page_size: 100 }} icon="bi-signpost-split-fill" />}
        {tab === 'courses' && <ResourceManager<Course> title="Courses" path="/api/learning/courses" fields={courseFields} columns={courseColumns} query={{ page_size: 100 }} icon="bi-mortarboard" />}
        {tab === 'sessions' && <ResourceManager<LearningSession> title="Study sessions" path="/api/learning/sessions" fields={sessionFields} columns={sessionColumns} query={{ page_size: 100, sort: 'session_date', dir: 'desc' }} icon="bi-journal-text" initial={{ session_date: new Date().toISOString().slice(0, 10) }} />}
        {tab === 'skills' && <ResourceManager<Skill> title="Skills" path="/api/learning/skills" fields={skillFields} columns={skillColumns} query={{ page_size: 100 }} icon="bi-bar-chart-steps" />}
      </AppShell>
    </ProtectedRoute>
  );
}
