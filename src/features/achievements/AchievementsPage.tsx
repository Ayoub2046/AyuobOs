import { useCallback, useMemo, useState } from 'react';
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
  if (c.includes('research')) return { icon: 'bi-flask-fill', bg: 'rgba(124,58,237,0.12)', color: '#6d28d9', border: '#7c3aed' };
  if (c.includes('course') || c.includes('cert')) return { icon: 'bi-mortarboard-fill', bg: 'rgba(34,197,94,0.14)', color: '#15803d', border: '#22c55e' };
  if (c.includes('award')) return { icon: 'bi-award-fill', bg: 'rgba(245,158,11,0.16)', color: '#b45309', border: '#f59e0b' };
  return { icon: 'bi-trophy-fill', bg: 'rgba(132,230,31,0.18)', color: '#14532d', border: '#84e61f' };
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
  const [syncing, setSyncing] = useState(false);
  const toast = useToast();

  const auto = useMemo(() => all.items.filter((a) => a.source === 'auto'), [all.items]);
  const manual = useMemo(() => all.items.filter((a) => a.source !== 'auto'), [all.items]);
  const uniqueCategories = useMemo(() => new Set(all.items.map((a) => a.category)).size, [all.items]);

  const visible = useMemo(
    () => (catFilter === 'All' ? all.items : all.items.filter((a) => a.category === catFilter)),
    [all.items, catFilter],
  );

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
            <PastelStatCard variant="purple" icon="bi-collection-fill" value={all.loading ? '…' : uniqueCategories} label="Categories" badge="Unlocked" />
          </div>
        </div>

        {tab === 'showcase' ? (
          <>
            {/* Category Filter Pills */}
            <div className="dash-card p-3 mb-3 d-flex flex-wrap align-items-center gap-2">
              <button type="button" className={`filter-chip ${catFilter === 'All' ? 'active' : ''}`} onClick={() => setCatFilter('All')}>
                All ({all.items.length})
              </button>
              {achievementCategories.map((c) => {
                const cnt = all.items.filter((a) => a.category === c).length;
                return (
                  <button key={c} type="button" className={`filter-chip ${catFilter === c ? 'active' : ''}`} onClick={() => setCatFilter(c)}>
                    {c} {cnt > 0 ? `(${cnt})` : ''}
                  </button>
                );
              })}
            </div>

            {all.loading ? (
              <LoadingSkeleton cards={6} />
            ) : visible.length === 0 ? (
              <div className="dash-card">
                <EmptyState
                  icon="bi-trophy"
                  title="No achievements in this view"
                  message="Complete projects, publish papers, finish courses and sync — or add a manual milestone."
                  action={
                    <div className="d-flex justify-content-center gap-2">
                      <button type="button" className="btn btn-accent btn-sm" onClick={() => void sync()}>Sync now</button>
                      <a href="/achievements/new" className="btn btn-outline-secondary btn-sm text-decoration-none">Add manually</a>
                    </div>
                  }
                />
              </div>
            ) : (
              <div className="row g-3">
                {visible.map((a) => {
                  const st = categoryStyle(a.category);
                  return (
                    <div className="col-12 col-md-6 col-xl-4" key={a.id}>
                      <div className="goal-card-v2" style={{ borderLeftColor: st.border }}>
                        <div className="d-flex align-items-start justify-content-between gap-2 mb-2">
                          <span
                            className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                            style={{ width: 42, height: 42, background: st.bg, color: st.color, fontSize: '1.2rem' }}
                          >
                            <i className={`bi ${st.icon}`} />
                          </span>
                          <div className="d-flex align-items-center gap-1">
                            <span
                              className="badge rounded-pill fw-semibold"
                              style={a.source === 'auto'
                                ? { background: 'rgba(132, 230, 31, 0.22)', color: '#14532d', fontSize: '0.66rem' }
                                : { background: 'var(--ayuob-soft)', color: 'var(--ayuob-muted)', fontSize: '0.66rem' }}
                            >
                              {a.source === 'auto' ? <><i className="bi bi-patch-check-fill me-1 text-success" />Verified</> : 'Manual'}
                            </span>
                            <ConfirmDialog
                              title="Delete achievement?"
                              message={`Remove “${a.title}”?`}
                              danger
                              onConfirm={async () => { await api.del(`/api/achievements/${a.id}`); await all.reload(); }}
                              trigger={(open) => (
                                <button type="button" className="btn btn-sm border-0 text-muted-ayuob p-1" onClick={open} aria-label="Delete achievement">
                                  <i className="bi bi-trash3" style={{ fontSize: '0.8rem' }} />
                                </button>
                              )}
                            />
                          </div>
                        </div>

                        <div className="fw-bold mb-1" style={{ fontSize: '0.94rem' }}>{a.title}</div>
                        <p className="text-muted-ayuob small mb-3" style={{ minHeight: 34 }}>
                          {a.description || `Earned in ${a.category}.`}
                        </p>

                        <div className="mt-auto pt-2 border-top border-ayuob d-flex align-items-center justify-content-between" style={{ fontSize: '0.72rem' }}>
                          <span className="badge rounded-pill fw-semibold" style={{ background: st.bg, color: st.color, fontSize: '0.66rem' }}>
                            {a.category}
                          </span>
                          <span className="text-muted-ayuob">
                            <i className="bi bi-calendar3 me-1" />
                            {new Date(a.earned_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <ResourceManager<Achievement>
            title="Manual achievements"
            path="/api/achievements"
            fields={fields}
            columns={columns}
            query={{ source: 'manual', page_size: 200 }}
            icon="bi-trophy"
            createHref="/achievements/new"
            initial={{ earned_at: new Date().toISOString().slice(0, 16) }}
            onChanged={() => void all.reload()}
          />
        )}
    </AppShell>
  );
}
