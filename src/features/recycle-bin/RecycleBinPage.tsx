import { useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import ErrorBanner from '../../components/ui/ErrorBanner';
import PastelStatCard from '../../components/ui/PastelStatCard';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';

interface RecycleBinItem {
  id: string;
  source_table: string;
  entity_type: string;
  label: string;
  group: string;
  icon: string;
  href_prefix?: string;
  original_id: string;
  title: string;
  subtitle: string | null;
  related_data?: Record<string, unknown>;
  deleted_at: string;
}

const GROUP_STYLE: Record<string, { bg: string; color: string }> = {
  Projects: { bg: '#dbeafe', color: '#1d4ed8' },
  Tasks: { bg: '#dcfce7', color: '#15803d' },
  Calendar: { bg: '#e0f2fe', color: '#0369a1' },
  Goals: { bg: '#f3e8ff', color: '#7e22ce' },
  Learning: { bg: '#d1fae5', color: '#047857' },
  Research: { bg: '#ede9fe', color: '#6d28d9' },
  Notes: { bg: '#fef3c7', color: '#b45309' },
  Business: { bg: '#e2e8f0', color: '#0f172a' },
  Focus: { bg: '#ccfbf1', color: '#0f766e' },
  Achievements: { bg: '#fef9c3', color: '#a16207' },
  Tracker: { bg: '#ecfccb', color: '#3f6212' },
  University: { bg: '#e0e7ff', color: '#3730a3' },
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diff / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return days === 1 ? '1 day ago' : `${days} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function summarizeRelated(related?: Record<string, unknown>): string | null {
  if (!related) return null;
  const chips: string[] = [];
  const check = (key: string, singular: string, plural: string) => {
    const val = related[key];
    if (Array.isArray(val) && val.length > 0) {
      chips.push(`${val.length} ${val.length === 1 ? singular : plural}`);
    }
  };
  check('project_milestones', 'milestone', 'milestones');
  check('goal_milestones', 'milestone', 'milestones');
  check('subtasks', 'subtask', 'subtasks');
  check('tags', 'tag', 'tags');
  check('research_experiments', 'experiment', 'experiments');
  check('linked_task_ids', 'linked task', 'linked tasks');
  check('logs', 'daily check-in', 'daily check-ins');
  return chips.length ? `Includes ${chips.join(', ')}` : null;
}

export default function RecycleBinPage() {
  return (
    <ProtectedRoute>
      <RecycleBinPageContent />
    </ProtectedRoute>
  );
}

function RecycleBinPageContent() {
  const { profile } = useAuth();
  const isOwner = profile?.is_owner === true;
  const bin = useApiList<RecycleBinItem>('/api/recycle-bin', { page_size: 500 });
  const toast = useToast();

  const [activeGroup, setActiveGroup] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const items = bin.items;

  const groupCounts = useMemo(() => {
    const counts: Record<string, number> = { All: items.length };
    for (const item of items) {
      counts[item.group] = (counts[item.group] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  const availableGroups = useMemo(() => {
    const base = ['All', 'Projects', 'Tasks', 'Tracker', 'University', 'Notes', 'Goals', 'Calendar', 'Learning', 'Research', 'Achievements', 'Focus'];
    if (isOwner || (groupCounts.Business ?? 0) > 0) base.splice(10, 0, 'Business');
    return base.filter((g) => g === 'All' || (groupCounts[g] ?? 0) > 0);
  }, [isOwner, groupCounts]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (activeGroup !== 'All' && item.group !== activeGroup) return false;
      if (q) {
        const hay = `${item.title} ${item.subtitle ?? ''} ${item.label} ${item.group}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, activeGroup, search]);

  const stats = useMemo(() => {
    const projectsTasks = items.filter((i) => i.group === 'Projects' || i.group === 'Tasks').length;
    const notesStudies = items.filter((i) => ['Notes', 'Learning', 'Research'].includes(i.group)).length;
    const other = items.length - projectsTasks - notesStudies;
    return { total: items.length, projectsTasks, notesStudies, other };
  }, [items]);

  const allVisibleSelected = visible.length > 0 && visible.every((i) => selectedIds.includes(i.id));

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleSelectAll() {
    if (allVisibleSelected) {
      const visibleSet = new Set(visible.map((i) => i.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...visible.map((i) => i.id)])]);
    }
  }

  function refreshAll() {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('ayuob:refresh-counts'));
    void bin.reload();
  }

  async function restoreOne(item: RecycleBinItem) {
    try {
      setBusyId(item.id);
      await api.post(`/api/recycle-bin/${item.id}/restore`, {});
      setSelectedIds((prev) => prev.filter((id) => id !== item.id));
      toast.success(`${item.label} restored`, `"${item.title}" is back in ${item.group}.`);
      refreshAll();
    } catch (err) {
      toast.error('Could not restore item', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  }

  async function deleteOneForever(item: RecycleBinItem) {
    try {
      setBusyId(item.id);
      await api.del(`/api/recycle-bin/${item.id}`);
      setSelectedIds((prev) => prev.filter((id) => id !== item.id));
      toast.success('Deleted permanently', item.title);
      refreshAll();
    } catch (err) {
      toast.error('Could not delete item', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  }

  async function restoreBulk(ids?: string[]) {
    try {
      setBulkBusy(true);
      const res = await api.post<{ restored: number; failed: number; errors: Array<{ title: string; message: string }> }>(
        '/api/recycle-bin/restore-bulk',
        ids && ids.length ? { ids } : {},
      );
      setSelectedIds([]);
      if (res.restored > 0) {
        toast.success(
          `Restored ${res.restored} item${res.restored === 1 ? '' : 's'}`,
          res.failed > 0 ? `${res.failed} could not be restored.` : 'All selected records are back.',
        );
      } else if (res.failed > 0) {
        toast.error('Could not restore items', res.errors[0]?.message);
      }
      refreshAll();
    } catch (err) {
      toast.error('Restore failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  }

  async function emptyBin(ids?: string[]) {
    try {
      setBulkBusy(true);
      const res = await api.del<{ deleted: number }>('/api/recycle-bin', ids && ids.length ? { ids } : undefined);
      setSelectedIds([]);
      toast.success(
        ids && ids.length ? `Removed ${res.deleted} item${res.deleted === 1 ? '' : 's'}` : 'Recycle Bin emptied',
        'Deleted records were permanently removed.',
      );
      refreshAll();
    } catch (err) {
      toast.error('Could not empty Recycle Bin', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <AppShell
      title="Recycle Bin"
      subtitle="Restore deleted items or permanently clear them."
      breadcrumbs={['Recycle Bin']}
      hideHeader
    >
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="subpage-crumb">
        <a href="/dashboard" aria-label="Dashboard"><i className="bi bi-house-door" /></a>
        <i className="bi bi-chevron-right" style={{ fontSize: '0.65rem' }} />
        <span className="fw-semibold text-reset">Recycle Bin</span>
      </nav>

      {/* Header */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <span
            className="subpage-icon"
            style={{ background: 'linear-gradient(135deg, #fee2e2 0%, #ffedd5 100%)', color: '#dc2626' }}
            aria-hidden="true"
          >
            <i className="bi bi-trash3-fill" />
          </span>
          <div>
            <h1 className="page-title fw-bold mb-0">Recycle Bin</h1>
            <p className="page-subtitle mb-0">
              Restore anything you deleted — projects, tasks, notes, goals, events, and study records.
            </p>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          {items.length > 0 && (
            <>
              <button
                type="button"
                className="proj-lime-btn"
                disabled={bulkBusy}
                onClick={() => void restoreBulk(selectedIds.length ? selectedIds : undefined)}
              >
                <i className="bi bi-arrow-counterclockwise" />
                <span>
                  {bulkBusy
                    ? 'Working…'
                    : selectedIds.length
                      ? `Restore Selected (${selectedIds.length})`
                      : 'Restore All'}
                </span>
              </button>

              <ConfirmDialog
                title={selectedIds.length ? `Delete ${selectedIds.length} item(s) forever?` : 'Empty Recycle Bin?'}
                message={
                  selectedIds.length
                    ? 'The selected items will be permanently erased and cannot be recovered.'
                    : 'All items in your Recycle Bin will be permanently erased and cannot be recovered.'
                }
                danger
                confirmLabel={selectedIds.length ? 'Delete Forever' : 'Empty Bin'}
                onConfirm={() => emptyBin(selectedIds.length ? selectedIds : undefined)}
                trigger={(open) => (
                  <button
                    type="button"
                    className="proj-action-pill proj-action-pill-danger"
                    disabled={bulkBusy}
                    onClick={open}
                  >
                    <i className="bi bi-trash-fill" />
                    <span>{selectedIds.length ? `Delete Selected (${selectedIds.length})` : 'Empty Bin'}</span>
                  </button>
                )}
              />
            </>
          )}
        </div>
      </div>

      {/* 4 Pastel Summary Cards */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="blue"
            icon="bi-trash3-fill"
            value={bin.loading ? '…' : stats.total}
            label="Total in Bin"
            badge="Recoverable"
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="green"
            icon="bi-folder-fill"
            value={bin.loading ? '…' : stats.projectsTasks}
            label="Projects & Tasks"
            badge="Core work"
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="purple"
            icon="bi-journal-text"
            value={bin.loading ? '…' : stats.notesStudies}
            label="Notes & Studies"
            badge="Knowledge"
          />
        </div>
        <div className="col-6 col-xl-3">
          <PastelStatCard
            variant="amber"
            icon="bi-archive-fill"
            value={bin.loading ? '…' : stats.other}
            label="Other Records"
            badge="Calendar & Goals"
          />
        </div>
      </div>

      <ErrorBanner error={bin.error} onRetry={() => void bin.reload()} />

      {/* Main Bin Container */}
      <div className="dash-card">
        {/* Filter Pills + Search */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
          <div className="d-flex flex-wrap align-items-center gap-2">
            {availableGroups.map((group) => (
              <button
                key={group}
                type="button"
                className={`filter-chip ${activeGroup === group ? 'active' : ''}`}
                onClick={() => setActiveGroup(group)}
              >
                {group}
                <span className="ms-1 opacity-75">({groupCounts[group] ?? 0})</span>
              </button>
            ))}
          </div>

          <div className="input-group input-group-sm" style={{ maxWidth: 280 }}>
            <span className="input-group-text bg-transparent border-end-0 text-muted-ayuob">
              <i className="bi bi-search" />
            </span>
            <input
              type="search"
              className="form-control border-start-0"
              placeholder="Search deleted items…"
              aria-label="Search deleted items"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Select-All Bar */}
        {visible.length > 0 && (
          <div
            className="d-flex flex-wrap justify-content-between align-items-center gap-2 px-3 py-2 rounded-3 mb-3 small"
            style={{ background: 'var(--ayuob-soft)' }}
          >
            <label className="d-inline-flex align-items-center gap-2 fw-semibold mb-0" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                className="form-check-input m-0"
                checked={allVisibleSelected}
                onChange={toggleSelectAll}
              />
              <span>
                {selectedIds.length > 0
                  ? `${selectedIds.length} item${selectedIds.length === 1 ? '' : 's'} selected`
                  : `Select all (${visible.length})`}
              </span>
            </label>
            <span className="text-muted-ayuob">
              <i className="bi bi-shield-check me-1 text-success" />
              Restoring brings back linked milestones, subtasks, and tags automatically
            </span>
          </div>
        )}

        {bin.loading ? (
          <LoadingSkeleton rows={5} />
        ) : visible.length === 0 ? (
          <div className="text-center py-5 px-3">
            <div
              className="d-inline-flex align-items-center justify-content-center rounded-4 mb-3"
              style={{
                width: 68,
                height: 68,
                background: 'linear-gradient(135deg, #dcfce7 0%, #e0f2fe 100%)',
                color: '#16a34a',
                fontSize: '2rem',
              }}
            >
              <i className="bi bi-recycle" />
            </div>
            <h5 className="fw-bold mb-1">
              {items.length === 0 ? 'Your Recycle Bin is empty' : 'No matching deleted items'}
            </h5>
            <p className="text-muted-ayuob small mx-auto mb-3" style={{ maxWidth: 440 }}>
              {items.length === 0
                ? 'Whenever you delete a project, task, note, goal, calendar event, course, or research item, it lands safely here so you can restore it anytime.'
                : 'Try clearing your search or switching the category filter.'}
            </p>
            {items.length > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary rounded-pill px-3"
                onClick={() => {
                  setActiveGroup('All');
                  setSearch('');
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="d-flex flex-column gap-2">
            {visible.map((item) => {
              const gStyle = GROUP_STYLE[item.group] ?? { bg: '#f1f5f9', color: '#475569' };
              const relatedHint = summarizeRelated(item.related_data);
              const checked = selectedIds.includes(item.id);
              const isRowBusy = busyId === item.id || bulkBusy;

              return (
                <div
                  key={item.id}
                  className={`recycle-row ${checked ? 'is-selected' : ''}`}
                >
                  <input
                    type="checkbox"
                    className="form-check-input m-0 flex-shrink-0"
                    checked={checked}
                    aria-label={`Select ${item.title}`}
                    onChange={() => toggleSelect(item.id)}
                  />

                  <span
                    className="recycle-row-ico"
                    style={{ background: gStyle.bg, color: gStyle.color }}
                    aria-hidden="true"
                  >
                    <i className={`bi ${item.icon}`} />
                  </span>

                  <div className="flex-grow-1 min-w-0">
                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <span className="fw-bold text-truncate" style={{ fontSize: '0.92rem' }}>
                        {item.title}
                      </span>
                      <span
                        className="badge rounded-pill fw-semibold"
                        style={{ background: gStyle.bg, color: gStyle.color, fontSize: '0.68rem' }}
                      >
                        {item.label}
                      </span>
                      {relatedHint && (
                        <span
                          className="badge rounded-pill bg-body-tertiary border border-ayuob text-muted-ayuob fw-medium"
                          style={{ fontSize: '0.67rem' }}
                        >
                          <i className="bi bi-diagram-2 me-1" />
                          {relatedHint}
                        </span>
                      )}
                    </div>
                    <div className="d-flex flex-wrap align-items-center gap-2 text-muted-ayuob mt-1" style={{ fontSize: '0.76rem' }}>
                      {item.subtitle && <span>{item.subtitle}</span>}
                      {item.subtitle && <span style={{ opacity: 0.45 }}>•</span>}
                      <span title={new Date(item.deleted_at).toLocaleString()}>
                        <i className="bi bi-clock me-1" />
                        Deleted {timeAgo(item.deleted_at)}
                      </span>
                    </div>
                  </div>

                  <div className="d-flex align-items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      className="proj-soft-lime-btn"
                      disabled={isRowBusy}
                      onClick={() => void restoreOne(item)}
                    >
                      <i className={`bi ${busyId === item.id ? 'bi-arrow-repeat' : 'bi-arrow-counterclockwise'}`} />
                      <span>{busyId === item.id ? 'Restoring…' : 'Restore'}</span>
                    </button>

                    <ConfirmDialog
                      title="Delete permanently?"
                      message={`"${item.title}" will be permanently erased from your Recycle Bin and cannot be recovered.`}
                      danger
                      confirmLabel="Delete forever"
                      onConfirm={() => deleteOneForever(item)}
                      trigger={(open) => (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger rounded-pill px-2"
                          disabled={isRowBusy}
                          title="Delete permanently"
                          aria-label={`Permanently delete ${item.title}`}
                          onClick={open}
                        >
                          <i className="bi bi-trash3" />
                        </button>
                      )}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
