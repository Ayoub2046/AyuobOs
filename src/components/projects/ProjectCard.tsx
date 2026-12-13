import { useEffect, useState } from 'react';
import type { Priority, Project, ProjectStatus } from '../../types';
import ProgressBar from '../ui/ProgressBar';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { api } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';

const statusBadgeStyle: Record<ProjectStatus, { bg: string; color: string; label?: string }> = {
  'In Progress': { bg: '#97f827', color: '#08172b' },
  Completed: { bg: '#22c55e', color: '#ffffff' },
  Planning: { bg: '#f59e0b', color: '#ffffff' },
  'On Hold': { bg: '#fb923c', color: '#ffffff' },
  'In Review': { bg: '#8b5cf6', color: '#ffffff' },
  Idea: { bg: '#38bdf8', color: '#082f49' },
  Archived: { bg: '#64748b', color: '#ffffff' },
};

const priorityBadgeClass: Record<Priority, string> = {
  Low: 'filter-chip-low',
  Medium: 'filter-chip-medium',
  High: 'filter-chip-high',
  Critical: 'filter-chip-critical',
};

function coverTheme(project: Project): { gradient: string; accent: string; icon: string; dark: boolean } {
  const text = `${project.name} ${project.category}`.toLowerCase();
  if (text.includes('jsom') || text.includes('business') || text.includes('saas') || text.includes('tech')) {
    return {
      gradient: 'linear-gradient(135deg, #071933 0%, #0e3264 60%, #164e96 100%)',
      accent: '#97f827',
      icon: 'bi-rocket-takeoff-fill',
      dark: true,
    };
  }
  if (text.includes('ai') || text.includes('tts') || text.includes('ml') || text.includes('bot')) {
    return {
      gradient: 'linear-gradient(135deg, #ede9fe 0%, #dbeafe 55%, #e0f2fe 100%)',
      accent: '#6366f1',
      icon: 'bi-robot',
      dark: false,
    };
  }
  if (text.includes('climate') || text.includes('research') || text.includes('science')) {
    return {
      gradient: 'linear-gradient(135deg, #0b2d39 0%, #115e59 58%, #0284c7 100%)',
      accent: '#34d399',
      icon: 'bi-globe-americas',
      dark: true,
    };
  }
  if (text.includes('school') || text.includes('academy') || text.includes('education') || text.includes('university') || text.includes('zust')) {
    return {
      gradient: 'linear-gradient(135deg, #dbeafe 0%, #e0f2fe 55%, #ecfdf5 100%)',
      accent: '#2563eb',
      icon: 'bi-mortarboard-fill',
      dark: false,
    };
  }
  return {
    gradient: 'linear-gradient(135deg, #e0edff 0%, #eff6ff 60%, #f0fdf4 100%)',
    accent: '#0c2444',
    icon: 'bi-kanban-fill',
    dark: false,
  };
}

function progressBarColor(status: ProjectStatus, progress: number): string {
  if (status === 'Completed' || progress >= 100) return '#22c55e';
  if (status === 'Planning' || status === 'Idea') return '#38bdf8';
  if (status === 'On Hold') return '#f59e0b';
  return '#22c55e';
}

const projectImgCache = new Map<string, string>();

interface ProjectCardProps {
  project: Project;
  view?: 'grid' | 'list';
  onChanged?: () => void;
}

export default function ProjectCard({ project, view = 'grid', onChanged }: ProjectCardProps) {
  const toast = useToast();
  const { settings, updateSettings } = useAuth();
  const starredIds = settings?.ui_preferences?.starred_projects ?? [];
  const starred = starredIds.includes(project.id);
  const progress = Math.round(Number(project.progress) || 0);
  const statusStyle = statusBadgeStyle[project.status] ?? { bg: '#94a3b8', color: '#fff' };
  const theme = coverTheme(project);
  const [resolvedImg, setResolvedImg] = useState<string | null>(() => {
    const raw = project.project_image;
    if (!raw) return null;
    if (raw.startsWith('http') || raw.startsWith('/')) return raw;
    return projectImgCache.get(raw) ?? null;
  });

  useEffect(() => {
    const raw = project.project_image;
    if (!raw) { setResolvedImg(null); return; }
    if (raw.startsWith('http') || raw.startsWith('/')) { setResolvedImg(raw); return; }
    const cached = projectImgCache.get(raw);
    if (cached) { setResolvedImg(cached); return; }
    let cancelled = false;
    void api.get<{ signedUrl: string }>('/api/projects/logo-url', { path: raw })
      .then((res) => {
        projectImgCache.set(raw, res.signedUrl);
        if (!cancelled) setResolvedImg(res.signedUrl);
      })
      .catch(() => { if (!cancelled) setResolvedImg(null); });
    return () => { cancelled = true; };
  }, [project.project_image]);

  const hasImage = Boolean(resolvedImg);

  function toggleStar(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const next = starred
      ? starredIds.filter((id) => id !== project.id)
      : [...new Set([...starredIds, project.id])];
    void updateSettings({ ui_preferences: { starred_projects: next } }).catch((err) => {
      toast.error('Could not save favorite', err instanceof Error ? err.message : undefined);
    });
  }

  async function remove() {
    try {
      await api.del(`/api/projects/${project.id}`);
      toast.success('Project deleted', project.name);
      onChanged?.();
    } catch (err) {
      toast.error('Could not delete project', err instanceof Error ? err.message : undefined);
    }
  }

  if (view === 'list') {
    return (
      <tr>
        <td>
          <div className="d-flex align-items-center gap-2">
            <span
              className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: 34, height: 34, background: theme.gradient, color: theme.dark ? '#fff' : theme.accent }}
            >
              <i className={`bi ${theme.icon}`} />
            </span>
            <div>
              <a className="fw-semibold text-decoration-none" href={`/projects/${project.id}`}>{project.name}</a>
              <div className="small text-muted-ayuob">{project.category}</div>
            </div>
          </div>
        </td>
        <td>
          <span className="badge rounded-pill fw-semibold" style={{ background: statusStyle.bg, color: statusStyle.color }}>
            {project.status}
          </span>
        </td>
        <td>
          <span className={`badge rounded-pill border fw-semibold ${priorityBadgeClass[project.priority] ?? ''}`}>
            {project.priority === 'High' && <i className="bi bi-fire me-1" />}
            {project.priority}
          </span>
        </td>
        <td style={{ minWidth: 140 }}><ProgressBar value={progress} showValue={false} /></td>
        <td className="small text-muted-ayuob">{project.deadline ? new Date(project.deadline).toLocaleDateString() : 'No deadline'}</td>
        <td className="text-end">
          <a className="btn btn-sm btn-outline-secondary" href={`/projects/${project.id}`} aria-label="Open project">
            <i className="bi bi-arrow-right" />
          </a>{' '}
          <ConfirmDialog
            title="Delete project?"
            message={<><strong>{project.name}</strong> and its milestones will be permanently deleted. Tasks will remain but become unassigned.</>}
            danger
            confirmLabel="Delete project"
            onConfirm={remove}
            trigger={(open) => (
              <button className="btn btn-sm btn-outline-danger" onClick={open} aria-label="Delete project">
                <i className="bi bi-trash" />
              </button>
            )}
          />
        </td>
      </tr>
    );
  }

  return (
    <div className="project-card-v2">
      {/* Cover banner */}
      <a href={`/projects/${project.id}`} className="project-cover text-decoration-none" style={hasImage ? undefined : { background: theme.gradient }}>
        <button
          type="button"
          className={`project-star-btn ${starred ? 'starred' : ''}`}
          aria-label={starred ? 'Unstar project' : 'Star project'}
          onClick={toggleStar}
        >
          <i className={`bi ${starred ? 'bi-star-fill' : 'bi-star'}`} />
        </button>

        <span className="project-status-pill" style={{ background: statusStyle.bg, color: statusStyle.color }}>
          {project.status}
        </span>

        {hasImage ? (
          <img src={resolvedImg!} alt={project.name} />
        ) : (
          <div className="d-flex align-items-center justify-content-center w-100 h-100 position-relative">
            <svg viewBox="0 0 280 110" className="position-absolute inset-0 w-100 h-100" preserveAspectRatio="none" aria-hidden="true">
              <circle cx="240" cy="24" r="48" fill={theme.accent} opacity={theme.dark ? '0.14' : '0.18'} />
              <circle cx="38" cy="96" r="42" fill={theme.accent} opacity={theme.dark ? '0.10' : '0.12'} />
            </svg>
            <span
              className="d-inline-flex align-items-center justify-content-center rounded-4 shadow-sm position-relative"
              style={{
                width: 48,
                height: 48,
                background: theme.dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.88)',
                color: theme.dark ? theme.accent : theme.accent,
                fontSize: '1.4rem',
              }}
            >
              <i className={`bi ${theme.icon}`} />
            </span>
          </div>
        )}
      </a>

      {/* Body */}
      <div className="d-flex justify-content-between align-items-start gap-2">
        <div className="min-w-0">
          <a href={`/projects/${project.id}`} className="fw-bold text-decoration-none text-reset d-block text-truncate" style={{ fontSize: '0.96rem' }}>
            {project.name}
          </a>
          <div className="text-muted-ayuob text-truncate" style={{ fontSize: '0.73rem' }}>{project.category}</div>
        </div>
        <ConfirmDialog
          title="Delete project?"
          message={<><strong>{project.name}</strong> will be permanently deleted.</>}
          danger
          confirmLabel="Delete project"
          onConfirm={remove}
          trigger={(open) => (
            <button type="button" className="btn btn-sm border-0 text-muted-ayuob p-1" onClick={open} aria-label="Delete project" title="Delete project">
              <i className="bi bi-trash3" style={{ fontSize: '0.8rem' }} />
            </button>
          )}
        />
      </div>

      <p
        className="text-muted-ayuob mt-2 mb-3"
        style={{ fontSize: '0.78rem', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: 36 }}
      >
        {project.description || 'No description added yet.'}
      </p>

      {/* Progress & Priority */}
      <div className="mt-auto">
        <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
          <div className="d-flex align-items-center gap-2 flex-grow-1 min-w-0">
            <span className="fw-bold" style={{ fontSize: '0.78rem' }}>{progress}%</span>
            <div className="progress flex-grow-1" style={{ height: 6 }}>
              <div
                className="progress-bar"
                role="progressbar"
                style={{ width: `${progress}%`, backgroundColor: progressBarColor(project.status, progress) }}
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
              />
            </div>
          </div>
          <span className={`badge rounded-pill border fw-semibold ${priorityBadgeClass[project.priority] ?? ''}`} style={{ fontSize: '0.68rem' }}>
            {project.priority === 'High' && <i className="bi bi-fire me-1" />}
            {project.priority === 'Critical' && <i className="bi bi-exclamation-triangle-fill me-1" />}
            {project.priority}
          </span>
        </div>

        {/* Footer */}
        <div className="d-flex align-items-center justify-content-between gap-2 pt-2 border-top border-ayuob" style={{ fontSize: '0.72rem' }}>
          <span className="text-muted-ayuob text-truncate">
            <i className="bi bi-calendar3 me-1" />
            {project.deadline ? new Date(project.deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No deadline'}
          </span>
          {project.repository_url ? (
            <a href={project.repository_url} target="_blank" rel="noreferrer noopener" className="text-muted-ayuob text-decoration-none text-nowrap">
              <i className="bi bi-github me-1" />View Repo
            </a>
          ) : (
            <span className="text-muted-ayuob text-capitalize text-nowrap">{project.progress_mode?.replace('_', ' ')}</span>
          )}
          <a href={`/projects/${project.id}`} className="project-footer-link" aria-label={`Open ${project.name}`}>
            <i className="bi bi-arrow-right-short" />
          </a>
        </div>
      </div>
    </div>
  );
}
