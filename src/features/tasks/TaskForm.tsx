import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Project, Task } from '../../types';

const schema = z.object({
  title: z.string().trim().min(1, 'Required').max(300),
  description: z.string().max(10000).optional(),
  project_id: z.string().optional(),
  status: z.enum(['To Do', 'In Progress', 'Review', 'Completed', 'Cancelled']),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']),
  category: z.string().trim().min(1).max(80),
  start_date: z.string().optional(),
  due_date: z.string().optional(),
  estimated_minutes: z.number().int().min(0).default(0),
  actual_minutes: z.number().int().min(0).default(0),
  tags: z.string().optional(),
});
export type TaskFormValues = z.infer<typeof schema>;

interface Props {
  projects: Project[];
  initial?: Task | null;
  defaultProject?: string;
  defaultStatus?: Task['status'];
  busy?: boolean;
  error?: string | null;
  submitLabel?: string;
  onSubmit: (values: Record<string, unknown>) => Promise<void>;
  onCancel?: () => void;
}

export default function TaskForm({ projects, initial, defaultProject, defaultStatus, busy, error, submitLabel = 'Save task', onSubmit, onCancel }: Props) {
  const { register, handleSubmit, formState: { errors } } = useForm<TaskFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: initial?.title ?? '',
      description: initial?.description ?? '',
      project_id: initial?.project_id ?? defaultProject ?? '',
      status: initial?.status ?? defaultStatus ?? 'To Do',
      priority: initial?.priority ?? 'Medium',
      category: initial?.category ?? 'General',
      start_date: initial?.start_date ?? '',
      due_date: initial?.due_date ?? '',
      estimated_minutes: initial?.estimated_minutes ?? 0,
      actual_minutes: initial?.actual_minutes ?? 0,
      tags: (initial?.tags ?? []).join(', '),
    },
  });

  function submit(values: TaskFormValues) {
    return onSubmit({
      ...values,
      project_id: values.project_id || null,
      description: values.description || null,
      start_date: values.start_date || null,
      due_date: values.due_date || null,
      tags: (values.tags ?? '').split(',').map((t) => t.trim()).filter(Boolean),
    });
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      {error && <div className="alert alert-danger small">{error}</div>}
      <div className="row g-3">
        <div className="col-12"><label className="form-label small fw-semibold" htmlFor="t-title">Title *</label><input id="t-title" className={`form-control ${errors.title ? 'is-invalid' : ''}`} {...register('title')} />{errors.title && <div className="invalid-feedback">{errors.title.message}</div>}</div>
        <div className="col-12"><label className="form-label small fw-semibold" htmlFor="t-desc">Description</label><textarea id="t-desc" className="form-control" rows={3} {...register('description')} /></div>
        <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="t-project">Project</label><select id="t-project" className="form-select" {...register('project_id')}><option value="">No project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
        <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="t-category">Category</label><input id="t-category" className="form-control" {...register('category')} /></div>
        <div className="col-md-6 col-lg-3"><label className="form-label small fw-semibold" htmlFor="t-status">Status</label><select id="t-status" className="form-select" {...register('status')}>{['To Do', 'In Progress', 'Review', 'Completed', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="col-md-6 col-lg-3"><label className="form-label small fw-semibold" htmlFor="t-priority">Priority</label><select id="t-priority" className="form-select" {...register('priority')}>{['Low', 'Medium', 'High', 'Critical'].map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="col-md-6 col-lg-3"><label className="form-label small fw-semibold" htmlFor="t-start">Start date</label><input id="t-start" type="date" className="form-control" {...register('start_date')} /></div>
        <div className="col-md-6 col-lg-3"><label className="form-label small fw-semibold" htmlFor="t-due">Due date</label><input id="t-due" type="date" className="form-control" {...register('due_date')} /></div>
        <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="t-est">Estimated minutes</label><input id="t-est" type="number" min={0} className="form-control" {...register('estimated_minutes', { valueAsNumber: true })} /></div>
        <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="t-actual">Actual minutes</label><input id="t-actual" type="number" min={0} className="form-control" {...register('actual_minutes', { valueAsNumber: true })} /></div>
        <div className="col-12"><label className="form-label small fw-semibold" htmlFor="t-tags">Tags <span className="fw-normal text-muted-ayuob">(comma separated)</span></label><input id="t-tags" className="form-control" {...register('tags')} /></div>
      </div>
      <div className="d-flex justify-content-end gap-2 mt-4">
        {onCancel && <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn btn-primary-ayuob" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
      </div>
    </form>
  );
}
