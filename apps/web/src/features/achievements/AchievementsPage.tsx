import { useCallback, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import ResourceManager, { type Field, type Column } from '../../components/ui/ResourceManager';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { Achievement } from '../../types';
import StatCard from '../../components/ui/StatCard';
import EmptyState from '../../components/ui/EmptyState';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';

const fields: Field[] = [
  { key: 'title', label: 'Title', required: true },
  { key: 'category', label: 'Category', type: 'select', options: ['Completed Projects', 'Published Research', 'Completed Courses', 'Certificates', 'Awards', 'Major Milestones', 'Personal Achievements'] },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'earned_at', label: 'Earned at', type: 'datetime' },
];
const columns: Column[] = [
  { key: 'title', label: 'Achievement', render: (r: Achievement) => <span className="fw-semibold small">{r.title}</span> },
  { key: 'category', label: 'Category' },
  { key: 'source', label: 'Source', render: (r: Achievement) => <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob text-capitalize">{r.source}</span> },
  { key: 'earned_at', label: 'Earned', render: (r: Achievement) => new Date(r.earned_at).toLocaleDateString() },
];

export default function AchievementsPage() {
  const all = useApiList<Achievement>('/api/achievements', { page_size: 300, sort: 'earned_at', dir: 'desc' });
  const [syncing, setSyncing] = useState(false);
  const toast = useToast();
  const auto = all.items.filter((a) => a.source === 'auto');

  const sync = useCallback(async () => {
    try {
      setSyncing(true);
      const result = await api.post<{ created: number }>('/api/achievements/sync', {});
      toast.success('Achievements synced', `${result.created} new achievement(s) from verified records`);
      await all.reload();
    } catch (err) { toast.error('Could not sync achievements', err instanceof Error ? err.message : undefined); }
    finally { setSyncing(false); }
  }, [toast, all]);

  return (
    <ProtectedRoute>
      <AppShell title="Achievements" subtitle="Milestones, publications, certificates and awards" breadcrumbs={['Achievements']}
        actions={<button className="btn btn-outline-secondary btn-sm" onClick={() => void sync()} disabled={syncing}><i className="bi bi-arrow-repeat me-1" />{syncing ? 'Syncing…' : 'Sync from records'}</button>}>
        <div className="row g-3 mb-3">
          <div className="col-6 col-md-3"><StatCard label="Total achievements" value={all.total} icon="bi-trophy" /></div>
          <div className="col-6 col-md-3"><StatCard label="Verified automatically" value={auto.length} icon="bi-patch-check" hint="From completed records" /></div>
          <div className="col-6 col-md-3"><StatCard label="Manually added" value={all.items.length - auto.length} icon="bi-pencil-square" /></div>
          <div className="col-6 col-md-3"><StatCard label="Categories" value={new Set(all.items.map((a) => a.category)).size} icon="bi-collection" /></div>
        </div>

        <div className="card-ayuob mb-3"><div className="card-header">Automatic achievements <span className="small fw-normal text-muted-ayuob">· created only from verified events</span></div><div className="card-body">
          {all.loading ? <LoadingSkeleton rows={4} /> : auto.length === 0 ? <EmptyState icon="bi-patch-check" title="No automatic achievements yet" message="Complete projects, publish papers or finish courses, then sync." action={<button className="btn btn-accent btn-sm" onClick={() => void sync()}>Sync now</button>} /> : (
            <div className="row g-3">{auto.map((a) => <div className="col-12 col-md-6" key={a.id}><div className="border border-ayuob rounded p-3 h-100 d-flex align-items-start gap-3">
              <i className="bi bi-patch-check-fill fs-4" style={{ color: '#97f827' }} />
              <div><strong className="small">{a.title}</strong><div className="small text-muted-ayuob">{a.category}</div><div className="small text-muted-ayuob">{new Date(a.earned_at).toLocaleDateString()}</div></div>
              <ConfirmDialog title="Delete achievement?" message={`Remove “${a.title}”?`} danger onConfirm={async () => { await api.del(`/api/achievements/${a.id}`); await all.reload(); }} trigger={(open) => <button className="btn btn-sm btn-outline-danger ms-auto border-0" onClick={open} aria-label="Delete achievement"><i className="bi bi-trash" /></button>} />
            </div></div>)}</div>
          )}
        </div></div>

        <ResourceManager<Achievement> title="Manual achievements" path="/api/achievements" fields={fields} columns={columns} query={{ source: 'manual', page_size: 200 }} icon="bi-trophy" initial={{ earned_at: new Date().toISOString().slice(0, 16) }} onChanged={() => void all.reload()} />
      </AppShell>
    </ProtectedRoute>
  );
}
