import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Project } from '../../types';
import { useToast } from '../../components/ui/Toast';
import {
  PROJECT_IMAGE_ACCEPT,
  uploadProjectImageFile,
  useProjectImageUrl,
} from '../../services/projectImage';

const schema = z.object({
  name: z.string().trim().min(1, 'Required').max(200),
  slug: z.string().trim().max(120).optional(),
  description: z.string().max(10000).optional(),
  category: z.string().trim().min(1).max(80),
  status: z.enum(['Idea', 'Planning', 'In Progress', 'On Hold', 'In Review', 'Completed', 'Archived']),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']),
  progress_mode: z.enum(['manual', 'auto_tasks', 'auto_milestones']),
  progress: z.number().min(0).max(100),
  start_date: z.string().optional(),
  deadline: z.string().optional(),
  repository_url: z.string().max(500).optional(),
  deployment_url: z.string().max(500).optional(),
  documentation_url: z.string().max(500).optional(),
  technologies: z.string().optional(),
  notes: z.string().max(20000).optional(),
});
export type ProjectFormValues = z.infer<typeof schema>;

function slugify(value: string): string {
  return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 120);
}

interface Props {
  initial?: Project | null;
  busy?: boolean;
  error?: string | null;
  submitLabel?: string;
  onSubmit: (values: Record<string, unknown>) => Promise<void>;
  onCancel?: () => void;
}

export default function ProjectForm({ initial, busy, error, submitLabel = 'Save project', onSubmit, onCancel }: Props) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [imagePath, setImagePath] = useState<string>(initial?.project_image ?? '');
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const resolvedExisting = useProjectImageUrl(imagePath);
  const previewSrc = localPreview || resolvedExisting;

  useEffect(() => {
    setImagePath(initial?.project_image ?? '');
    setLocalPreview(null);
  }, [initial?.id, initial?.project_image]);

  async function handleImagePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setUploadingImage(true);
      const uploaded = await uploadProjectImageFile(file);
      setImagePath(uploaded.path);
      setLocalPreview(uploaded.previewUrl);
      toast.success('Project image uploaded', 'Click Save project to keep changes.');
    } catch (err) {
      toast.error('Could not upload image', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingImage(false);
    }
  }

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<ProjectFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: initial?.name ?? '',
      slug: initial?.slug ?? '',
      description: initial?.description ?? '',
      category: initial?.category ?? 'General',
      status: initial?.status ?? 'Idea',
      priority: initial?.priority ?? 'Medium',
      progress_mode: initial?.progress_mode ?? 'auto_tasks',
      progress: Number(initial?.progress ?? 0),
      start_date: initial?.start_date ?? '',
      deadline: initial?.deadline ?? '',
      repository_url: initial?.repository_url ?? '',
      deployment_url: initial?.deployment_url ?? '',
      documentation_url: initial?.documentation_url ?? '',
      technologies: (initial?.technologies ?? []).join(', '),
      notes: initial?.notes ?? '',
    },
  });
  const name = watch('name');
  const mode = watch('progress_mode');

  useEffect(() => {
    if (!initial && name) setValue('slug', slugify(name));
  }, [name, initial, setValue]);

  function submit(values: ProjectFormValues) {
    const payload: Record<string, unknown> = { ...values };
    // Progress is only written in manual mode; automatic modes are owned by
    // the database triggers so the two sources can never conflict.
    if (values.progress_mode !== 'manual') delete payload.progress;
    return onSubmit({
      ...payload,
      slug: values.slug || slugify(values.name),
      description: values.description || null,
      start_date: values.start_date || null,
      deadline: values.deadline || null,
      repository_url: values.repository_url || null,
      deployment_url: values.deployment_url || null,
      documentation_url: values.documentation_url || null,
      project_image: imagePath.trim() || null,
      notes: values.notes || null,
      technologies: (values.technologies ?? '').split(',').map((t) => t.trim()).filter(Boolean),
    });
  }

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      {error && <div className="alert alert-danger small" role="alert">{error}</div>}
      <div className="row g-3">
        <div className="col-12">
          <label className="form-label small fw-semibold">Project Profile Image</label>
          <div className="proj-form-img-card">
            <div className="proj-form-img-preview">
              {previewSrc ? (
                <img src={previewSrc} alt="Project preview" />
              ) : (
                <i className="bi bi-folder-fill" />
              )}
            </div>
            <div className="flex-grow-1" style={{ minWidth: 200 }}>
              <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept={PROJECT_IMAGE_ACCEPT}
                  className="d-none"
                  onChange={(e) => void handleImagePick(e)}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-accent rounded-pill px-3 fw-semibold"
                  disabled={uploadingImage || busy}
                  onClick={() => fileRef.current?.click()}
                >
                  <i className={`bi ${uploadingImage ? 'bi-arrow-repeat' : 'bi-camera-fill'} me-1`} />
                  {uploadingImage ? 'Uploading…' : previewSrc ? 'Change Image' : 'Upload Image'}
                </button>
                {(imagePath || previewSrc) && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger rounded-pill px-3"
                    disabled={uploadingImage || busy}
                    onClick={() => {
                      setImagePath('');
                      setLocalPreview(null);
                    }}
                  >
                    <i className="bi bi-trash me-1" />Remove
                  </button>
                )}
              </div>
              <input
                type="url"
                className="form-control form-control-sm"
                placeholder="Or paste an image URL (https://…)"
                value={/^https?:\/\//i.test(imagePath) ? imagePath : ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setImagePath(val);
                  setLocalPreview(val.trim() || null);
                }}
              />
              <div className="form-text mb-0" style={{ fontSize: '0.72rem' }}>
                PNG, JPG, WebP, GIF, AVIF, or SVG up to 5 MB.
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-8">
          <label className="form-label small fw-semibold" htmlFor="p-name">Project name *</label>
          <input id="p-name" className={`form-control ${errors.name ? 'is-invalid' : ''}`} {...register('name')} />
          {errors.name && <div className="invalid-feedback">{errors.name.message}</div>}
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold" htmlFor="p-slug">Slug</label>
          <input id="p-slug" className={`form-control ${errors.slug ? 'is-invalid' : ''}`} {...register('slug')} />
          {errors.slug && <div className="invalid-feedback">{errors.slug.message}</div>}
        </div>
        <div className="col-12">
          <label className="form-label small fw-semibold" htmlFor="p-desc">Description</label>
          <textarea id="p-desc" rows={3} className="form-control" {...register('description')} />
        </div>
        <div className="col-md-6 col-lg-3">
          <label className="form-label small fw-semibold" htmlFor="p-cat">Category</label>
          <input id="p-cat" className="form-control" {...register('category')} />
        </div>
        <div className="col-md-6 col-lg-3">
          <label className="form-label small fw-semibold" htmlFor="p-status">Status</label>
          <select id="p-status" className="form-select" {...register('status')}>
            {['Idea', 'Planning', 'In Progress', 'On Hold', 'In Review', 'Completed', 'Archived'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="col-md-6 col-lg-3">
          <label className="form-label small fw-semibold" htmlFor="p-priority">Priority</label>
          <select id="p-priority" className="form-select" {...register('priority')}>
            {['Low', 'Medium', 'High', 'Critical'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="col-md-6 col-lg-3">
          <label className="form-label small fw-semibold" htmlFor="p-mode">Progress method</label>
          <select id="p-mode" className="form-select" {...register('progress_mode')}>
            <option value="auto_tasks">Auto — completed tasks</option>
            <option value="auto_milestones">Auto — completed milestones</option>
            <option value="manual">Manual (owner set)</option>
          </select>
        </div>
        {mode === 'manual' && (
          <div className="col-md-6 col-lg-3">
            <label className="form-label small fw-semibold" htmlFor="p-progress">Progress (%)</label>
            <input id="p-progress" type="number" min={0} max={100} className="form-control" {...register('progress', { valueAsNumber: true })} />
            {errors.progress && <div className="invalid-feedback d-block">{errors.progress.message}</div>}
          </div>
        )}
        <div className="col-md-6">
          <label className="form-label small fw-semibold" htmlFor="p-start">Start date</label>
          <input id="p-start" type="date" className="form-control" {...register('start_date')} />
        </div>
        <div className="col-md-6">
          <label className="form-label small fw-semibold" htmlFor="p-deadline">Deadline</label>
          <input id="p-deadline" type="date" className="form-control" {...register('deadline')} />
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold" htmlFor="p-repo">Repository URL</label>
          <input id="p-repo" type="url" className="form-control" placeholder="https://github.com/…" {...register('repository_url')} />
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold" htmlFor="p-deploy">Deployment URL</label>
          <input id="p-deploy" type="url" className="form-control" {...register('deployment_url')} />
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold" htmlFor="p-docs">Documentation URL</label>
          <input id="p-docs" type="url" className="form-control" {...register('documentation_url')} />
        </div>
        <div className="col-12">
          <label className="form-label small fw-semibold" htmlFor="p-tech">Technologies <span className="text-muted-ayuob fw-normal">(comma separated)</span></label>
          <input id="p-tech" className="form-control" placeholder="Python, JavaScript, SQL" {...register('technologies')} />
        </div>
        <div className="col-12">
          <label className="form-label small fw-semibold" htmlFor="p-notes">Notes</label>
          <textarea id="p-notes" rows={3} className="form-control" {...register('notes')} />
        </div>
      </div>
      <div className="d-flex justify-content-end gap-2 mt-4">
        {onCancel && <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn btn-primary-ayuob" disabled={busy || uploadingImage}>{busy ? 'Saving…' : uploadingImage ? 'Uploading image…' : submitLabel}</button>
      </div>
    </form>
  );
}
