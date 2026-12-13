import { useCallback, useMemo, useState, type CSSProperties } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import ResourceManager, { type Field, type Column } from '../../components/ui/ResourceManager';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { Achievement } from '../../types';
import PastelStatCard from '../../components/ui/PastelStatCard';
import EmptyState from '../../components/ui/EmptyState';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import ImportButton from '../../components/import/ImportButton';

const achievementCategories = [
  'Completed Projects',
  'Published Research',
  'Completed Courses',
  'Certificates',
  'Awards',
  'Major Milestones',
  'Personal Achievements',
];

const fields: Field[] = [
  { key: 'title', label: 'Title', required: true },
  { key: 'category', label: 'Category', type: 'select', options: achievementCategories },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'earned_at', label: 'Earned at', type: 'datetime' },
];

const columns: Column[] = [
  { key: 'title', label: 'Achievement', render: (r: Achievement) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'category', label: 'Category' },
  { key: 'source', label: 'Source', render: (r: Achievement) => <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob text-capitalize">{r.source}</span> },
  { key: 'earned_at', label: 'Earned', render: (r: Achievement) => new Date(r.earned_at).toLocaleDateString() },
];

function categoryStyle(cat: string): { icon: string; bg: string; color: string; border: string } {
  const c = (cat || '').toLowerCase();
  if (c.includes('project')) return { icon: 'bi-rocket-takeoff-fill', bg: 'rgba(37,99,235,0.12)', color: '#1d4ed8', border: '#2563eb' };
  if (c.includes('research')) return { icon: 'bi-eyedropper', bg: 'rgba(124,58,237,0.12)', color: '#6d28d9', border: '#7c3aed' };
  if (c.includes('course')) return { icon: 'bi-mortarboard-fill', bg: 'rgba(34,197,94,0.14)', color: '#15803d', border: '#22c55e' };
  if (c.includes('cert')) return { icon: 'bi-patch-check-fill', bg: 'rgba(14,165,233,0.14)', color: '#0369a1', border: '#0ea5e9' };
  if (c.includes('award')) return { icon: 'bi-award-fill', bg: 'rgba(245,158,11,0.16)', color: '#b45309', border: '#f59e0b' };
  if (c.includes('milestone')) return { icon: 'bi-flag-fill', bg: 'rgba(12,36,68,0.12)', color: '#0c2444', border: '#0c2444' };
  return { icon: 'bi-trophy-fill', bg: 'rgba(132,230,31,0.18)', color: '#14532d', border: '#84e61f' };
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function AchievementsPage() {
  return (
    <ProtectedRoute>
      <AchievementsPageContent />
    </ProtectedRoute>
  );
}

function AchievementsPageContent() {
  const all = useApiList<Achievement>('/api/achievements', { page_size: 300, sort: 'earned_at', dir: 'desc' });
  const [tab, setTab] = useState<'showcase' | 'manage'>('showcase');
  const [catFilter, setCatFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'auto' | 'manual'>('all');
  const [search, setSearch] = useState('');
  const [syncing, setSyncing] = useState(false);
  const toast = useToast();

  const auto = useMemo(() => all.items.filter((a) => a.source === 'auto'), [all.items]);
  const manual = useMemo(() => all.items.filter((a) => a.source !== 'auto'), [all.items]);
  const uniqueCategories = useMemo(() => new Set(all.items.map((a) => a.category)).size, [all.items]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.items.filter((a) => {
      if (catFilter !== 'All' && a.category !== catFilter) return false;
      if (sourceFilter === 'auto' && a.source !== 'auto') return false;
      if (sourceFilter === 'manual' && a.source === 'auto') return false;
      if (q && !a.title.toLowerCase().includes(q) && !(a.description ?? '').toLowerCase().includes(q) && !a.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [all.items, catFilter, sourceFilter, search]);

  const spotlight = all.items[0] ?? null;

  const categoryBreakdown = useMemo(() => {
    const total = Math.max(1, all.items.length);
    return achievementCategories.map((cat) => {
      const count = all.items.filter((a) => a.category === cat).length;
      return {
        name: cat,
        count,
        pct: Math.round((count / total) * 100),
        style: categoryStyle(cat),
      };
    });
  }, [all.items]);

  const sync = useCallback(async () => {
    try {
      setSyncing(true);
      const result = await api.post<{ created: number }>('/api/achievements/sync', {});
      toast.success('Achievements synced', `${result.created} new achievement(s) from verified records`);
      await all.reload();
    } catch (err) {
      toast.error('Could not sync achievements', err instanceof Error ? err.message : undefined);
    } finally {
      setSyncing(false);
    }
  }, [toast, all]);

  return (
    <AppShell title="Achievements" subtitle="Milestones, publications, certificates and awards" breadcrumbs={['Achievements']} hideHeader>
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="subpage-crumb">
        <a href="/dashboard" aria-label="Dashboard"><i className="bi bi-house-door" /></a>
        <i className="bi bi-chevron-right" style={{ fontSize: '0.65rem' }} />
        <span className="fw-semibold text-reset">Achievements</span>
      </nav>

      {/* Header Row */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <span
            className="subpage-icon"
            style={{ background: 'linear-gradient(135deg, #fef3c7, #fde68a)', color: '#b45309' }}
            aria-hidden="true"
          >
            <i className="bi bi-trophy-fill" />
          </span>
          <div>
            <h1 className="page-title fw-bold">Achievements</h1>
            <p className="page-subtitle mb-0">Milestones, publications, certificates and awards earned across AYUOB OS.</p>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <div className="view-switcher" role="group" aria-label="Achievements view">
            <button type="button" className={`view-switcher-btn ${tab === 'showcase' ? 'active' : ''}`} onClick={() => setTab('showcase')}>
              <i className="bi bi-grid-fill" />Showcase
            </button>
            <button type="button" className={`view-switcher-btn ${tab === 'manage' ? 'active' : ''}`} onClick={() => setTab('manage')}>
              <i className="bi bi-pencil-square" />Manage Manual
            </button>
          </div>
          <button type="button" className="btn btn-outline-secondary btn-sm rounded-3 px-3 py-2 fw-semibold" onClick={() => void sync()} disabled={syncing}>
            <i className="bi bi-arrow-repeat me-1" />{syncing ? 'Syncing…' : 'Sync Records'}
          </button>
          <ImportButton entity="achievements" label="Import" onImported={() => void all.reload()} />
          <a href="/achievements/new" className="btn btn-accent rounded-3 px-3 py-2 d-inline-flex align-items-center gap-1 text-decoration-none">
            <i className="bi bi-plus-lg" />Add Achievement
          </a>
        </div>
      </div>

      {/* 4 Pastel KPI Cards */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-3">
          <PastelStatCard variant="amber" icon="bi-trophy-fill" value={all.loading ? '…' : all.total} label="Total Achievements" badge="Verified" />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard variant="green" icon="bi-patch-check-fill" value={all.loading ? '…' : auto.length} label="Auto-Verified" badge="From records" />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard variant="blue" icon="bi-award-fill" value={all.loading ? '…' : manual.length} label="Manual Awards" badge="Custom" />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard variant="purple" icon="bi-collection-fill" value={all.loading ? '…' : uniqueCategories} label="Categories" badge={`${uniqueCategories}/7 unlocked`} />
        </div>
      </div>

      {tab === 'showcase' ? (
        <div className="row g-4 align-items-start">
          {/* LEFT MAIN COLUMN: Spotlight + Filter Bar + Trophy Grid */}
          <div className="col-12 col-xl-8 d-flex flex-column gap-3">
            {/* Featured Spotlight Banner */}
            {!all.loading && spotlight && (
              <div className="ach-spotlight">
                <div className="new-proj-preview-waves" />
                <div className="position-relative z-1 d-flex flex-wrap align-items-center justify-content-between gap-3">
                  <div className="d-flex align-items-center gap-3 min-w-0 flex-grow-1">
                    <div
                      className="rounded-4 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                      style={{
                        width: 64,
                        height: 64,
                        background: 'rgba(250, 204, 21, 0.18)',
                        border: '1px solid rgba(250, 204, 21, 0.48)',
                        color: '#fde047',
                        fontSize: '1.85rem',
                        boxShadow: '0 8px 24px rgba(250, 204, 21, 0.2)',
                      }}
                    >
                      <i className={`bi ${categoryStyle(spotlight.category).icon}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                        <span className="badge rounded-pill fw-bold" style={{ background: '#97f827', color: '#08172b', fontSize: '0.68rem' }}>
                          <i className="bi bi-stars me-1" />Latest Highlight
                        </span>
                        <span className="badge rounded-pill" style={{ background: 'rgba(255,255,255,0.14)', color: '#e2e8f0', fontSize: '0.68rem' }}>
                          {spotlight.category}
                        </span>
                        <span className="small" style={{ color: 'rgba(226,232,240,0.75)', fontSize: '0.74rem' }}>
                          <i className="bi bi-calendar-check me-1" />{fmtDate(spotlight.earned_at)}
                        </span>
                      </div>
                      <h3 className="fw-bold text-white mb-1 text-truncate" style={{ fontSize: '1.25rem' }}>
                        {spotlight.title}
                      </h3>
                      <p className="mb-0 small" style={{ color: 'rgba(226,232,240,0.82)', maxWidth: 560 }}>
                        {spotlight.description || `Earned in ${spotlight.category} — keep pushing your momentum!`}
                      </p>
                    </div>
                  </div>

                  <a
                    href="/achievements/new"
                    className="btn btn-accent btn-sm rounded-pill px-3 py-2 fw-bold text-decoration-none flex-shrink-0"
                  >
                    <i className="bi bi-plus-lg me-1" />Log Milestone
                  </a>
                </div>
              </div>
            )}

            {/* Compact Filter & Search Bar */}
            <div className="dash-card p-3">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <div className="input-group input-group-sm" style={{ maxWidth: 300 }}>
                  <span className="input-group-text bg-transparent border-end-0"><i className="bi bi-search text-muted" /></span>
                  <input
                    type="search"
                    className="form-control border-start-0"
                    placeholder="Filter achievements..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <div className="d-flex align-items-center gap-1">
                  {([
                    ['all', 'All'],
                    ['auto', 'Auto-Verified'],
                    ['manual', 'Manual'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`btn btn-sm rounded-pill px-3 fw-semibold ${sourceFilter === key ? 'btn-primary-ayuob' : 'btn-outline-secondary'}`}
                      style={{ fontSize: '0.74rem' }}
                      onClick={() => setSourceFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="d-flex flex-wrap align-items-center gap-2">
                <button type="button" className={`filter-chip ${catFilter === 'All' ? 'active' : ''}`} onClick={() => setCatFilter('All')}>
                  All ({all.items.length})
                </button>
                {achievementCategories.map((c) => {
                  const cnt = all.items.filter((a) => a.category === c).length;
                  return (
                    <button key={c} type="button" className={`filter-chip ${catFilter === c ? 'active' : ''}`} onClick={() => setCatFilter(c)}>
                      {c}{cnt > 0 ? ` (${cnt})` : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Achievements Cards Grid */}
            {all.loading ? (
              <LoadingSkeleton cards={4} />
            ) : visible.length === 0 ? (
              <div className="dash-card">
                <EmptyState
                  icon="bi-trophy"
                  title="No achievements match this filter"
                  message="Complete projects, publish papers, finish courses and sync — or add a manual milestone."
                  action={
                    <div className="d-flex flex-wrap justify-content-center gap-2">
                      {catFilter !== 'All' || sourceFilter !== 'all' || search ? (
                        <button
                          type="button"
                          className="btn btn-outline-secondary btn-sm"
                          onClick={() => { setCatFilter('All'); setSourceFilter('all'); setSearch(''); }}
                        >
                          Clear Filters
                        </button>
                      ) : null}
                      <button type="button" className="btn btn-accent btn-sm" onClick={() => void sync()}>Sync Records</button>
                      <a href="/achievements/new" className="btn btn-primary-ayuob btn-sm text-decoration-none">Add Achievement</a>
                    </div>
                  }
                />
              </div>
            ) : (
              <div className="row g-3">
                {visible.map((a) => {
                  const st = categoryStyle(a.category);
                  return (
                    <div className="col-12 col-md-6" key={a.id}>
                      <div className="ach-card" style={{ '--ach-accent': st.border } as CSSProperties}>
                        <div className="d-flex align-items-start justify-content-between gap-2 mb-3">
                          <span
                            className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                            style={{ width: 46, height: 46, background: st.bg, color: st.color, fontSize: '1.3rem' }}
                          >
                            <i className={`bi ${st.icon}`} />
                          </span>

                          <div className="d-flex align-items-center gap-1">
                            <span
                              className="badge rounded-pill fw-semibold px-2 py-1"
                              style={a.source === 'auto'
                                ? { background: 'rgba(132, 230, 31, 0.22)', color: '#14532d', fontSize: '0.68rem' }
                                : { background: 'var(--ayuob-soft)', color: 'var(--ayuob-muted)', fontSize: '0.68rem' }}
                            >
                              {a.source === 'auto'
                                ? <><i className="bi bi-patch-check-fill me-1 text-success" />Verified</>
                                : <><i className="bi bi-award me-1 text-primary" />Manual</>}
                            </span>
                            <ConfirmDialog
                              title="Delete achievement?"
                              message={`Remove “${a.title}”?`}
                              danger
                              onConfirm={async () => { await api.del(`/api/achievements/${a.id}`); await all.reload(); }}
                              trigger={(open) => (
                                <button type="button" className="btn btn-sm border-0 text-muted-ayuob p-1" onClick={open} aria-label="Delete achievement">
                                  <i className="bi bi-trash3" style={{ fontSize: '0.82rem' }} />
                                </button>
                              )}
                            />
                          </div>
                        </div>

                        <h5 className="fw-bold mb-1" style={{ fontSize: '1rem' }}>{a.title}</h5>
                        <p className="text-muted-ayuob small mb-3 flex-grow-1" style={{ lineHeight: 1.5 }}>
                          {a.description || `Earned in ${a.category}.`}
                        </p>

                        <div className="pt-3 border-top border-ayuob d-flex flex-wrap align-items-center justify-content-between gap-2" style={{ fontSize: '0.74rem' }}>
                          <span className="badge rounded-pill fw-semibold px-2 py-1" style={{ background: st.bg, color: st.color }}>
                            {a.category}
                          </span>
                          <span className="text-muted-ayuob fw-medium">
                            <i className="bi bi-calendar3 me-1" />
                            {fmtDate(a.earned_at)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT SIDEBAR: Category Progress & Milestone Tracker */}
          <div className="col-12 col-xl-4 d-flex flex-column gap-3">
            {/* Category Breakdown */}
            <div className="dash-card">
              <div className="dash-card-head">
                <h3 className="dash-card-title">
                  <i className="bi bi-pie-chart-fill text-primary" />
                  Category Progress
                </h3>
                {catFilter !== 'All' && (
                  <button type="button" className="btn btn-link btn-sm p-0 dash-link text-decoration-none" onClick={() => setCatFilter('All')}>
                    Reset
                  </button>
                )}
              </div>

              <div className="d-flex flex-column gap-1">
                {categoryBreakdown.map((item) => {
                  const active = catFilter === item.name;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      className={`ach-cat-row ${active ? 'active' : ''}`}
                      onClick={() => setCatFilter(active ? 'All' : item.name)}
                    >
                      <span
                        className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                        style={{ width: 32, height: 32, background: item.style.bg, color: item.style.color, fontSize: '0.9rem' }}
                      >
                        <i className={`bi ${item.style.icon}`} />
                      </span>
                      <div className="flex-grow-1 min-w-0">
                        <div className="d-flex justify-content-between align-items-center mb-1">
                          <span className="small fw-semibold text-truncate">{item.name}</span>
                          <span className="small fw-bold ms-2" style={{ color: item.count > 0 ? item.style.color : 'var(--ayuob-muted)' }}>
                            {item.count}
                          </span>
                        </div>
                        <div className="progress" style={{ height: 5 }}>
                          <div className="progress-bar" style={{ width: `${item.count > 0 ? Math.max(12, item.pct) : 0}%`, backgroundColor: item.style.border }} />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Auto-Verify & Motivation Card */}
            <div className="new-proj-tips-card">
              <div className="d-flex align-items-center gap-2 mb-2">
                <i className="bi bi-patch-check-fill text-success fs-5" />
                <span className="fw-bold small">Unlock Verified Badges</span>
              </div>
              <p className="small text-muted mb-3">
                Complete work inside AYUOB OS and click <strong>Sync Records</strong> to automatically earn verified milestones:
              </p>
              <ul className="list-unstyled mb-3 d-flex flex-column gap-2 small">
                {[
                  'Finish a project → Completed Projects badge',
                  'Publish a paper → Published Research badge',
                  'Complete a course → Completed Courses badge',
                ].map((tip) => (
                  <li key={tip} className="d-flex align-items-center gap-2">
                    <i className="bi bi-check-circle-fill" style={{ color: '#65a30d' }} />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
              <div className="d-flex flex-wrap gap-2 position-relative z-1">
                <button type="button" className="btn btn-primary-ayuob btn-sm rounded-pill px-3 fw-semibold" onClick={() => void sync()} disabled={syncing}>
                  <i className="bi bi-arrow-repeat me-1" />{syncing ? 'Syncing…' : 'Sync Now'}
                </button>
                <a href="/achievements/new" className="btn btn-accent btn-sm rounded-pill px-3 fw-bold text-decoration-none">
                  <i className="bi bi-plus-lg me-1" />Add Award
                </a>
              </div>
              <i className="bi bi-trophy-fill new-proj-tips-watermark" />
            </div>
          </div>
        </div>
      ) : (
        <ResourceManager<Achievement>
          title="Manual achievements"
          path="/api/achievements"
          fields={fields}
          columns={columns}
          query={{ source: 'manual', page_size: 200 }}
          icon="bi-trophy"
          createHref="/achievements/new"
          importEntity="achievements"
          initial={{ earned_at: new Date().toISOString().slice(0, 16) }}
          onChanged={() => void all.reload()}
        />
      )}
    </AppShell>
  );
}
