import { useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import ResourceManager, { type Field, type Column } from '../../components/ui/ResourceManager';
import ImportButton from '../../components/import/ImportButton';
import { useAuth } from '../../hooks/useAuth';
import { useApiData, useApiList } from '../../hooks/useApi';
import PastelStatCard from '../../components/ui/PastelStatCard';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import { DoughnutChart, MultiLineChart } from '../../components/charts';
import type { Achievement, ResearchExperiment, ResearchPaper, ResearchProject, ResearchProjectStatus } from '../../types';

const projectFields: Field[] = [
  { key: 'title', label: 'Title', required: true },
  { key: 'status', label: 'Status', type: 'select', options: ['Idea', 'Active', 'On Hold', 'Completed', 'Published'] },
  { key: 'start_date', label: 'Start date', type: 'date' },
  { key: 'target_date', label: 'Target date', type: 'date' },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'research_questions', label: 'Research questions (one per line)', type: 'list', help: 'Enter each question on a new line.' },
  { key: 'hypothesis', label: 'Hypothesis', type: 'textarea' },
  { key: 'literature_review', label: 'Literature review', type: 'textarea' },
  { key: 'datasets', label: 'Datasets (one per line)', type: 'list' },
];
const paperFields: Field[] = [
  { key: 'title', label: 'Paper title', required: true },
  { key: 'authors', label: 'Authors' },
  { key: 'status', label: 'Publication status', type: 'select', options: ['Idea', 'Drafting', 'In Progress', 'Submitted', 'Under Review', 'Published'] },
  { key: 'journal', label: 'Journal' },
  { key: 'doi', label: 'DOI' },
  { key: 'publication_date', label: 'Publication date', type: 'date' },
  { key: 'document_url', label: 'Document URL', type: 'url' },
  { key: 'abstract', label: 'Abstract', type: 'textarea' },
];
function experimentFieldsFor(projects: ResearchProject[]): Field[] {
  return [
    { key: 'title', label: 'Experiment', required: true },
    {
      key: 'research_project_id',
      label: 'Research project',
      type: 'select',
      required: true,
      options: projects.map((p) => p.id),
      optionLabels: Object.fromEntries(projects.map((p) => [p.id, p.title])),
    },
    { key: 'status', label: 'Status', type: 'select', options: ['Planned', 'Running', 'Completed', 'Failed'] },
    { key: 'run_at', label: 'Run date', type: 'date' },
    { key: 'hypothesis', label: 'Hypothesis', type: 'textarea' },
    { key: 'method', label: 'Method', type: 'textarea' },
    { key: 'results', label: 'Results', type: 'textarea' },
  ];
}

const projectColumns: Column[] = [
  { key: 'title', label: 'Title', render: (r: ResearchProject) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'status', label: 'Status' },
  { key: 'target_date', label: 'Target', render: (r: ResearchProject) => r.target_date ? new Date(r.target_date).toLocaleDateString() : '—' },
  { key: 'description', label: 'Description' },
];
const paperColumns: Column[] = [
  { key: 'title', label: 'Paper', render: (r: ResearchPaper) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'status', label: 'Status' },
  { key: 'journal', label: 'Journal' },
  { key: 'doi', label: 'DOI' },
  { key: 'publication_date', label: 'Published', render: (r: ResearchPaper) => r.publication_date ? new Date(r.publication_date).toLocaleDateString() : '—' },
];
const experimentColumns: Column[] = [
  { key: 'title', label: 'Experiment', render: (r: ResearchExperiment) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'status', label: 'Status' },
  { key: 'run_at', label: 'Run date' },
  { key: 'results', label: 'Results' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function projectProgress(status: ResearchProjectStatus): number {
  switch (status) {
    case 'Published':
    case 'Completed':
      return 100;
    case 'Active':
      return 70;
    case 'On Hold':
      return 40;
    default:
      return 15;
  }
}

function projectStatusStyle(status: ResearchProjectStatus): { bg: string; color: string; label: string } {
  switch (status) {
    case 'Published':
    case 'Completed':
      return { bg: 'rgba(34, 197, 94, 0.16)', color: '#15803d', label: status };
    case 'Active':
      return { bg: 'rgba(132, 230, 31, 0.22)', color: '#14532d', label: 'In Progress' };
    case 'On Hold':
      return { bg: 'rgba(245, 158, 11, 0.16)', color: '#b45309', label: 'On Hold' };
    default:
      return { bg: 'rgba(124, 58, 237, 0.14)', color: '#6d28d9', label: 'Planning' };
  }
}

function thumbStyle(title: string): { gradient: string; icon: string; tags: string[] } {
  const t = title.toLowerCase();
  if (t.includes('climate') || t.includes('weather') || t.includes('sdg')) {
    return { gradient: 'linear-gradient(135deg, #0b2d39 0%, #0e7490 55%, #b45309 100%)', icon: 'bi-globe-americas', tags: ['Climate', 'AI'] };
  }
  if (t.includes('tts') || t.includes('speech') || t.includes('nlp') || t.includes('somali')) {
    return { gradient: 'linear-gradient(135deg, #0c2461 0%, #1d4ed8 60%, #38bdf8 100%)', icon: 'bi-soundwave', tags: ['NLP', 'Audio'] };
  }
  if (t.includes('digital') || t.includes('data') || t.includes('network')) {
    return { gradient: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 60%, #0284c7 100%)', icon: 'bi-diagram-3-fill', tags: ['Research', 'Digital'] };
  }
  return { gradient: 'linear-gradient(135deg, #071933 0%, #0e3264 60%, #15803d 100%)', icon: 'bi-flask-fill', tags: ['Science', 'Research'] };
}

function classifyTopic(text: string): string {
  const t = text.toLowerCase();
  if (t.includes('ai') || t.includes('ml') || t.includes('deep') || t.includes('llm') || t.includes('nlp') || t.includes('tts')) return 'AI & ML';
  if (t.includes('data') || t.includes('analytics') || t.includes('model')) return 'Data Science';
  if (t.includes('climate') || t.includes('sdg') || t.includes('environment')) return 'Climate & SDG';
  if (t.includes('edu') || t.includes('school') || t.includes('student') || t.includes('university')) return 'Education';
  return 'Others';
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

type Tab = 'overview' | 'projects' | 'papers' | 'experiments';

export default function ResearchPage() {
  return (
    <ProtectedRoute>
      <ResearchPageContent />
    </ProtectedRoute>
  );
}

function ResearchPageContent() {
  const { profile } = useAuth();
  const [tab, setTab] = useState<Tab>('overview');
  const [chartMonths, setChartMonths] = useState<6 | 12>(6);

  const researchProjects = useApiList<ResearchProject>('/api/research/projects', { page_size: 200, sort: 'updated_at', dir: 'desc' });
  const papers = useApiList<ResearchPaper>('/api/research/papers', { page_size: 200, sort: 'updated_at', dir: 'desc' });
  const experiments = useApiList<ResearchExperiment>('/api/research/experiments', { page_size: 200, sort: 'created_at', dir: 'desc' });
  const focus = useApiData<{ total_minutes: number }>('/api/focus/stats');
  const achievements = useApiList<Achievement>('/api/achievements', { page_size: 200 });

  const experimentFields = useMemo(() => experimentFieldsFor(researchProjects.items), [researchProjects.items]);

  function reloadAll() {
    void Promise.all([researchProjects.reload(), papers.reload(), experiments.reload()]);
  }

  const metrics = useMemo(() => {
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const yearPrefix = new Date().toISOString().slice(0, 4);

    const totalPapers = papers.items.length;
    const papersMonth = papers.items.filter((p) => p.created_at?.slice(0, 7) === monthPrefix).length;
    const totalProjects = researchProjects.items.length;
    const activeProjects = researchProjects.items.filter((p) => p.status === 'Active').length;
    const ideasAndExperiments = researchProjects.items.filter((p) => p.status === 'Idea').length + experiments.items.length;
    const expMonth = experiments.items.filter((e) => e.created_at?.slice(0, 7) === monthPrefix).length;
    const publications = papers.items.filter((p) => p.status === 'Published').length;
    const pubThisYear = papers.items.filter((p) => p.status === 'Published' && (p.publication_date || p.updated_at).slice(0, 4) === yearPrefix).length;

    const focusHours = Math.round((focus.data?.total_minutes ?? 0) / 60);
    const researchAchievements = achievements.items.filter((a) => a.category.toLowerCase().includes('research')).length || achievements.items.length;

    return {
      totalPapers,
      papersMonth,
      totalProjects,
      activeProjects,
      ideasAndExperiments,
      expMonth,
      publications,
      pubThisYear,
      focusHours,
      researchAchievements,
    };
  }, [papers.items, researchProjects.items, experiments.items, focus.data, achievements.items]);

  const overviewSeries = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: chartMonths }, (_, idx) => {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (chartMonths - 1 - idx), 1));
      return { key: d.toISOString().slice(0, 7), label: MONTHS[d.getUTCMonth()] };
    });
    const papersVals = months.map((m) => papers.items.filter((p) => p.created_at.slice(0, 7) <= m.key).length);
    const projectsVals = months.map((m) => researchProjects.items.filter((p) => p.created_at.slice(0, 7) <= m.key).length);
    const expVals = months.map((m) => experiments.items.filter((e) => e.created_at.slice(0, 7) <= m.key).length);
    return { labels: months.map((m) => m.label), papersVals, projectsVals, expVals };
  }, [papers.items, researchProjects.items, experiments.items, chartMonths]);

  const categoryBreakdown = useMemo(() => {
    const buckets: Record<string, number> = {
      'AI & ML': 0,
      'Data Science': 0,
      'Climate & SDG': 0,
      Education: 0,
      Others: 0,
    };
    const combined = [
      ...researchProjects.items.map((p) => `${p.title} ${p.description ?? ''}`),
      ...papers.items.map((p) => `${p.title} ${p.abstract ?? ''}`),
      ...experiments.items.map((e) => `${e.title} ${e.hypothesis ?? ''}`),
    ];
    for (const text of combined) {
      buckets[classifyTopic(text)] += 1;
    }
    const total = combined.length;
    const entries = Object.entries(buckets).map(([name, count]) => ({
      name,
      count,
      pct: total ? Math.round((count / total) * 100) : 0,
    }));
    return { total, entries };
  }, [researchProjects.items, papers.items, experiments.items]);

  const recentActivity = useMemo(() => {
    const list: { id: string; icon: string; color: string; dot: string; label: string; title: string; date: string }[] = [];
    for (const p of papers.items.slice(0, 5)) {
      list.push({
        id: `paper-${p.id}`,
        icon: 'bi-file-earmark-text-fill',
        color: '#2563eb',
        dot: '#2563eb',
        label: `Paper (${p.status})`,
        title: p.title,
        date: p.updated_at || p.created_at,
      });
    }
    for (const rp of researchProjects.items.slice(0, 5)) {
      list.push({
        id: `proj-${rp.id}`,
        icon: 'bi-flask-fill',
        color: '#22c55e',
        dot: '#22c55e',
        label: `Project (${rp.status})`,
        title: rp.title,
        date: rp.updated_at || rp.created_at,
      });
    }
    for (const ex of experiments.items.slice(0, 5)) {
      list.push({
        id: `exp-${ex.id}`,
        icon: 'bi-lightbulb-fill',
        color: '#7c3aed',
        dot: '#7c3aed',
        label: `Experiment (${ex.status})`,
        title: ex.title,
        date: ex.updated_at || ex.created_at,
      });
    }
    return list.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
  }, [papers.items, researchProjects.items, experiments.items]);

  const deadlines = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const list: { id: string; title: string; date: string; urgency: 'High' | 'Medium' | 'Low' }[] = [];
    for (const rp of researchProjects.items) {
      if (!rp.target_date || ['Completed', 'Published'].includes(rp.status)) continue;
      const days = Math.ceil((Date.parse(rp.target_date) - Date.parse(today)) / 864e5);
      list.push({
        id: `rp-${rp.id}`,
        title: rp.title,
        date: rp.target_date,
        urgency: days <= 7 ? 'High' : days <= 21 ? 'Medium' : 'Low',
      });
    }
    for (const p of papers.items) {
      if (!p.publication_date || p.status === 'Published') continue;
      const days = Math.ceil((Date.parse(p.publication_date) - Date.parse(today)) / 864e5);
      list.push({
        id: `pp-${p.id}`,
        title: p.title,
        date: p.publication_date,
        urgency: days <= 7 ? 'High' : days <= 21 ? 'Medium' : 'Low',
      });
    }
    return list.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  }, [researchProjects.items, papers.items]);

  const categoryColors = ['#2563eb', '#22c55e', '#7c3aed', '#f59e0b', '#94a3b8'];

  return (
    <AppShell title="Research" subtitle="Research projects, papers, experiments and publications" breadcrumbs={['Research']} hideHeader>
        {/* Top Dark Hero Banner */}
        <div className="hero-banner-dark mb-4">
          <svg className="hero-banner-art" viewBox="0 0 380 140" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
            <defs>
              <radialGradient id="res-glow" cx="76%" cy="40%" r="55%">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#97f827" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="380" height="140" fill="url(#res-glow)" />
            <circle cx="290" cy="48" r="56" fill="#38bdf8" opacity="0.1" />
            <circle cx="330" cy="96" r="40" fill="#97f827" opacity="0.12" />
          </svg>

          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 position-relative" style={{ zIndex: 1 }}>
            <div className="d-flex align-items-center gap-3">
              <span
                className="rounded-4 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: 62, height: 62, background: 'rgba(56, 189, 248, 0.16)', border: '1px solid rgba(56, 189, 248, 0.35)', fontSize: '1.75rem', color: '#38bdf8' }}
              >
                <i className="bi bi-flask-fill" />
              </span>
              <div>
                <h1 className="fw-bold mb-1" style={{ fontSize: '1.48rem' }}>
                  Research. Discover. <span style={{ color: '#97f827' }}>Innovate.</span>
                </h1>
                <p className="mb-1" style={{ color: 'rgba(255,255,255,0.82)', fontSize: '0.86rem' }}>
                  Explore knowledge, conduct research, and contribute to science.
                </p>
                <div className="fst-italic" style={{ color: 'rgba(255,255,255,0.68)', fontSize: '0.76rem' }}>
                  “Research today, innovation tomorrow.”
                </div>
              </div>
            </div>

            <div className="d-flex flex-column align-items-md-end gap-2">
              <div
                className="d-inline-flex align-items-center gap-2 px-3 py-2 rounded-3"
                style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.14)', fontSize: '0.78rem' }}
              >
                <i className="bi bi-mortarboard-fill text-info" />
                <span className="fw-semibold">{profile?.academic_institution || (profile?.is_owner ? 'Zamzam University of Science and Technology' : 'Research Hub')}</span>
              </div>

              <div className="d-flex flex-wrap align-items-center justify-content-md-end gap-2">
                <div className="view-switcher" style={{ background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.16)' }} role="group" aria-label="Research sections">
                  {([
                    ['overview', 'Overview'],
                    ['projects', 'Projects'],
                    ['papers', 'Papers'],
                    ['experiments', 'Experiments'],
                  ] as [Tab, string][]).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`view-switcher-btn ${tab === key ? 'active' : ''}`}
                      style={tab === key ? { background: '#97f827', color: '#08172b' } : { color: '#e2e8f0' }}
                      onClick={() => setTab(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <ImportButton
                  entity="research_projects"
                  size="sm"
                  label="Import"
                  className="btn-light text-dark border-0 rounded-3 px-3 py-2"
                  onImported={reloadAll}
                />
                <a
                  href="/research/new"
                  className="btn btn-accent btn-sm rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1 text-decoration-none fw-bold"
                >
                  <i className="bi bi-plus-lg" />
                  <span>New Research Project</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Pastel KPI Cards */}
        <div className="row g-3 mb-4">
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="blue"
              icon="bi-file-earmark-text-fill"
              value={papers.loading ? '…' : metrics.totalPapers}
              label="Research Papers"
              sublabel={`(+${metrics.papersMonth} this month)`}
              badge={`↑ +${metrics.papersMonth}`}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="green"
              icon="bi-flask-fill"
              value={researchProjects.loading ? '…' : metrics.totalProjects}
              label="Research Projects"
              sublabel={`(${metrics.activeProjects} active)`}
              badge={`${metrics.activeProjects} active`}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="purple"
              icon="bi-lightbulb-fill"
              value={experiments.loading ? '…' : metrics.ideasAndExperiments}
              label="Ideas & Experiments"
              sublabel={`(+${metrics.expMonth} this month)`}
              badge={`↑ +${metrics.expMonth}`}
            />
          </div>
          <div className="col-6 col-xl-3">
            <PastelStatCard
              variant="amber"
              icon="bi-book-fill"
              value={papers.loading ? '…' : metrics.publications}
              label="Publications"
              sublabel={`(+${metrics.pubThisYear} this year)`}
              badge={`${metrics.totalPapers ? Math.round((metrics.publications / metrics.totalPapers) * 100) : 0}%`}
            />
          </div>
        </div>

        {tab === 'overview' ? (
          <>
            {/* Row 3: Research Overview + Research Categories + Turn Your Ideas Into Impact */}
            <div className="row g-3 mb-3 align-items-stretch">
              <div className="col-12 col-xl-5">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-bar-chart-fill text-primary" />
                      Research Overview
                    </h3>
                    <select
                      className="form-select form-select-sm w-auto rounded-pill px-3"
                      aria-label="Research chart range"
                      value={chartMonths}
                      onChange={(e) => setChartMonths(Number(e.target.value) as 6 | 12)}
                    >
                      <option value={6}>Last 6 Months</option>
                      <option value={12}>Last 12 Months</option>
                    </select>
                  </div>
                  <MultiLineChart
                    labels={overviewSeries.labels}
                    series={[
                      { label: 'Papers', values: overviewSeries.papersVals, color: '#2563eb', fill: true },
                      { label: 'Projects', values: overviewSeries.projectsVals, color: '#22c55e', fill: false },
                      { label: 'Experiments', values: overviewSeries.expVals, color: '#7c3aed', fill: false },
                    ]}
                    height={210}
                  />
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-4">
                <div className="dash-card d-flex flex-column">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-pie-chart-fill text-primary" />
                      Research Categories
                    </h3>
                  </div>
                  <div className="d-flex align-items-center gap-3 my-auto">
                    <div style={{ width: 136, flexShrink: 0 }}>
                      <DoughnutChart
                        labels={categoryBreakdown.entries.map((e) => e.name)}
                        values={categoryBreakdown.total ? categoryBreakdown.entries.map((e) => e.count) : [1, 0, 0, 0, 0]}
                        colors={categoryColors}
                        showLegend={false}
                        cutout="72%"
                        borderRadius={5}
                        centerLabel={String(categoryBreakdown.total)}
                        centerSub="Total"
                        height={136}
                      />
                    </div>
                    <div className="flex-grow-1 small" style={{ fontSize: '0.76rem' }}>
                      {categoryBreakdown.entries.map((entry, idx) => (
                        <div key={entry.name} className="d-flex align-items-center justify-content-between py-1">
                          <span className="d-inline-flex align-items-center gap-2 text-truncate">
                            <span className="status-dot" style={{ background: categoryColors[idx] }} />
                            <span className="text-truncate">{entry.name}</span>
                          </span>
                          <strong className="ms-2">{entry.pct}%</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-3">
                <div className="impact-card-mint">
                  <div>
                    <div className="d-flex align-items-center gap-2 mb-2">
                      <span
                        className="rounded-3 d-inline-flex align-items-center justify-content-center"
                        style={{ width: 38, height: 38, background: 'rgba(8, 32, 50, 0.12)', fontSize: '1.2rem' }}
                      >
                        <i className="bi bi-cpu-fill" />
                      </span>
                      <h4 className="fw-bold mb-0" style={{ fontSize: '1.05rem', lineHeight: 1.2 }}>
                        Turn Your Ideas<br />Into Impact
                      </h4>
                    </div>
                    <p className="small mb-3" style={{ opacity: 0.85 }}>
                      Conduct research, solve real problems, and build a better future.
                    </p>
                  </div>
                  <div>
                    <a href="/research/new" className="btn btn-primary-ayuob btn-sm rounded-3 px-3 fw-semibold text-decoration-none">
                      Start Research →
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 4: My Research Projects + Recent Research Activity + Quick Actions */}
            <div className="row g-3 mb-3 align-items-stretch">
              <div className="col-12 col-xl-5">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-journal-bookmark-fill text-primary" />
                      My Research Projects
                    </h3>
                    <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setTab('projects')}>
                      View All →
                    </button>
                  </div>

                  {researchProjects.loading ? (
                    <LoadingSkeleton rows={4} />
                  ) : researchProjects.items.length === 0 ? (
                    <EmptyState
                      icon="bi-flask"
                      title="No research projects yet"
                      message="Define your research questions, hypotheses, and datasets."
                      action={<a href="/research/new" className="btn btn-accent btn-sm text-decoration-none">Add Research Project</a>}
                    />
                  ) : (
                    <div className="d-flex flex-column gap-3">
                      {researchProjects.items.slice(0, 3).map((rp) => {
                        const thumb = thumbStyle(rp.title);
                        const pct = projectProgress(rp.status);
                        const st = projectStatusStyle(rp.status);
                        return (
                          <div key={rp.id} className="d-flex align-items-center gap-3 pb-2 border-bottom border-ayuob">
                            <span
                              className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0 text-white"
                              style={{ width: 68, height: 52, background: thumb.gradient, fontSize: '1.35rem' }}
                            >
                              <i className={`bi ${thumb.icon}`} />
                            </span>
                            <div className="flex-grow-1 min-w-0">
                              <div className="fw-bold small text-truncate">{rp.title}</div>
                              <div className="d-flex flex-wrap gap-1 my-1">
                                {thumb.tags.map((tg) => (
                                  <span key={tg} className="badge rounded-pill bg-primary-subtle text-primary" style={{ fontSize: '0.62rem' }}>
                                    {tg}
                                  </span>
                                ))}
                                {rp.datasets?.length > 0 && (
                                  <span className="badge rounded-pill bg-body-tertiary border border-ayuob text-muted-ayuob" style={{ fontSize: '0.62rem' }}>
                                    {rp.datasets.length} dataset{rp.datasets.length === 1 ? '' : 's'}
                                  </span>
                                )}
                              </div>
                              <div className="d-flex align-items-center gap-2">
                                <div className="progress flex-grow-1" style={{ height: 5 }}>
                                  <div className="progress-bar" style={{ width: `${pct}%`, backgroundColor: '#22c55e' }} />
                                </div>
                                <span className="fw-semibold" style={{ fontSize: '0.68rem' }}>{pct}%</span>
                              </div>
                            </div>
                            <span className="badge rounded-pill fw-semibold flex-shrink-0" style={{ background: st.bg, color: st.color, fontSize: '0.66rem' }}>
                              {st.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-4">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-clock-history text-primary" />
                      Recent Research Activity
                    </h3>
                    <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setTab('experiments')}>
                      View All →
                    </button>
                  </div>
                  {recentActivity.length === 0 ? (
                    <EmptyState icon="bi-clock-history" title="No research activity yet" message="Papers, projects, and experiments appear here." />
                  ) : (
                    <div className="goal-milestone-rail">
                      {recentActivity.map((item) => (
                        <div className="goal-milestone-item" key={item.id}>
                          <span className="goal-milestone-dot" style={{ background: item.dot }} />
                          <div className="d-flex align-items-start gap-2">
                            <span className="text-muted-ayuob text-nowrap" style={{ fontSize: '0.68rem', minWidth: 62 }}>
                              {timeAgo(item.date)}
                            </span>
                            <div className="min-w-0 flex-grow-1">
                              <div className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>{item.label}</div>
                              <div className="small fw-semibold text-truncate">{item.title}</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-3">
                <div className="dash-card">
                  <div className="dash-card-head mb-3">
                    <h3 className="dash-card-title">
                      <i className="bi bi-lightning-charge-fill text-warning" />
                      Quick Actions
                    </h3>
                  </div>
                  <div className="row g-2">
                    <div className="col-6">
                      <a href="/research/new" className="cal-quick-tile text-decoration-none">
                        <i className="bi bi-folder-plus text-primary fs-5" />
                        <span>Add Research Project</span>
                      </a>
                    </div>
                    <div className="col-6">
                      <a href="/research/papers/new" className="cal-quick-tile text-decoration-none">
                        <i className="bi bi-file-earmark-plus text-primary fs-5" />
                        <span>New Research Paper</span>
                      </a>
                    </div>
                    <div className="col-6">
                      <a href="/notes/new?category=Research" className="cal-quick-tile">
                        <i className="bi bi-journal-text text-primary fs-5" />
                        <span>Write Notes</span>
                      </a>
                    </div>
                    <div className="col-6">
                      <a href="/research/experiments/new" className="cal-quick-tile text-decoration-none">
                        <i className="bi bi-activity text-primary fs-5" />
                        <span>New Experiment</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Row 5: Upcoming Deadlines + Research Statistics + Advance Your Research Journey */}
            <div className="row g-3 align-items-stretch">
              <div className="col-12 col-xl-5">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-calendar-event text-primary" />
                      Upcoming Deadlines
                    </h3>
                    <button type="button" className="btn btn-link btn-sm dash-link p-0 text-decoration-none" onClick={() => setTab('papers')}>
                      View All →
                    </button>
                  </div>
                  {deadlines.length === 0 ? (
                    <EmptyState icon="bi-calendar-check" title="No upcoming deadlines" message="Set target or publication dates on your research items." />
                  ) : (
                    deadlines.map((d) => {
                      const dotColor = d.urgency === 'High' ? '#ef4444' : d.urgency === 'Medium' ? '#f59e0b' : '#2563eb';
                      const pillClass = d.urgency === 'High' ? 'priority-high' : d.urgency === 'Medium' ? 'filter-chip-high' : 'priority-medium';
                      return (
                        <div key={d.id} className="activity-row align-items-center">
                          <span className="status-dot" style={{ background: dotColor, width: 8, height: 8 }} />
                          <span className="text-muted-ayuob text-nowrap" style={{ fontSize: '0.73rem', minWidth: 84 }}>
                            {new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                          </span>
                          <span className="small fw-medium flex-grow-1 text-truncate">{d.title}</span>
                          <span className={`priority-pill ${pillClass}`}>{d.urgency}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-4">
                <div className="dash-card">
                  <div className="dash-card-head">
                    <h3 className="dash-card-title">
                      <i className="bi bi-bar-chart-fill text-primary" />
                      Research Statistics
                    </h3>
                    <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob" style={{ fontSize: '0.68rem' }}>
                      This Year
                    </span>
                  </div>
                  <div className="row g-2 text-center">
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary h-100">
                        <i className="bi bi-file-earmark-text-fill text-primary fs-4 d-block mb-1" />
                        <div className="fw-bold">{metrics.totalPapers}</div>
                        <div className="text-muted-ayuob" style={{ fontSize: '0.68rem' }}>Papers</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary h-100">
                        <i className="bi bi-flask-fill text-success fs-4 d-block mb-1" />
                        <div className="fw-bold">{metrics.totalProjects}</div>
                        <div className="text-muted-ayuob" style={{ fontSize: '0.68rem' }}>Projects</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary h-100">
                        <i className="bi bi-clock-fill text-purple fs-4 d-block mb-1" />
                        <div className="fw-bold">{metrics.focusHours}h</div>
                        <div className="text-muted-ayuob" style={{ fontSize: '0.68rem' }}>Study Time</div>
                      </div>
                    </div>
                    <div className="col-3">
                      <div className="p-2 rounded-3 bg-body-tertiary h-100">
                        <i className="bi bi-trophy-fill text-warning fs-4 d-block mb-1" />
                        <div className="fw-bold">{metrics.researchAchievements}</div>
                        <div className="text-muted-ayuob" style={{ fontSize: '0.68rem' }}>Achievements</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-md-6 col-xl-3">
                <div className="promo-dark-card h-100 d-flex flex-column justify-content-center">
                  <svg className="promo-art" viewBox="0 0 110 100" aria-hidden="true">
                    <circle cx="80" cy="40" r="28" fill="#97f827" opacity="0.16" />
                    <path d="M76 82 V48" stroke="#84e61f" strokeWidth="3" strokeLinecap="round" />
                    <path d="M76 58 C62 56, 56 44, 62 36 C72 38, 76 48, 76 58 Z" fill="#84e61f" opacity="0.8" />
                    <path d="M76 50 C88 46, 94 34, 88 26 C78 30, 76 40, 76 50 Z" fill="#22c55e" opacity="0.9" />
                  </svg>
                  <div className="position-relative" style={{ zIndex: 1 }}>
                    <h4 className="fw-bold mb-1" style={{ fontSize: '1rem', color: '#fff', lineHeight: 1.25 }}>
                      Advance Your<br />Research Journey
                    </h4>
                    <p className="promo-sub mb-3">Explore, learn and make an impact with AYUOB OS.</p>
                    <button type="button" className="btn btn-accent btn-sm rounded-pill px-3 fw-semibold" onClick={() => setTab('papers')}>
                      Explore More →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="mb-3">
            {tab === 'projects' && (
              <ResourceManager<ResearchProject>
                title="Research projects"
                path="/api/research/projects"
                fields={projectFields}
                columns={projectColumns}
                query={{ page_size: 100 }}
                icon="bi-flask"
                createHref="/research/new"
                importEntity="research_projects"
                onChanged={reloadAll}
              />
            )}
            {tab === 'papers' && (
              <ResourceManager<ResearchPaper>
                title="Research papers"
                path="/api/research/papers"
                fields={paperFields}
                columns={paperColumns}
                query={{ page_size: 100 }}
                icon="bi-file-earmark-text"
                createHref="/research/papers/new"
                importEntity="papers"
                onChanged={reloadAll}
              />
            )}
            {tab === 'experiments' && (
              <ResourceManager<ResearchExperiment>
                title="Experiments"
                path="/api/research/experiments"
                fields={experimentFields}
                columns={experimentColumns}
                query={{ page_size: 100 }}
                createHref="/research/experiments/new"
                icon="bi-beaker"
                onChanged={reloadAll}
              />
            )}
          </div>
        )}
    </AppShell>
  );
}
