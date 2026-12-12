import { useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { Goal, GoalMilestone, GoalCategory } from '../../types';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ErrorBanner from '../../components/ui/ErrorBanner';
import ProgressBar from '../../components/ui/ProgressBar';
import Modal from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { z } from 'zod';

const categories: GoalCategory[] = ['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Annual', 'Five-Year Vision'];
const schema = z.object({ title: z.string().trim().min(1), description: z.string().nullable().optional(), category: z.enum(categories as [GoalCategory, ...GoalCategory[]]), target_date: z.string().nullable().optional(), status: z.enum(['Not Started', 'In Progress', 'Completed', 'Paused', 'Cancelled']), progress: z.number().min(0).max(100), success_criteria: z.string().nullable().optional(), measurable: z.boolean(), target_value: z.number().nullable().optional(), current_value: z.number(), unit: z.string().nullable().optional() });
type FormState = { id?: string; title: string; description: string; category: GoalCategory; target_date: string; status: Goal['status']; progress: number; success_criteria: string; measurable: boolean; target_value: string; current_value: number; unit: string };
const empty: FormState = { title: '', description: '', category: 'Weekly', target_date: '', status: 'Not Started', progress: 0, success_criteria: '', measurable: false, target_value: '', current_value: 0, unit: '' };

export default function GoalsPage() {
  const goals = useApiList<Goal>('/api/goals', { page_size: 200, sort: 'created_at', dir: 'desc' });
  const [form, setForm] = useState<FormState | null>(null);
  const [activeGoal, setActiveGoal] = useState<Goal | null>(null);
  const [milestones, setMilestones] = useState<GoalMilestone[]>([]);
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('new') === '1') setForm({ ...empty });
  }, []);

  async function loadMilestones(goal: Goal) {
    setActiveGoal(goal);
    try { setMilestones(await api.get<GoalMilestone[]>('/api/milestones/goals', { goal_id: goal.id, page_size: 100 })); }
    catch { setMilestones([]); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (!form) return;
    const parsed = schema.safeParse({ ...form, target_date: form.target_date || null, description: form.description || null, success_criteria: form.success_criteria || null, target_value: form.target_value ? Number(form.target_value) : null, unit: form.unit || null });
    if (!parsed.success) { setError('Please check the form fields.'); return; }
    try {
      setBusy(true);
      if (form.id) await api.patch(`/api/goals/${form.id}`, parsed.data);
      else await api.post('/api/goals', parsed.data);
      toast.success(form.id ? 'Goal updated' : 'Goal created'); setForm(null); await goals.reload();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save goal'); }
    finally { setBusy(false); }
  }

  async function addMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!activeGoal || !milestoneTitle.trim()) return;
    try {
      await api.post('/api/milestones/goals', { goal_id: activeGoal.id, title: milestoneTitle.trim() });
      setMilestoneTitle(''); await loadMilestones(activeGoal); await goals.reload(); toast.success('Milestone added');
    } catch (err) { toast.error('Could not add milestone', err instanceof Error ? err.message : undefined); }
  }

  const longTerm = useMemo(() => goals.items.filter((g) => ['Annual', 'Five-Year Vision'].includes(g.category)), [goals.items]);

  return (
    <ProtectedRoute>
      <AppShell title="Goals" subtitle="From daily targets to your five-year vision" breadcrumbs={['Goals']}
        actions={<button className="btn btn-accent btn-sm" onClick={() => setForm({ ...empty })}><i className="bi bi-plus-lg me-1" />New goal</button>}>
        <ErrorBanner error={goals.error} onRetry={() => void goals.reload()} />
        {goals.loading ? <LoadingSkeleton cards={6} /> : goals.items.length === 0 ? (
          <EmptyState icon="bi-bullseye" title="No goals yet" message="Set a measurable goal and define what success looks like." action={<button className="btn btn-accent" onClick={() => setForm({ ...empty })}>Create goal</button>} />
        ) : (
          <>
            {longTerm.length > 0 && (
              <div className="card-ayuob mb-4">
                <div className="card-header">Long-term vision</div>
                <div className="card-body"><div className="row g-3">{longTerm.map((g) => (
                  <div className="col-md-6" key={g.id}><div className="border border-ayuob rounded p-3 h-100">
                    <div className="d-flex justify-content-between"><strong className="small">{g.title}</strong><span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob">{g.category}</span></div>
                    <p className="small text-muted-ayuob mt-2 mb-3">{g.description || g.success_criteria || 'No description yet.'}</p>
                    <ProgressBar value={Number(g.progress)} />
                  </div></div>
                ))}</div></div>
              </div>
            )}
            {categories.map((cat) => {
              const items = goals.items.filter((g) => g.category === cat);
              if (!items.length) return null;
              return (
                <div className="card-ayuob mb-3" key={cat}><div className="card-header d-flex justify-content-between"><span>{cat} goals</span><span className="small text-muted-ayuob fw-normal">{items.length}</span></div><div className="card-body">
                  <div className="row g-3">{items.map((g) => (
                    <div className="col-md-6 col-xl-4" key={g.id}><div className="border border-ayuob rounded p-3 h-100">
                      <div className="d-flex justify-content-between align-items-start gap-2">
                        <strong className="small">{g.title}</strong>
                        <span className="badge bg-body-tertiary border border-ayuob text-muted-ayuob">{g.status}</span>
                      </div>
                      <p className="small text-muted-ayuob mt-2" style={{ minHeight: 36 }}>{g.description || 'No description.'}</p>
                      <ProgressBar value={Number(g.progress)} />
                      {g.measurable && g.target_value != null && <div className="small text-muted-ayuob mt-2">{g.current_value ?? 0} / {g.target_value} {g.unit ?? ''}</div>}
                      <div className="small text-muted-ayuob mt-2">{g.target_date ? `Target: ${new Date(g.target_date).toLocaleDateString()}` : 'No target date'}</div>
                      <div className="d-flex gap-1 mt-3">
                        <button className="btn btn-sm btn-outline-secondary" onClick={() => loadMilestones(g)}>Milestones</button>
                        <button className="btn btn-sm btn-outline-secondary" onClick={() => setForm({ id: g.id, title: g.title, description: g.description ?? '', category: g.category, target_date: g.target_date ?? '', status: g.status, progress: Number(g.progress), success_criteria: g.success_criteria ?? '', measurable: g.measurable, target_value: g.target_value != null ? String(g.target_value) : '', current_value: Number(g.current_value ?? 0), unit: g.unit ?? '' })}>Edit</button>
                        <ConfirmDialog title="Delete goal?" message={`Remove “${g.title}”?`} danger onConfirm={async () => { await api.del(`/api/goals/${g.id}`); await goals.reload(); if (activeGoal?.id === g.id) setActiveGoal(null); }} trigger={(open) => <button className="btn btn-sm btn-outline-danger" onClick={open}>Delete</button>} />
                      </div>
                    </div></div>
                  ))}</div>
                </div></div>
              );
            })}
          </>
        )}

        <Modal open={form !== null} onClose={() => setForm(null)} title={form?.id ? 'Edit goal' : 'New goal'} size="lg">
          {form && <form onSubmit={save} noValidate>
            {error && <div className="alert alert-danger small">{error}</div>}
            <div className="row g-3">
              <div className="col-md-8"><label className="form-label small fw-semibold">Title</label><input className="form-control" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
              <div className="col-md-4"><label className="form-label small fw-semibold">Category</label><select className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as GoalCategory })}>{categories.map((c) => <option key={c}>{c}</option>)}</select></div>
              <div className="col-12"><label className="form-label small fw-semibold">Description</label><textarea className="form-control" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
              <div className="col-12"><label className="form-label small fw-semibold">Success criteria</label><textarea className="form-control" rows={2} value={form.success_criteria} onChange={(e) => setForm({ ...form, success_criteria: e.target.value })} /></div>
              <div className="col-md-4"><label className="form-label small fw-semibold">Target date</label><input type="date" className="form-control" value={form.target_date} onChange={(e) => setForm({ ...form, target_date: e.target.value })} /></div>
              <div className="col-md-4"><label className="form-label small fw-semibold">Status</label><select className="form-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Goal['status'] })}>{['Not Started', 'In Progress', 'Completed', 'Paused', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}</select></div>
              <div className="col-md-4"><label className="form-label small fw-semibold">Progress %</label><input type="number" min={0} max={100} className="form-control" value={form.progress} onChange={(e) => setForm({ ...form, progress: Number(e.target.value) })} /></div>
              <div className="col-12 form-check"><input className="form-check-input" type="checkbox" id="measurable" checked={form.measurable} onChange={(e) => setForm({ ...form, measurable: e.target.checked })} /><label className="form-check-label small" htmlFor="measurable">Measurable goal</label></div>
              {form.measurable && <><div className="col-md-4"><label className="form-label small">Target value</label><input type="number" className="form-control" value={form.target_value} onChange={(e) => setForm({ ...form, target_value: e.target.value })} /></div>
                <div className="col-md-4"><label className="form-label small">Current value</label><input type="number" className="form-control" value={form.current_value} onChange={(e) => setForm({ ...form, current_value: Number(e.target.value) })} /></div>
                <div className="col-md-4"><label className="form-label small">Unit</label><input className="form-control" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></div></>}
            </div>
            <div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => setForm(null)}>Cancel</button><button type="submit" className="btn btn-primary-ayuob" disabled={busy}>{busy ? 'Saving…' : 'Save goal'}</button></div>
          </form>}
        </Modal>

        <Modal open={activeGoal !== null} onClose={() => setActiveGoal(null)} title={`Milestones · ${activeGoal?.title ?? ''}`}>
          <form className="d-flex gap-2 mb-3" onSubmit={addMilestone}><input className="form-control form-control-sm" placeholder="Milestone title…" value={milestoneTitle} onChange={(e) => setMilestoneTitle(e.target.value)} /><button className="btn btn-accent btn-sm">Add</button></form>
          {milestones.length === 0 ? <EmptyState icon="bi-flag" title="No milestones" /> : milestones.map((m) => (
            <div className="d-flex align-items-center gap-2 mb-2" key={m.id}>
              <input type="checkbox" className="form-check-input" checked={m.completed} onChange={async () => { await api.patch(`/api/milestones/goals/${m.id}`, { completed: !m.completed }); if (activeGoal) await loadMilestones(activeGoal); await goals.reload(); }} />
              <span className={`small flex-grow-1 ${m.completed ? 'text-decoration-line-through text-muted-ayuob' : ''}`}>{m.title}</span>
              <ConfirmDialog title="Delete milestone?" message={`Remove “${m.title}”?`} danger onConfirm={async () => { await api.del(`/api/milestones/goals/${m.id}`); if (activeGoal) await loadMilestones(activeGoal); await goals.reload(); }} trigger={(open) => <button className="btn btn-sm btn-outline-danger border-0" onClick={open}><i className="bi bi-trash" /></button>} />
            </div>
          ))}
        </Modal>
      </AppShell>
    </ProtectedRoute>
  );
}
