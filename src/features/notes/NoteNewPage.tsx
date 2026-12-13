import { useEffect, useMemo, useRef, useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import AppShell from '../../components/layout/AppShell';
import { useAuth } from '../../hooks/useAuth';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { Note, NoteCategory, Project, Task } from '../../types';
import { useToast } from '../../components/ui/Toast';
import { resolveLearningTrack } from '../learning/learningTracks';
import { TRACK_WORKSPACE, type TrackNoteTemplate } from '../learning/trackWorkspaceConfig';

const CATEGORIES: Array<{ id: NoteCategory; icon: string; color: string }> = [
  { id: 'Research', icon: 'bi-eyedropper', color: '#2563eb' },
  { id: 'Academic', icon: 'bi-mortarboard-fill', color: '#7c3aed' },
  { id: 'Technical', icon: 'bi-terminal-fill', color: '#0284c7' },
  { id: 'Business', icon: 'bi-briefcase-fill', color: '#16a34a' },
  { id: 'Ideas', icon: 'bi-lightbulb-fill', color: '#d97706' },
  { id: 'Meeting', icon: 'bi-people-fill', color: '#0ea5e9' },
  { id: 'Personal', icon: 'bi-journal-bookmark-fill', color: '#475569' },
];

interface NoteTemplate {
  id: string;
  label: string;
  icon: string;
  color: string;
  category: NoteCategory;
  tags: string[];
  content: string;
}

const TEMPLATES: NoteTemplate[] = [
  {
    id: 'meeting',
    label: 'Meeting Notes',
    icon: 'bi-people-fill',
    color: '#0ea5e9',
    category: 'Meeting',
    tags: ['Meeting', 'Action-Items'],
    content: '## Agenda\n- Key topic 1\n- Key topic 2\n\n## Decisions\n- Agreed milestone date\n\n## Action Items\n- [ ] Follow up with team',
  },
  {
    id: 'research',
    label: 'Research Note',
    icon: 'bi-eyedropper',
    color: '#2563eb',
    category: 'Research',
    tags: ['Research', 'Paper'],
    content: '## Core Question\nWhat problem does this study solve?\n\n## Key Findings\n- Finding 1\n- Finding 2\n\n## References\n- Author et al. (2026)',
  },
  {
    id: 'tech',
    label: 'Tech Spec',
    icon: 'bi-code-square',
    color: '#0c2444',
    category: 'Technical',
    tags: ['Architecture', 'Engineering'],
    content: '## Overview\nSystem architecture and goals.\n\n## API / Data Model\n```ts\n// Key interfaces\n```\n\n## Edge Cases\n- Security & validation rules',
  },
  {
    id: 'biz-idea',
    label: 'Business Idea',
    icon: 'bi-lightbulb-fill',
    color: '#16a34a',
    category: 'Business',
    tags: ['Business', 'Strategy'],
    content: '## Problem & Opportunity\nWho faces this pain point?\n\n## Solution\nCore product value proposition.\n\n## Revenue Model\n- Pricing tiers & go-to-market',
  },
  {
    id: 'study',
    label: 'Study Summary',
    icon: 'bi-mortarboard-fill',
    color: '#7c3aed',
    category: 'Academic',
    tags: ['Study', 'Summary'],
    content: '## Key Concepts\n- Concept A\n- Concept B\n\n## Examples\nApply theory to a real case.\n\n## Review Questions\n- Question 1?',
  },
  {
    id: 'journal',
    label: 'Daily Journal',
    icon: 'bi-journal-check',
    color: '#f59e0b',
    category: 'Personal',
    tags: ['Reflection', 'Daily'],
    content: '## Top Wins Today\n- \n\n## Lessons Learned\n- \n\n## Tomorrow’s Top Priority\n- ',
  },
];

function NoteNewContent() {
  const { profile, settings } = useAuth();
  const track = resolveLearningTrack(profile, settings);
  const ws = TRACK_WORKSPACE[track];
  const activeTemplates = ws.noteTemplates;
  const visibleCats = profile?.is_owner ? CATEGORIES : CATEGORIES.filter((c) => c.id !== 'Business');
  const toast = useToast();
  const projects = useApiList<Project>('/api/projects', { page_size: 150 });
  const tasks = useApiList<Task>('/api/tasks', { page_size: 150 });
  const contentRef = useRef<HTMLTextAreaElement>(null);

  const [selectedTpl, setSelectedTpl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<NoteCategory>(track === 'tech' ? 'Research' : 'Academic');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState<string[]>(() => [...ws.noteDefaultTags]);

  useEffect(() => {
    setTags([...ws.noteDefaultTags]);
  }, [track]);
  const [tagInput, setTagInput] = useState('');
  const [projectId, setProjectId] = useState('');
  const [taskId, setTaskId] = useState('');
  const [pinned, setPinned] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cat = params.get('category') as NoteCategory | null;
    if (cat && CATEGORIES.some((c) => c.id === cat)) {
      setCategory(cat);
    }
  }, []);

  const wordCount = useMemo(() => (content.trim() ? content.trim().split(/\s+/).length : 0), [content]);
  const readMins = Math.max(1, Math.ceil(wordCount / 200));
  const renderedHtml = useMemo(
    () => DOMPurify.sanitize(String(marked.parse(content || '_Start writing markdown to preview your formatted note live..._', { async: false }))),
    [content],
  );

  const selectedProject = projects.items.find((p) => p.id === projectId);
  const selectedTask = tasks.items.find((t) => t.id === taskId);

  const applyTemplate = (tpl: TrackNoteTemplate) => {
    setSelectedTpl(tpl.id);
    setCategory(tpl.category);
    setTags([...tpl.tags]);
    setContent(tpl.content);
  };

  const applyFormat = (before: string, after = before, placeholder = 'text') => {
    const el = contentRef.current;
    if (!el) return;
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const sel = content.slice(start, end) || placeholder;
    setContent(`${content.slice(0, start)}${before}${sel}${after}${content.slice(end)}`);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + sel.length);
    });
  };

  const addTag = (raw: string) => {
    const clean = raw.trim().replace(/^#/, '');
    if (!clean) return;
    if (!tags.includes(clean)) setTags((p) => [...p, clean]);
    setTagInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter a note title.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const created = await api.post<Note>('/api/notes', {
        title: trimmed,
        content,
        category,
        tags,
        pinned,
        archived: false,
        project_id: projectId || null,
        task_id: taskId || null,
      });

      toast.success(`Note "${created.title}" saved!`);
      window.location.href = '/notes';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create note';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="New Note" hideHeader>
      {/* Header Row */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex align-items-center gap-3">
          <div className="new-proj-hero-icon" style={{ background: '#e7f8cf', color: '#15803d' }}>
            <i className="bi bi-journal-plus" />
          </div>
          <div>
            <h1 className="h3 fw-bold mb-1" style={{ letterSpacing: '-0.02em' }}>Create New Note</h1>
            <p className="text-muted small mb-0">
              Capture ideas, technical documentation, research summaries, and meeting minutes in Markdown.
            </p>
          </div>
        </div>
        <a href="/notes" className="new-proj-back-btn text-decoration-none">
          <i className="bi bi-arrow-left" />
          <span>Back to Notes</span>
        </a>
      </div>

      {error && (
        <div className="alert alert-danger d-flex align-items-center gap-2 rounded-4 mb-4 py-2 px-3 small">
          <i className="bi bi-exclamation-triangle-fill" />
          <span>{error}</span>
          <button type="button" className="btn-close ms-auto" style={{ fontSize: 10 }} onClick={() => setError(null)} />
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="row g-4 align-items-start">
          {/* LEFT COLUMN */}
          <div className="col-12 col-xl-8">
            <div className="card border-0 p-3 p-md-4 mb-4">
              {/* 1. Note Basics */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">1</span>
                <span>Note Basics</span>
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold small mb-1">
                  Note Title <span className="text-danger">*</span>
                </label>
                <input
                  className="form-control"
                  required
                  maxLength={300}
                  placeholder={ws.noteTitlePlaceholder}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="mb-3">
                <label className="form-label fw-semibold small mb-2">Category</label>
                <div className="d-flex flex-wrap gap-2">
                  {visibleCats.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`creator-choice-pill ${category === c.id ? 'active' : ''}`}
                      style={{ padding: '7px 13px', fontSize: 12.5 }}
                      onClick={() => setCategory(c.id)}
                    >
                      <i className={`bi ${c.icon}`} />
                      <span>{c.id}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-4">
                <label className="form-label fw-semibold small mb-1">Tags</label>
                <div className="creator-tags-input">
                  {tags.map((t) => (
                    <span key={t} className="creator-tag-chip">
                      #{t}
                      <button type="button" onClick={() => setTags((p) => p.filter((x) => x !== t))}><i className="bi bi-x" /></button>
                    </span>
                  ))}
                  <input
                    type="text"
                    placeholder="Add tag & press Enter..."
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(tagInput); }
                    }}
                    onBlur={() => tagInput.trim() && addTag(tagInput)}
                  />
                </div>
              </div>

              <hr className="my-3 opacity-10" />

              {/* 2. Markdown Content */}
              <div className="new-proj-step-head justify-content-between">
                <div className="d-flex align-items-center gap-2">
                  <span className="new-proj-step-num">2</span>
                  <span>Note Content (Markdown)</span>
                </div>
                <span className="small text-muted fw-normal">{wordCount} words · {readMins} min read</span>
              </div>

              <div className="creator-editor-box mb-4">
                <div className="creator-editor-toolbar">
                  <button type="button" title="Heading" onClick={() => applyFormat('\n## ', '', 'Heading')}><strong>H2</strong></button>
                  <button type="button" title="Bold" onClick={() => applyFormat('**', '**', 'bold')}><strong>B</strong></button>
                  <button type="button" title="Italic" onClick={() => applyFormat('*', '*', 'italic')}><em>I</em></button>
                  <span className="creator-toolbar-sep" />
                  <button type="button" title="Bullets" onClick={() => applyFormat('\n- ', '', 'item')}><i className="bi bi-list-ul" /></button>
                  <button type="button" title="Numbered" onClick={() => applyFormat('\n1. ', '', 'step')}><i className="bi bi-list-ol" /></button>
                  <button type="button" title="Checklist" onClick={() => applyFormat('\n- [ ] ', '', 'task')}><i className="bi bi-check2-square" /></button>
                  <span className="creator-toolbar-sep" />
                  <button type="button" title="Quote" onClick={() => applyFormat('\n> ', '', 'quote')}><i className="bi bi-quote" /></button>
                  <button type="button" title="Code block" onClick={() => applyFormat('\n```\n', '\n```', 'code')}><i className="bi bi-code-slash" /></button>
                  <button type="button" title="Link" onClick={() => applyFormat('[', '](https://)', 'link')}><i className="bi bi-link-45deg" /></button>
                </div>
                <textarea
                  ref={contentRef}
                  className="form-control border-0 shadow-none"
                  rows={10}
                  placeholder="Write your note using Markdown headings, bullet lists, code snippets, or checklists..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                />
              </div>

              <hr className="my-3 opacity-10" />

              {/* 3. Links & Options */}
              <div className="new-proj-step-head">
                <span className="new-proj-step-num">3</span>
                <span>Connections &amp; Options</span>
              </div>

              <div className="row g-3 align-items-end">
                <div className="col-12 col-md-4">
                  <label className="form-label fw-semibold small mb-1">Link to Project (Optional)</label>
                  <select className="form-select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                    <option value="">None</option>
                    {projects.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div className="col-12 col-md-4">
                  <label className="form-label fw-semibold small mb-1">Link to Task (Optional)</label>
                  <select className="form-select" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                    <option value="">None</option>
                    {tasks.items.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                  </select>
                </div>
                <div className="col-12 col-md-4 pb-1">
                  <label className="creator-inline-switch">
                    <input type="checkbox" className="notif-switch" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
                    <i className="bi bi-star-fill text-warning" />
                    <span>Pin to Favorites</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN */}
          <div className="col-12 col-xl-4 d-flex flex-column gap-4">
            {/* Live Rendered Note Preview */}
            <div className="card border-0 p-3 creator-preview-light">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-eye-fill" style={{ color: 'var(--brand-navy)' }} />
                  <span className="fw-bold small">Live Note Preview</span>
                </div>
                <span className="badge rounded-pill" style={{ background: '#e7f8cf', color: '#14532d' }}>{category}</span>
              </div>

              <div className="creator-preview-inner">
                <div className="d-flex align-items-start justify-content-between gap-2 mb-2">
                  <h6 className="fw-bold mb-0">{title.trim() || 'Untitled Note'}</h6>
                  {pinned && <i className="bi bi-star-fill text-warning flex-shrink-0" />}
                </div>
                <div className="d-flex flex-wrap gap-1 mb-2">
                  {tags.slice(0, 4).map((t) => (
                    <span key={t} className="badge rounded-pill bg-primary-subtle text-primary" style={{ fontSize: 10.5 }}>#{t}</span>
                  ))}
                </div>
                <div
                  className="small text-muted border-top pt-2 markdown-body"
                  style={{ maxHeight: 200, overflowY: 'auto', fontSize: 12.5 }}
                  dangerouslySetInnerHTML={{ __html: renderedHtml }}
                />
                {(selectedProject || selectedTask) && (
                  <div className="border-top mt-2 pt-2 d-flex flex-wrap gap-2 small text-muted" style={{ fontSize: 11 }}>
                    {selectedProject && <span><i className="bi bi-folder-fill text-success me-1" />{selectedProject.name}</span>}
                    {selectedTask && <span><i className="bi bi-check2-square text-primary me-1" />{selectedTask.title}</span>}
                  </div>
                )}
              </div>
            </div>

            {/* Note Templates */}
            <div className="card border-0 p-3">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <i className="bi bi-file-earmark-richtext text-primary" />
                  <span className="fw-bold small">Note Templates</span>
                </div>
                <span className="small fw-semibold text-success">Click to insert</span>
              </div>
              <div className="row g-2">
                {activeTemplates.map((tpl) => {
                  const active = selectedTpl === tpl.id;
                  return (
                    <div key={tpl.id} className="col-6 col-sm-4">
                      <button type="button" className={`new-proj-template-tile w-100 ${active ? 'active' : ''}`} onClick={() => applyTemplate(tpl)}>
                        {active && <span className="new-proj-template-check"><i className="bi bi-check" /></span>}
                        <div className="new-proj-template-ico" style={{ color: tpl.color }}><i className={`bi ${tpl.icon}`} /></div>
                        <div className="new-proj-template-lbl">{tpl.label}</div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tips */}
            <div className="new-proj-tips-card">
              <div className="d-flex align-items-center gap-2 mb-2">
                <i className="bi bi-lightbulb-fill text-success fs-5" />
                <span className="fw-bold small">Knowledge Tips</span>
              </div>
              <ul className="list-unstyled mb-0 d-flex flex-column gap-2 small">
                {[
                  'Use bullet lists (- ) to auto-extract Key Points.',
                  'Link notes to projects or tasks for instant context.',
                  'Pin reference notes so they stay at the top.',
                ].map((tip) => (
                  <li key={tip} className="d-flex align-items-center gap-2">
                    <i className="bi bi-check-circle-fill" style={{ color: '#65a30d' }} />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
              <i className="bi bi-rocket-takeoff-fill new-proj-tips-watermark" />
            </div>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-4 pt-2">
          <a href="/notes" className="new-proj-cancel-btn text-decoration-none">
            <i className="bi bi-x-lg" /><span>Cancel</span>
          </a>
          <button type="submit" className="new-proj-submit-btn" disabled={submitting}>
            {submitting ? (
              <><span className="spinner-border spinner-border-sm" /><span>Saving Note...</span></>
            ) : (
              <><i className="bi bi-check-lg fs-5" /><span>Create Note</span></>
            )}
          </button>
        </div>
      </form>
    </AppShell>
  );
}

export default function NoteNewPage() {
  return (
    <ProtectedRoute>
      <NoteNewContent />
    </ProtectedRoute>
  );
}
