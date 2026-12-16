import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import Modal from '../../components/ui/Modal';
import ProgressBar from '../../components/ui/ProgressBar';
import type { Course, LearningFolder, LearningPath, LearningTrack } from '../../types';

const FOLDER_ICONS = [
  { icon: 'bi-filetype-py', label: 'Python' },
  { icon: 'bi-calculator-fill', label: 'Math' },
  { icon: 'bi-bar-chart-line-fill', label: 'Data Science' },
  { icon: 'bi-cpu-fill', label: 'AI / ML' },
  { icon: 'bi-code-slash', label: 'Coding' },
  { icon: 'bi-database-fill', label: 'Databases' },
  { icon: 'bi-book-fill', label: 'Theory' },
  { icon: 'bi-flask-fill', label: 'Science' },
  { icon: 'bi-heart-pulse-fill', label: 'Health' },
  { icon: 'bi-tree-fill', label: 'Agriculture' },
  { icon: 'bi-globe2', label: 'Languages' },
  { icon: 'bi-folder-fill', label: 'General' },
];

const FOLDER_COLORS = [
  '#2563eb',
  '#7c3aed',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#0ea5e9',
  '#ec4899',
  '#0f766e',
];

const QUICK_SUGGESTIONS: Record<LearningTrack, Array<{ name: string; desc: string; icon: string; color: string }>> = {
  tech: [
    { name: 'Python', desc: 'Scratch to Advanced Python, OOP, Automation & Scripting', icon: 'bi-filetype-py', color: '#2563eb' },
    { name: 'Mathematics', desc: 'Linear Algebra, Calculus, Probability & Statistics for ML', icon: 'bi-calculator-fill', color: '#7c3aed' },
    { name: 'Data Science', desc: 'NumPy, Pandas, EDA, Visualization & Scikit-Learn ML', icon: 'bi-bar-chart-line-fill', color: '#10b981' },
    { name: 'AI & Machine Learning', desc: 'Deep Learning, NLP, Transformers & Research Papers', icon: 'bi-cpu-fill', color: '#ea580c' },
    { name: 'Web & Full-Stack', desc: 'TypeScript, React, Astro, APIs & PostgreSQL', icon: 'bi-code-slash', color: '#0ea5e9' },
  ],
  health_science: [
    { name: 'Anatomy & Physiology', desc: 'Body systems, histology & organ mechanics', icon: 'bi-heart-pulse-fill', color: '#ef4444' },
    { name: 'Pharmacology', desc: 'Drug classes, mechanisms, dosages & interactions', icon: 'bi-flask-fill', color: '#0ea5e9' },
    { name: 'Clinical & OSCE', desc: 'Patient history, exams, diagnostics & ward rotations', icon: 'bi-book-fill', color: '#0f766e' },
    { name: 'Biostatistics & Math', desc: 'Epidemiology, study design & clinical statistics', icon: 'bi-calculator-fill', color: '#7c3aed' },
  ],
  agricultural_science: [
    { name: 'Agronomy & Crops', desc: 'Crop production, breeding & yield optimization', icon: 'bi-tree-fill', color: '#10b981' },
    { name: 'Soil & Irrigation', desc: 'Soil fertility, hydrology & climate-smart water systems', icon: 'bi-globe2', color: '#0ea5e9' },
    { name: 'Agri-Statistics & Math', desc: 'Experimental plots, ANOVA & yield forecasting', icon: 'bi-calculator-fill', color: '#7c3aed' },
    { name: 'Livestock & Health', desc: 'Animal nutrition, veterinary care & pasture management', icon: 'bi-flask-fill', color: '#f59e0b' },
  ],
};

interface Props {
  paths: LearningPath[];
  courses: Course[];
  track: LearningTrack;
  isTechUser: boolean;
  initialFolderId?: string | null;
  onOpenPythonHub?: () => void;
  onOpenVideoModal?: (path: LearningPath) => void;
  onOpenQuickSession?: (pathId: string) => void;
  compactStrip?: boolean;
  onSwitchToFoldersTab?: (folderId?: string) => void;
}

export default function LearningFoldersPanel({
  paths,
  courses,
  track,
  isTechUser,
  initialFolderId = null,
  onOpenPythonHub,
  onOpenVideoModal,
  onOpenQuickSession,
  compactStrip = false,
  onSwitchToFoldersTab,
}: Props) {
  const { settings, updateSettings } = useAuth();
  const toast = useToast();

  const folders: LearningFolder[] = useMemo(
    () => settings?.ui_preferences?.learning_folders ?? [],
    [settings?.ui_preferences?.learning_folders],
  );

  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(initialFolderId);
  useEffect(() => {
    if (initialFolderId) setSelectedFolderId(initialFolderId);
  }, [initialFolderId]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<LearningFolder | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LearningFolder | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('bi-folder-fill');
  const [color, setColor] = useState('#2563eb');
  const [assignedPathIds, setAssignedPathIds] = useState<string[]>([]);
  const [assignedCourseIds, setAssignedCourseIds] = useState<string[]>([]);

  const selectedFolder = useMemo(
    () => (selectedFolderId ? folders.find((f) => f.id === selectedFolderId) ?? null : null),
    [folders, selectedFolderId],
  );

  function getFolderItems(folder: LearningFolder) {
    const lowerName = folder.name.trim().toLowerCase();
    const pathIdSet = new Set(folder.path_ids ?? []);
    const courseIdSet = new Set(folder.course_ids ?? []);

    const matchedPaths = paths.filter(
      (p) =>
        pathIdSet.has(p.id) ||
        (pathIdSet.size === 0 && (p.category || '').toLowerCase().includes(lowerName)),
    );
    const matchedCourses = courses.filter(
      (c) =>
        courseIdSet.has(c.id) ||
        (c.learning_path_id && matchedPaths.some((p) => p.id === c.learning_path_id)) ||
        (courseIdSet.size === 0 && (c.category || '').toLowerCase().includes(lowerName)),
    );
    const progValues = [
      ...matchedPaths.map((p) => Number(p.progress) || 0),
      ...matchedCourses.map((c) => Number(c.progress) || 0),
    ];
    const avgProgress = progValues.length
      ? Math.round(progValues.reduce((a, b) => a + b, 0) / progValues.length)
      : 0;
    return { matchedPaths, matchedCourses, avgProgress };
  }

  function openCreateModal(preset?: { name: string; desc: string; icon: string; color: string }) {
    setEditingFolder(null);
    const presetName = preset?.name ?? '';
    setName(presetName);
    setDescription(preset?.desc ?? '');
    setIcon(preset?.icon ?? 'bi-folder-fill');
    setColor(preset?.color ?? '#2563eb');
    if (presetName) {
      const low = presetName.toLowerCase();
      setAssignedPathIds(paths.filter((p) => (p.category || '').toLowerCase().includes(low) || p.title.toLowerCase().includes(low)).map((p) => p.id));
      setAssignedCourseIds(courses.filter((c) => (c.category || '').toLowerCase().includes(low) || c.title.toLowerCase().includes(low)).map((c) => c.id));
    } else {
      setAssignedPathIds([]);
      setAssignedCourseIds([]);
    }
    setModalOpen(true);
  }

  function openEditModal(folder: LearningFolder) {
    setEditingFolder(folder);
    setName(folder.name);
    setDescription(folder.description ?? '');
    setIcon(folder.icon || 'bi-folder-fill');
    setColor(folder.color || '#2563eb');
    setAssignedPathIds(folder.path_ids ?? []);
    setAssignedCourseIds(folder.course_ids ?? []);
    setModalOpen(true);
  }

  async function saveFolders(nextFolders: LearningFolder[]) {
    await updateSettings({ ui_preferences: { learning_folders: nextFolders } });
  }

  async function handleSubmitFolder(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      toast.warning('Folder name is required');
      return;
    }
    try {
      setSaving(true);
      const folderObj: LearningFolder = {
        id: editingFolder?.id ?? `fld-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        description: description.trim() || undefined,
        icon,
        color,
        path_ids: assignedPathIds,
        course_ids: assignedCourseIds,
        note_ids: editingFolder?.note_ids ?? [],
        created_at: editingFolder?.created_at ?? new Date().toISOString(),
      };
      const nextList = editingFolder
        ? folders.map((f) => (f.id === editingFolder.id ? folderObj : f))
        : [...folders, folderObj];
      await saveFolders(nextList);
      setModalOpen(false);
      if (!compactStrip) setSelectedFolderId(folderObj.id);
      toast.success(editingFolder ? `Updated folder "${cleanName}"` : `Created folder "${cleanName}"`, 'Saved to your Supabase workspace.');
    } catch (err) {
      toast.error('Could not save folder', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickAddPreset(preset: { name: string; desc: string; icon: string; color: string }) {
    if (folders.some((f) => f.name.toLowerCase() === preset.name.toLowerCase())) {
      toast.info(`Folder "${preset.name}" already exists`);
      return;
    }
    try {
      setSaving(true);
      const low = preset.name.toLowerCase();
      const matchedPathIds = paths
        .filter((p) => (p.category || '').toLowerCase().includes(low) || p.title.toLowerCase().includes(low))
        .map((p) => p.id);
      const matchedCourseIds = courses
        .filter((c) => (c.category || '').toLowerCase().includes(low) || c.title.toLowerCase().includes(low))
        .map((c) => c.id);
      const folderObj: LearningFolder = {
        id: `fld-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: preset.name,
        description: preset.desc,
        icon: preset.icon,
        color: preset.color,
        path_ids: matchedPathIds,
        course_ids: matchedCourseIds,
        note_ids: [],
        created_at: new Date().toISOString(),
      };
      await saveFolders([...folders, folderObj]);
      toast.success(`Created "${preset.name}" folder`);
    } catch (err) {
      toast.error('Could not create folder', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    try {
      setSaving(true);
      const next = folders.filter((f) => f.id !== deleteTarget.id);
      await saveFolders(next);
      if (selectedFolderId === deleteTarget.id) setSelectedFolderId(null);
      toast.success(`Deleted folder "${deleteTarget.name}"`, 'Your paths and courses were kept safe.');
      setDeleteTarget(null);
    } catch (err) {
      toast.error('Could not delete folder', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveItemFromFolder(folder: LearningFolder, kind: 'path' | 'course', itemId: string) {
    const updated: LearningFolder = {
      ...folder,
      path_ids: kind === 'path' ? folder.path_ids.filter((id) => id !== itemId) : folder.path_ids,
      course_ids: kind === 'course' ? folder.course_ids.filter((id) => id !== itemId) : folder.course_ids,
    };
    await saveFolders(folders.map((f) => (f.id === folder.id ? updated : f)));
    toast.info('Removed from folder');
  }

  function toggleId(list: string[], id: string, setter: (v: string[]) => void) {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  const missingSuggestions = QUICK_SUGGESTIONS[track].filter(
    (s) => !folders.some((f) => f.name.toLowerCase() === s.name.toLowerCase()),
  );

  // Compact Overview Strip (inside Learning Overview)
  if (compactStrip) {
    return (
      <>
        <div className="dash-card mb-3">
          <div className="dash-card-head mb-2">
            <div>
              <h3 className="dash-card-title">
                <i className="bi bi-folder2-open text-warning" />
                My Learning Folders
              </h3>
              <div className="text-muted-ayuob" style={{ fontSize: '0.75rem' }}>
                Organize every subject folder by folder (Python, Math, Data Science, etc.) — saved in Supabase.
              </div>
            </div>
            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-sm btn-accent rounded-pill px-3 fw-bold"
                onClick={() => openCreateModal()}
              >
                <i className="bi bi-folder-plus me-1" />New Folder
              </button>
              {onSwitchToFoldersTab && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary rounded-pill px-3 fw-semibold"
                  onClick={() => onSwitchToFoldersTab()}
                >
                  Manage Folders →
                </button>
              )}
            </div>
          </div>

          {folders.length === 0 ? (
            <div className="d-flex flex-wrap align-items-center gap-2 pt-1">
              <span className="small text-muted-ayuob me-1">Quick-create starter folders:</span>
              {QUICK_SUGGESTIONS[track].map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  disabled={saving}
                  className="btn btn-sm btn-outline-secondary rounded-pill px-3 d-inline-flex align-items-center gap-1"
                  onClick={() => void handleQuickAddPreset(preset)}
                >
                  <i className={`bi ${preset.icon}`} style={{ color: preset.color }} />
                  <span>+ {preset.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="row g-2">
              {folders.map((folder) => {
                const { matchedPaths, matchedCourses, avgProgress } = getFolderItems(folder);
                return (
                  <div key={folder.id} className="col-6 col-md-4 col-xl-3">
                    <button
                      type="button"
                      className="learning-folder-tile w-100 text-start"
                      onClick={() => onSwitchToFoldersTab?.(folder.id)}
                    >
                      <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                        <span
                          className="learning-folder-icon"
                          style={{ background: `${folder.color}1c`, color: folder.color }}
                        >
                          <i className={`bi ${folder.icon || 'bi-folder-fill'}`} />
                        </span>
                        <span className="badge rounded-pill" style={{ background: `${folder.color}18`, color: folder.color, fontSize: '0.68rem' }}>
                          {avgProgress}%
                        </span>
                      </div>
                      <div className="fw-bold small text-truncate">{folder.name}</div>
                      <div className="text-muted-ayuob text-truncate" style={{ fontSize: '0.71rem' }}>
                        {matchedPaths.length} path{matchedPaths.length === 1 ? '' : 's'} · {matchedCourses.length} course{matchedCourses.length === 1 ? '' : 's'}
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {renderFolderModal()}
      </>
    );
  }

  function renderFolderModal() {
    return (
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingFolder ? `Edit Folder — ${editingFolder.name}` : 'Create Learning Folder'}
        size="lg"
      >
        <form onSubmit={(e) => void handleSubmitFolder(e)} className="d-flex flex-column gap-3">
          <div className="row g-3">
            <div className="col-12 col-md-6">
              <label className="form-label small fw-semibold" htmlFor="lf-name">Folder Name *</label>
              <input
                id="lf-name"
                type="text"
                required
                className="form-control"
                placeholder="e.g. Python, Mathematics, Data Science..."
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="col-12 col-md-6">
              <label className="form-label small fw-semibold" htmlFor="lf-desc">Description</label>
              <input
                id="lf-desc"
                type="text"
                className="form-control"
                placeholder="What will you master inside this folder?"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          {/* Icon & Color Picker */}
          <div className="row g-3">
            <div className="col-12 col-md-7">
              <div className="form-label small fw-semibold mb-1">Folder Icon</div>
              <div className="d-flex flex-wrap gap-1">
                {FOLDER_ICONS.map((opt) => (
                  <button
                    key={opt.icon}
                    type="button"
                    className={`btn btn-sm rounded-3 d-inline-flex align-items-center gap-1 ${icon === opt.icon ? 'btn-accent fw-bold' : 'btn-outline-secondary'}`}
                    style={{ fontSize: '0.74rem' }}
                    onClick={() => setIcon(opt.icon)}
                  >
                    <i className={`bi ${opt.icon}`} />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="col-12 col-md-5">
              <div className="form-label small fw-semibold mb-1">Accent Color</div>
              <div className="d-flex flex-wrap gap-2 pt-1">
                {FOLDER_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Color ${hex}`}
                    onClick={() => setColor(hex)}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      background: hex,
                      border: color === hex ? '3px solid #08172b' : '2px solid transparent',
                      boxShadow: color === hex ? '0 0 0 2px #97f827' : 'none',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Assign Learning Paths & Courses */}
          <div className="row g-3 border-top border-ayuob pt-3">
            <div className="col-12 col-md-6">
              <div className="small fw-bold mb-2">
                <i className="bi bi-signpost-split me-1 text-primary" />
                Assign Learning Paths ({assignedPathIds.length})
              </div>
              {paths.length === 0 ? (
                <div className="small text-muted-ayuob">No learning paths created yet.</div>
              ) : (
                <div className="d-flex flex-column gap-1" style={{ maxHeight: 170, overflowY: 'auto' }}>
                  {paths.map((p) => (
                    <label key={p.id} className="d-flex align-items-center gap-2 p-2 rounded-3 border border-ayuob small" style={{ cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        className="form-check-input mt-0"
                        checked={assignedPathIds.includes(p.id)}
                        onChange={() => toggleId(assignedPathIds, p.id, setAssignedPathIds)}
                      />
                      <span className="text-truncate flex-grow-1 fw-medium">{p.title}</span>
                      <span className="badge bg-body-tertiary text-muted-ayuob">{p.progress}%</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="col-12 col-md-6">
              <div className="small fw-bold mb-2">
                <i className="bi bi-mortarboard me-1 text-success" />
                Assign Courses ({assignedCourseIds.length})
              </div>
              {courses.length === 0 ? (
                <div className="small text-muted-ayuob">No courses created yet.</div>
              ) : (
                <div className="d-flex flex-column gap-1" style={{ maxHeight: 170, overflowY: 'auto' }}>
                  {courses.map((c) => (
                    <label key={c.id} className="d-flex align-items-center gap-2 p-2 rounded-3 border border-ayuob small" style={{ cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        className="form-check-input mt-0"
                        checked={assignedCourseIds.includes(c.id)}
                        onChange={() => toggleId(assignedCourseIds, c.id, setAssignedCourseIds)}
                      />
                      <span className="text-truncate flex-grow-1 fw-medium">{c.title}</span>
                      <span className="badge bg-body-tertiary text-muted-ayuob">{c.progress}%</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="d-flex justify-content-end gap-2 pt-2">
            <button type="button" className="btn btn-outline-secondary btn-sm px-3" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-accent btn-sm px-4 fw-bold" disabled={saving}>
              {saving ? 'Saving…' : editingFolder ? 'Save Folder Changes' : 'Create Folder'}
            </button>
          </div>
        </form>
      </Modal>
    );
  }

  // Full Folders Workspace Tab
  return (
    <div className="d-flex flex-column gap-3">
      {/* Header + Starter Presets */}
      <div className="dash-card">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
          <div>
            <h3 className="h5 fw-bold mb-1 d-flex align-items-center gap-2">
              <i className="bi bi-folder2-open text-warning" />
              Learning Subject Folders
            </h3>
            <p className="small text-muted-ayuob mb-0">
              Create dedicated folders for <strong>Python</strong>, <strong>Mathematics</strong>, <strong>Data Science</strong>, or any subject to group your paths, courses &amp; lessons cleanly.
            </p>
          </div>
          <button type="button" className="btn btn-accent btn-sm rounded-pill px-3 fw-bold" onClick={() => openCreateModal()}>
            <i className="bi bi-folder-plus me-1" />Create New Folder
          </button>
        </div>

        {missingSuggestions.length > 0 && (
          <div className="d-flex flex-wrap align-items-center gap-2 pt-2 border-top border-ayuob mt-2">
            <span className="small text-muted-ayuob fw-semibold">Quick Add:</span>
            {missingSuggestions.map((preset) => (
              <button
                key={preset.name}
                type="button"
                disabled={saving}
                className="btn btn-sm btn-outline-secondary rounded-pill px-3 d-inline-flex align-items-center gap-1"
                onClick={() => void handleQuickAddPreset(preset)}
              >
                <i className={`bi ${preset.icon}`} style={{ color: preset.color }} />
                <span>+ {preset.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Folder Cards Grid */}
      {folders.length === 0 ? (
        <div className="dash-card p-5 text-center">
          <i className="bi bi-folder-plus text-warning" style={{ fontSize: '2.6rem' }} />
          <h4 className="h6 fw-bold mt-2 mb-1">No Learning Folders Yet</h4>
          <p className="small text-muted-ayuob mx-auto mb-3" style={{ maxWidth: 420 }}>
            Create your first folder (like <strong>Python</strong> or <strong>Mathematics</strong>) to organize your learning paths and courses subject by subject.
          </p>
          <button type="button" className="btn btn-accent btn-sm rounded-pill px-4 fw-bold" onClick={() => openCreateModal()}>
            <i className="bi bi-plus-lg me-1" />Create First Folder
          </button>
        </div>
      ) : (
        <div className="row g-3">
          {folders.map((folder) => {
            const { matchedPaths, matchedCourses, avgProgress } = getFolderItems(folder);
            const active = selectedFolder?.id === folder.id;
            return (
              <div key={folder.id} className="col-12 col-sm-6 col-lg-4 col-xl-3">
                <div
                  className={`learning-folder-card h-100 ${active ? 'is-selected' : ''}`}
                  style={{ '--folder-accent': folder.color } as React.CSSProperties}
                  onClick={() => setSelectedFolderId(active ? null : folder.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter') setSelectedFolderId(active ? null : folder.id); }}
                >
                  <div className="d-flex align-items-start justify-content-between gap-2 mb-2">
                    <span
                      className="learning-folder-icon is-lg"
                      style={{ background: `${folder.color}1e`, color: folder.color }}
                    >
                      <i className={`bi ${folder.icon || 'bi-folder-fill'}`} />
                    </span>
                    <div className="d-flex gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary rounded-3 px-2 py-1"
                        title="Edit folder & assign items"
                        onClick={() => openEditModal(folder)}
                      >
                        <i className="bi bi-pencil-square" style={{ fontSize: '0.78rem' }} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger rounded-3 px-2 py-1"
                        title="Delete folder"
                        onClick={() => setDeleteTarget(folder)}
                      >
                        <i className="bi bi-trash3" style={{ fontSize: '0.78rem' }} />
                      </button>
                    </div>
                  </div>

                  <h4 className="h6 fw-bold mb-1 text-truncate">{folder.name}</h4>
                  <p className="text-muted-ayuob mb-3" style={{ fontSize: '0.74rem', minHeight: 34 }}>
                    {folder.description || 'Structured subject folder for paths, courses & notes.'}
                  </p>

                  <div className="d-flex justify-content-between small mb-1">
                    <span className="text-muted-ayuob">{matchedPaths.length} paths · {matchedCourses.length} courses</span>
                    <span className="fw-bold" style={{ color: folder.color }}>{avgProgress}%</span>
                  </div>
                  <div className="progress" style={{ height: 6, background: 'var(--ayuob-border)' }}>
                    <div className="progress-bar" style={{ width: `${avgProgress}%`, background: folder.color }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Opened Folder Detail Workspace */}
      {selectedFolder && (() => {
        const { matchedPaths, matchedCourses, avgProgress } = getFolderItems(selectedFolder);
        const isPythonFolder = isTechUser && selectedFolder.name.toLowerCase().includes('python');
        return (
          <div className="dash-card" style={{ borderColor: `${selectedFolder.color}66` }}>
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-3 mb-3 border-bottom border-ayuob">
              <div className="d-flex align-items-center gap-3 min-w-0">
                <span
                  className="learning-folder-icon is-lg"
                  style={{ background: `${selectedFolder.color}1f`, color: selectedFolder.color }}
                >
                  <i className={`bi ${selectedFolder.icon || 'bi-folder-fill'}`} />
                </span>
                <div className="min-w-0">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <h3 className="h5 fw-bold mb-0">{selectedFolder.name} Folder</h3>
                    <span className="badge rounded-pill" style={{ background: `${selectedFolder.color}20`, color: selectedFolder.color }}>
                      {avgProgress}% Avg Progress
                    </span>
                  </div>
                  {selectedFolder.description && (
                    <div className="small text-muted-ayuob">{selectedFolder.description}</div>
                  )}
                </div>
              </div>

              <div className="d-flex flex-wrap gap-2">
                <button type="button" className="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold" onClick={() => openEditModal(selectedFolder)}>
                  <i className="bi bi-check2-square me-1" />Assign Paths &amp; Courses
                </button>
                <a
                  href={`/learning/new?category=${encodeURIComponent(selectedFolder.name)}`}
                  className="btn btn-sm btn-outline-secondary rounded-pill px-3 fw-semibold text-decoration-none"
                >
                  <i className="bi bi-plus-lg me-1" />New Path
                </a>
                <a
                  href={`/learning/courses/new?category=${encodeURIComponent(selectedFolder.name)}`}
                  className="btn btn-sm btn-accent rounded-pill px-3 fw-bold text-decoration-none"
                >
                  <i className="bi bi-plus-lg me-1" />New Course
                </a>
              </div>
            </div>

            {isPythonFolder && onOpenPythonHub && (
              <div
                className="rounded-4 p-3 mb-3 d-flex flex-wrap align-items-center justify-content-between gap-3"
                style={{
                  background: 'linear-gradient(120deg, #07172d 0%, #0f2c59 65%, #1d4ed8 100%)',
                  color: '#fff',
                }}
              >
                <div>
                  <div className="fw-bold d-flex align-items-center gap-2">
                    <i className="bi bi-filetype-py text-warning" />
                    Python Mastery Interactive Notebook &amp; Full Cheatsheet (12 Sections · 36 Practical Lessons)
                  </div>
                  <div className="small" style={{ opacity: 0.85 }}>
                    Open section-by-section runnable lessons from Scratch to Data Science Roadmap right inside AYUOB OS!
                  </div>
                </div>
                <button type="button" className="btn btn-accent btn-sm rounded-pill px-3 fw-bold" onClick={onOpenPythonHub}>
                  <i className="bi bi-journal-code me-1" />Open Python Mastery Hub →
                </button>
              </div>
            )}

            <div className="row g-3">
              {/* Paths inside folder */}
              <div className="col-12 col-lg-6">
                <h5 className="small fw-bold text-uppercase text-muted-ayuob mb-2">
                  Learning Paths ({matchedPaths.length})
                </h5>
                {matchedPaths.length === 0 ? (
                  <div className="p-3 rounded-3 border border-ayuob small text-muted-ayuob">
                    No learning paths in <strong>{selectedFolder.name}</strong> yet. Click <strong>Assign Paths &amp; Courses</strong> or <strong>New Path</strong> above.
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-2">
                    {matchedPaths.map((p) => (
                      <div key={p.id} className="p-3 rounded-3 border border-ayuob" style={{ background: 'var(--ayuob-soft)' }}>
                        <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                          <div className="min-w-0">
                            <div className="fw-bold small text-truncate">{p.title}</div>
                            <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                              {p.category} · {p.status}
                            </div>
                          </div>
                          <div className="d-flex gap-1 flex-shrink-0">
                            {onOpenVideoModal && (
                              <button type="button" className="btn btn-sm btn-outline-danger rounded-pill px-2 py-0" style={{ fontSize: '0.7rem' }} onClick={() => onOpenVideoModal(p)}>
                                <i className="bi bi-youtube" />
                              </button>
                            )}
                            {onOpenQuickSession && (
                              <button type="button" className="btn btn-sm btn-outline-primary rounded-pill px-2 py-0" style={{ fontSize: '0.7rem' }} onClick={() => onOpenQuickSession(p.id)}>
                                + Log
                              </button>
                            )}
                            {selectedFolder.path_ids.includes(p.id) && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary rounded-pill px-2 py-0"
                                style={{ fontSize: '0.7rem' }}
                                title="Remove from folder"
                                onClick={() => void handleRemoveItemFromFolder(selectedFolder, 'path', p.id)}
                              >
                                <i className="bi bi-x" />
                              </button>
                            )}
                          </div>
                        </div>
                        <ProgressBar value={Number(p.progress)} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Courses inside folder */}
              <div className="col-12 col-lg-6">
                <h5 className="small fw-bold text-uppercase text-muted-ayuob mb-2">
                  Courses &amp; Modules ({matchedCourses.length})
                </h5>
                {matchedCourses.length === 0 ? (
                  <div className="p-3 rounded-3 border border-ayuob small text-muted-ayuob">
                    No courses assigned to <strong>{selectedFolder.name}</strong> yet. Click <strong>Assign Paths &amp; Courses</strong> or <strong>New Course</strong>.
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-2" style={{ maxHeight: 420, overflowY: 'auto' }}>
                    {matchedCourses.map((c) => (
                      <div key={c.id} className="p-3 rounded-3 border border-ayuob" style={{ background: 'var(--ayuob-soft)' }}>
                        <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                          <div className="min-w-0">
                            <div className="fw-bold small text-truncate">{c.title}</div>
                            <div className="text-muted-ayuob" style={{ fontSize: '0.72rem' }}>
                              {c.provider || c.category} · {c.hours_completed}/{c.hours_total}h · {c.status}
                            </div>
                          </div>
                          {selectedFolder.course_ids.includes(c.id) && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary rounded-pill px-2 py-0"
                              style={{ fontSize: '0.7rem' }}
                              title="Remove from folder"
                              onClick={() => void handleRemoveItemFromFolder(selectedFolder, 'course', c.id)}
                            >
                              <i className="bi bi-x" />
                            </button>
                          )}
                        </div>
                        <ProgressBar value={Number(c.progress)} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {renderFolderModal()}

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.name || ''}" folder?`}
        size="sm"
      >
        <p className="text-muted-ayuob small mb-4">
          This only removes the folder container. Your Learning Paths, Courses, and Notes will remain completely untouched.
        </p>
        <div className="d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-outline-secondary btn-sm" disabled={saving} onClick={() => setDeleteTarget(null)}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger btn-sm" disabled={saving} onClick={() => void handleConfirmDelete()}>
            {saving ? 'Deleting…' : 'Delete Folder'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
