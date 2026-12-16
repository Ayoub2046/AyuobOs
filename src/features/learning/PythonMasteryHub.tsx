import { useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';
import { useToast } from '../../components/ui/Toast';
import { downloadTextFile } from '../../services/codeWorkspace';
import {
  ALL_PYTHON_LESSONS,
  buildPythonCheatsheetMarkdown,
  buildPythonFullNotebookMarkdown,
  buildPythonJupyterNotebookJson,
  PYTHON_CHEATSHEET,
  PYTHON_SECTIONS,
  type CheatsheetCard,
  type PythonLesson,
  type PythonSection,
} from '../../data/pythonMasteryCurriculum';
import type { LearningFolder, LearningPath, Note, Project } from '../../types';

interface Props {
  onPracticeInCodeStudio?: (lesson: PythonLesson) => void;
  onSyncedWorkspace?: () => void;
}

type InnerView = 'lessons' | 'cheatsheet';
type StageFilter = 'all' | PythonSection['stage'];
type CheatCategory = 'All' | CheatsheetCard['category'];

function levelBadgeStyle(level: PythonLesson['level']): { bg: string; color: string } {
  switch (level) {
    case 'Beginner':
      return { bg: '#dcfce7', color: '#166534' };
    case 'Intermediate':
      return { bg: '#dbeafe', color: '#1d4ed8' };
    case 'Advanced':
      return { bg: '#f3e8ff', color: '#6b21a8' };
    case 'Data Science':
      return { bg: '#fef3c7', color: '#b45309' };
  }
}

export default function PythonMasteryHub({ onPracticeInCodeStudio, onSyncedWorkspace }: Props) {
  const { settings, updateSettings } = useAuth();
  const toast = useToast();

  const completedIds = useMemo(
    () => new Set(settings?.ui_preferences?.completed_python_lessons ?? []),
    [settings?.ui_preferences?.completed_python_lessons],
  );

  const [innerView, setInnerView] = useState<InnerView>('lessons');
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');
  const [lessonSearch, setLessonSearch] = useState('');
  const [activeLessonId, setActiveLessonId] = useState<string>(ALL_PYTHON_LESSONS[0].id);
  const [showSolution, setShowSolution] = useState(false);
  const [savingProgress, setSavingProgress] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);

  // Cheatsheet filters
  const [cheatCat, setCheatCat] = useState<CheatCategory>('All');
  const [cheatSearch, setCheatSearch] = useState('');

  const filteredSections = useMemo(() => {
    const q = lessonSearch.trim().toLowerCase();
    return PYTHON_SECTIONS.filter((s) => stageFilter === 'all' || s.stage === stageFilter)
      .map((sec) => ({
        ...sec,
        lessons: sec.lessons.filter(
          (l) =>
            !q ||
            l.title.toLowerCase().includes(q) ||
            l.summary.toLowerCase().includes(q) ||
            sec.title.toLowerCase().includes(q) ||
            l.number.includes(q),
        ),
      }))
      .filter((sec) => sec.lessons.length > 0);
  }, [stageFilter, lessonSearch]);

  const activeLesson = useMemo(
    () => ALL_PYTHON_LESSONS.find((l) => l.id === activeLessonId) ?? ALL_PYTHON_LESSONS[0],
    [activeLessonId],
  );

  const activeSection = useMemo(
    () => PYTHON_SECTIONS.find((s) => s.id === activeLesson.sectionId) ?? PYTHON_SECTIONS[0],
    [activeLesson.sectionId],
  );

  const activeIndex = ALL_PYTHON_LESSONS.findIndex((l) => l.id === activeLesson.id);
  const prevLesson = activeIndex > 0 ? ALL_PYTHON_LESSONS[activeIndex - 1] : null;
  const nextLesson = activeIndex < ALL_PYTHON_LESSONS.length - 1 ? ALL_PYTHON_LESSONS[activeIndex + 1] : null;

  const totalLessons = ALL_PYTHON_LESSONS.length;
  const completedCount = ALL_PYTHON_LESSONS.filter((l) => completedIds.has(l.id)).length;
  const masteryPct = Math.round((completedCount / totalLessons) * 100);

  const filteredCheatsheet = useMemo(() => {
    const q = cheatSearch.trim().toLowerCase();
    return PYTHON_CHEATSHEET.filter((card) => {
      if (cheatCat !== 'All' && card.category !== cheatCat) return false;
      if (!q) return true;
      return (
        card.title.toLowerCase().includes(q) ||
        card.notes.toLowerCase().includes(q) ||
        card.snippet.toLowerCase().includes(q)
      );
    });
  }, [cheatCat, cheatSearch]);

  async function handleToggleComplete(lesson: PythonLesson) {
    const next = new Set(completedIds);
    const markingDone = !next.has(lesson.id);
    if (markingDone) next.add(lesson.id);
    else next.delete(lesson.id);

    try {
      setSavingProgress(true);
      await updateSettings({
        ui_preferences: { completed_python_lessons: Array.from(next) },
      });
      if (markingDone) {
        // Also log a quick learning session automatically so study streak & analytics grow!
        await api
          .post('/api/learning/sessions', {
            title: `Python Lesson ${lesson.number}: ${lesson.title}`,
            session_date: new Date().toISOString().slice(0, 10),
            duration_minutes: lesson.durationMin,
            notes: `Completed Python Mastery Lesson ${lesson.number} (${lesson.level}) — ${lesson.summary}`,
          })
          .catch(() => undefined);
        toast.success(`Lesson ${lesson.number} completed!`, `${next.size}/${totalLessons} lessons mastered.`);
        onSyncedWorkspace?.();
      } else {
        toast.info(`Lesson ${lesson.number} unmarked`);
      }
    } catch (err) {
      toast.error('Could not save lesson progress', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingProgress(false);
    }
  }

  /** Idempotently syncs the full Python Mastery Roadmap into Learning, Projects, Daily Habit Tracker & Notes in Supabase. */
  async function handleSyncToWorkspace() {
    try {
      setSyncingAll(true);
      const PATH_TITLE = 'Python Mastery: From Scratch to Data Science Roadmap';
      const PROJECT_NAME = 'Python Mastery: Scratch to Data Science';
      const TRACKER_TITLE = 'Python Mastery & Data Science Daily Practice';
      const NOTEBOOK_TITLE = 'Python Complete Language Notebook (Scratch → Data Science)';
      const CHEAT_TITLE = 'Python & Data Science Master Cheatsheet';

      // 1. Learning Path + 12 Section Courses
      const existingPaths = await api.get<LearningPath[]>('/api/learning/paths', { page_size: 100 });
      let pyPath = (existingPaths ?? []).find((p) => p.title === PATH_TITLE);
      if (!pyPath) {
        const target = new Date();
        target.setMonth(target.getMonth() + 6);
        pyPath = await api.post<LearningPath>('/api/learning/paths', {
          title: PATH_TITLE,
          category: 'Python',
          status: 'In Progress',
          progress: masteryPct,
          target_date: target.toISOString().slice(0, 10),
          description:
            'Complete 12-section, 36-lesson practical curriculum from Python Scratch Foundations through OOP, Advanced Python, NumPy, Pandas, Visualization, Scikit-Learn ML & Capstone.',
        });
      }

      const existingCourses = await api.get<Array<{ id: string; title: string; learning_path_id: string | null }>>('/api/learning/courses', { page_size: 200 });
      const createdCourseIds: string[] = [];
      for (const sec of PYTHON_SECTIONS) {
        const existingCourse = (existingCourses ?? []).find((c) => c.title === sec.title);
        if (existingCourse) {
          createdCourseIds.push(existingCourse.id);
        } else {
          const created = await api.post<{ id: string }>('/api/learning/courses', {
            title: sec.title,
            learning_path_id: pyPath.id,
            provider: 'AYUOB OS Python Mastery',
            category: sec.stage === 'Data Science Roadmap' ? 'Data Science' : 'Python',
            status: 'In Progress',
            progress: 0,
            hours_total: sec.estimatedHours,
            hours_completed: 0,
            description: `${sec.subtitle} Lessons: ${sec.lessons.map((l) => `${l.number} ${l.title}`).join(' · ')}`,
          });
          createdCourseIds.push(created.id);
        }
      }

      // 2. Project + 12 Section Milestones
      const existingProjects = await api.get<Project[]>('/api/projects', { page_size: 100 });
      let pyProject = (existingProjects ?? []).find((p) => p.name === PROJECT_NAME);
      if (!pyProject) {
        const deadline = new Date();
        deadline.setMonth(deadline.getMonth() + 6);
        pyProject = await api.post<Project>('/api/projects', {
          name: PROJECT_NAME,
          slug: 'python-mastery-scratch-to-data-science',
          category: 'Data Science',
          status: 'In Progress',
          priority: 'High',
          progress_mode: 'auto_milestones',
          start_date: new Date().toISOString().slice(0, 10),
          deadline: deadline.toISOString().slice(0, 10),
          technologies: ['Python 3', 'NumPy', 'Pandas', 'Matplotlib', 'Seaborn', 'Scikit-Learn', 'Jupyter'],
          description:
            'Master Python from Day-1 Scratch to Advanced Python and the complete Data Science & Machine Learning roadmap across 12 practical sections and 36 runnable lessons.',
        });
        for (const sec of PYTHON_SECTIONS) {
          await api
            .post('/api/milestones', {
              project_id: pyProject.id,
              title: sec.title,
              description: sec.subtitle,
              completed: false,
            })
            .catch(() => undefined);
        }
      }

      // 3. Daily Habit Tracker Row
      const monthKey = new Date().toISOString().slice(0, 7);
      const trackerRes = await api.get<{ trackers: Array<{ id: string; title: string }> }>('/api/tracker', { month: monthKey });
      if (!trackerRes.trackers?.some((t) => t.title === TRACKER_TITLE)) {
        await api.post('/api/tracker', {
          title: TRACKER_TITLE,
          item_type: 'lesson',
          project_id: pyProject.id,
          learning_path_id: pyPath.id,
          color: '#2563eb',
          assigned_days: [0, 1, 2, 3, 4, 5, 6],
          monthly_target: 25,
        });
      }

      // 4. Pinned Full Language Notebook & Master Cheatsheet in /notes
      const existingNotes = await api.get<Note[]>('/api/notes', { page_size: 200 });
      let notebookId = (existingNotes ?? []).find((n) => n.title === NOTEBOOK_TITLE)?.id;
      if (!notebookId) {
        const createdNote = await api.post<Note>('/api/notes', {
          title: NOTEBOOK_TITLE,
          category: 'Technical',
          pinned: true,
          project_id: pyProject.id,
          tags: ['python', 'notebook', 'data-science', 'roadmap'],
          content: buildPythonFullNotebookMarkdown(),
        });
        notebookId = createdNote.id;
      }
      let cheatId = (existingNotes ?? []).find((n) => n.title === CHEAT_TITLE)?.id;
      if (!cheatId) {
        const createdCheat = await api.post<Note>('/api/notes', {
          title: CHEAT_TITLE,
          category: 'Technical',
          pinned: true,
          project_id: pyProject.id,
          tags: ['python', 'cheatsheet', 'reference', 'data-science'],
          content: buildPythonCheatsheetMarkdown(),
        });
        cheatId = createdCheat.id;
      }

      // 5. Ensure "Python", "Data Science", and "Mathematics" Learning Folders exist
      const currentFolders: LearningFolder[] = settings?.ui_preferences?.learning_folders ?? [];
      const nextFolders = [...currentFolders];
      const ensureFolder = (
        folderName: string,
        desc: string,
        icon: string,
        color: string,
        pathIds: string[],
        courseIds: string[],
        noteIds: string[],
      ) => {
        const idx = nextFolders.findIndex((f) => f.name.toLowerCase() === folderName.toLowerCase());
        if (idx === -1) {
          nextFolders.push({
            id: `fld-${folderName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            name: folderName,
            description: desc,
            icon,
            color,
            path_ids: pathIds,
            course_ids: courseIds,
            note_ids: noteIds,
            created_at: new Date().toISOString(),
          });
        } else {
          const prev = nextFolders[idx];
          nextFolders[idx] = {
            ...prev,
            path_ids: Array.from(new Set([...(prev.path_ids ?? []), ...pathIds])),
            course_ids: Array.from(new Set([...(prev.course_ids ?? []), ...courseIds])),
            note_ids: Array.from(new Set([...(prev.note_ids ?? []), ...noteIds])),
          };
        }
      };

      const dsCourseIds = createdCourseIds.slice(7); // Sections 8..12
      ensureFolder(
        'Python',
        'Complete Python from Scratch to Advanced & Data Science Roadmap',
        'bi-filetype-py',
        '#2563eb',
        [pyPath.id],
        createdCourseIds,
        [notebookId, cheatId].filter(Boolean) as string[],
      );
      ensureFolder(
        'Data Science',
        'NumPy, Pandas, EDA, Visualization, Scikit-Learn ML & Capstone',
        'bi-bar-chart-line-fill',
        '#10b981',
        [pyPath.id],
        dsCourseIds,
        [cheatId].filter(Boolean) as string[],
      );
      ensureFolder(
        'Mathematics',
        'Linear Algebra, Calculus, Probability & Statistics Foundations',
        'bi-calculator-fill',
        '#7c3aed',
        [],
        [],
        [],
      );

      await updateSettings({ ui_preferences: { learning_folders: nextFolders } });
      onSyncedWorkspace?.();
      toast.success(
        'Python Mastery synced everywhere!',
        'Added to Learning Folders, Projects (12 milestones), Daily Habit Tracker & Pinned Notes.',
      );
    } catch (err) {
      toast.error('Sync encountered an issue', err instanceof Error ? err.message : undefined);
    } finally {
      setSyncingAll(false);
    }
  }

  return (
    <div className="d-flex flex-column gap-3">
      {/* Top Mastery Hero & Export Controls */}
      <div
        className="dash-card p-3 p-md-4"
        style={{
          background: 'linear-gradient(125deg, #07172d 0%, #0d2b57 58%, #164e63 100%)',
          borderColor: 'rgba(151, 248, 39, 0.35)',
          color: '#f8fafc',
        }}
      >
        <div className="d-flex flex-column flex-xl-row align-items-xl-center justify-content-between gap-3">
          <div className="min-w-0">
            <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
              <span className="badge rounded-pill fw-bold" style={{ background: '#97f827', color: '#08172b', fontSize: '0.7rem' }}>
                <i className="bi bi-filetype-py me-1" />12 Sections · {totalLessons} Practical Lessons
              </span>
              <span className="badge rounded-pill" style={{ background: 'rgba(56, 189, 248, 0.2)', color: '#bae6fd', fontSize: '0.7rem' }}>
                Scratch → Advanced → Data Science Roadmap
              </span>
            </div>
            <h2 className="h4 fw-bold text-white mb-1">Python Mastery Language Notebook &amp; Cheatsheet</h2>
            <p className="small mb-2" style={{ color: 'rgba(226, 232, 240, 0.85)', maxWidth: 680 }}>
              Every single lesson includes full explanations, runnable Python 3 code examples, expected output, and hands-on challenges. Click <strong>Practice in Code Studio</strong> on any lesson to run and edit live!
            </p>
            <div className="d-flex align-items-center gap-3 flex-wrap">
              <div style={{ minWidth: 220, maxWidth: 320, flex: 1 }}>
                <div className="d-flex justify-content-between small mb-1">
                  <span style={{ color: '#cbd5e1' }}>Mastery Progress</span>
                  <span className="fw-bold" style={{ color: '#97f827' }}>{completedCount}/{totalLessons} ({masteryPct}%)</span>
                </div>
                <div className="progress" style={{ height: 7, background: 'rgba(255,255,255,0.14)' }}>
                  <div className="progress-bar" style={{ width: `${masteryPct}%`, background: '#97f827' }} />
                </div>
              </div>
            </div>
          </div>

          <div className="d-flex flex-wrap gap-2 flex-shrink-0">
            <button
              type="button"
              className="btn btn-accent btn-sm rounded-pill px-3 fw-bold"
              disabled={syncingAll}
              onClick={() => void handleSyncToWorkspace()}
              title="Ensure Python Mastery is added to your Projects, Daily Habit Tracker, Folders & Pinned Notes"
            >
              <i className="bi bi-cloud-check-fill me-1" />
              {syncingAll ? 'Syncing…' : 'Sync to Projects & Tracker'}
            </button>
            <button
              type="button"
              className="btn btn-outline-light btn-sm rounded-pill px-3 fw-semibold"
              onClick={() => {
                downloadTextFile('AYUOB-Python-Mastery-Notebook.ipynb', buildPythonJupyterNotebookJson());
                toast.success('Downloaded Jupyter Notebook (.ipynb)', 'Drop into G:\\My Drive\\AYUOB-Projects and open in VS Code!');
              }}
            >
              <i className="bi bi-filetype-py me-1" />Download .ipynb
            </button>
            <button
              type="button"
              className="btn btn-outline-light btn-sm rounded-pill px-3 fw-semibold"
              onClick={() => {
                downloadTextFile('Python-Mastery-Full-Notebook.md', buildPythonFullNotebookMarkdown());
                toast.success('Downloaded Full Language Notebook (.md)');
              }}
            >
              <i className="bi bi-journal-arrow-down me-1" />Notebook .md
            </button>
            <button
              type="button"
              className="btn btn-outline-light btn-sm rounded-pill px-3 fw-semibold"
              onClick={() => {
                downloadTextFile('Python-DataScience-Cheatsheet.md', buildPythonCheatsheetMarkdown());
                toast.success('Downloaded Master Cheatsheet (.md)');
              }}
            >
              <i className="bi bi-file-earmark-text me-1" />Cheatsheet .md
            </button>
          </div>
        </div>

        {/* Inner Switcher: Lessons Notebook vs Full Cheatsheet */}
        <div className="d-flex flex-wrap align-items-center gap-2 mt-3 pt-3" style={{ borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          <button
            type="button"
            className={`btn btn-sm rounded-pill px-3 fw-bold ${innerView === 'lessons' ? 'btn-accent' : 'btn-outline-light'}`}
            onClick={() => setInnerView('lessons')}
          >
            <i className="bi bi-journal-code me-1" />Section-by-Section Lessons ({totalLessons})
          </button>
          <button
            type="button"
            className={`btn btn-sm rounded-pill px-3 fw-bold ${innerView === 'cheatsheet' ? 'btn-accent' : 'btn-outline-light'}`}
            onClick={() => setInnerView('cheatsheet')}
          >
            <i className="bi bi-lightning-charge-fill me-1" />Full Python &amp; Data Science Cheatsheet ({PYTHON_CHEATSHEET.length})
          </button>
        </div>
      </div>

      {/* VIEW 1: Interactive Section-by-Section Practical Lessons Notebook */}
      {innerView === 'lessons' ? (
        <div className="row g-3 align-items-start">
          {/* Left Navigator: 12 Sections & 36 Lessons */}
          <div className="col-12 col-xl-4">
            <div className="dash-card p-3">
              <div className="d-flex flex-column gap-2 mb-3">
                <input
                  type="search"
                  className="form-control form-control-sm"
                  placeholder="Search lessons (e.g. loops, pandas, decorators, ml)…"
                  value={lessonSearch}
                  onChange={(e) => setLessonSearch(e.target.value)}
                />
                <div className="d-flex flex-wrap gap-1">
                  {(
                    [
                      ['all', 'All'],
                      ['Foundation', 'Scratch'],
                      ['Core Python', 'Core'],
                      ['Advanced Python', 'Advanced'],
                      ['Data Science Roadmap', 'Data Science'],
                    ] as [StageFilter, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`btn btn-sm rounded-pill px-2 py-0 fw-semibold ${stageFilter === key ? 'btn-accent' : 'btn-outline-secondary'}`}
                      style={{ fontSize: '0.7rem' }}
                      onClick={() => setStageFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="d-flex flex-column gap-2" style={{ maxHeight: 740, overflowY: 'auto' }}>
                {filteredSections.map((sec) => {
                  const secDone = sec.lessons.filter((l) => completedIds.has(l.id)).length;
                  return (
                    <div key={sec.id} className="rounded-3 border border-ayuob overflow-hidden">
                      <div
                        className="px-2 py-2 d-flex align-items-center justify-content-between gap-2"
                        style={{ background: 'var(--ayuob-soft)' }}
                      >
                        <div className="d-flex align-items-center gap-2 min-w-0">
                          <i className={`bi ${sec.icon}`} style={{ color: sec.color }} />
                          <span className="fw-bold text-truncate" style={{ fontSize: '0.75rem' }}>
                            {sec.order}. {sec.title.replace(/^Section \d+:\s*/, '')}
                          </span>
                        </div>
                        <span className="badge rounded-pill flex-shrink-0" style={{ background: `${sec.color}1e`, color: sec.color, fontSize: '0.66rem' }}>
                          {secDone}/{sec.lessons.length}
                        </span>
                      </div>
                      <div className="p-1 d-flex flex-column gap-1">
                        {sec.lessons.map((lesson) => {
                          const isActive = lesson.id === activeLesson.id;
                          const isDone = completedIds.has(lesson.id);
                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              className={`py-lesson-nav-btn ${isActive ? 'is-active' : ''}`}
                              onClick={() => {
                                setActiveLessonId(lesson.id);
                                setShowSolution(false);
                              }}
                            >
                              <i
                                className={`bi ${isDone ? 'bi-check-circle-fill text-success' : 'bi-circle text-muted'}`}
                                style={{ fontSize: '0.82rem', flexShrink: 0 }}
                              />
                              <span className="fw-semibold flex-shrink-0" style={{ fontSize: '0.72rem', opacity: 0.75 }}>
                                {lesson.number}
                              </span>
                              <span className="text-truncate flex-grow-1 text-start" style={{ fontSize: '0.75rem' }}>
                                {lesson.title}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Detailed Practical Lesson Reader */}
          <div className="col-12 col-xl-8">
            <div className="dash-card p-3 p-md-4 d-flex flex-column gap-3">
              {/* Lesson Header */}
              <div className="d-flex flex-wrap align-items-start justify-content-between gap-2 pb-3 border-bottom border-ayuob">
                <div className="min-w-0">
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                    <span className="badge rounded-pill fw-bold" style={{ background: `${activeSection.color}1e`, color: activeSection.color, fontSize: '0.7rem' }}>
                      <i className={`bi ${activeSection.icon} me-1`} />
                      {activeSection.stage} · Section {activeSection.order}
                    </span>
                    <span
                      className="badge rounded-pill fw-semibold"
                      style={{
                        background: levelBadgeStyle(activeLesson.level).bg,
                        color: levelBadgeStyle(activeLesson.level).color,
                        fontSize: '0.68rem',
                      }}
                    >
                      {activeLesson.level}
                    </span>
                    <span className="small text-muted-ayuob">
                      <i className="bi bi-clock me-1" />{activeLesson.durationMin} min
                    </span>
                  </div>
                  <h3 className="h4 fw-bold mb-1">
                    Lesson {activeLesson.number}: {activeLesson.title}
                  </h3>
                  <div className="small text-muted-ayuob">{activeLesson.summary}</div>
                </div>

                <div className="d-flex flex-wrap gap-2 flex-shrink-0">
                  <button
                    type="button"
                    disabled={savingProgress}
                    className={`btn btn-sm rounded-pill px-3 fw-bold ${completedIds.has(activeLesson.id) ? 'btn-success' : 'btn-accent'}`}
                    onClick={() => void handleToggleComplete(activeLesson)}
                  >
                    <i className={`bi ${completedIds.has(activeLesson.id) ? 'bi-check-circle-fill' : 'bi-check2'} me-1`} />
                    {completedIds.has(activeLesson.id) ? 'Completed ✓' : 'Mark Completed'}
                  </button>
                </div>
              </div>

              {/* Full Explanation */}
              <div>
                <h4 className="small fw-bold text-uppercase text-muted-ayuob mb-2">
                  <i className="bi bi-book-half text-primary me-1" />Full Explanation
                </h4>
                <div className="d-flex flex-column gap-2">
                  {activeLesson.explanation.map((para, idx) => (
                    <p key={idx} className="mb-0 small" style={{ lineHeight: 1.65 }}>
                      {para}
                    </p>
                  ))}
                </div>
              </div>

              {/* Key Takeaways */}
              <div className="rounded-3 p-3" style={{ background: 'var(--ayuob-soft)', border: '1px solid var(--ayuob-border)' }}>
                <div className="small fw-bold mb-2">
                  <i className="bi bi-stars text-warning me-1" />Key Takeaways
                </div>
                <ul className="mb-0 ps-3 small d-flex flex-column gap-1">
                  {activeLesson.keyPoints.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
              </div>

              {/* Practical Runnable Code Example */}
              <div className="rounded-4 overflow-hidden" style={{ background: '#0b1628', border: '1px solid rgba(148,163,184,0.22)' }}>
                <div
                  className="px-3 py-2 d-flex flex-wrap align-items-center justify-content-between gap-2"
                  style={{ background: '#07101f', borderBottom: '1px solid rgba(148,163,184,0.16)' }}
                >
                  <span className="small fw-semibold text-white d-flex align-items-center gap-2">
                    <i className="bi bi-filetype-py text-info" />
                    <code>{activeLesson.codeTitle}</code>
                  </span>
                  <div className="d-flex flex-wrap gap-1">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-light rounded-pill px-2 py-0"
                      style={{ fontSize: '0.72rem' }}
                      onClick={() => {
                        void navigator.clipboard.writeText(activeLesson.code);
                        toast.success('Lesson code copied!');
                      }}
                    >
                      <i className="bi bi-clipboard me-1" />Copy
                    </button>
                    {onPracticeInCodeStudio && (
                      <button
                        type="button"
                        className="btn btn-sm btn-accent rounded-pill px-3 py-0 fw-bold"
                        style={{ fontSize: '0.72rem' }}
                        onClick={() => onPracticeInCodeStudio(activeLesson)}
                      >
                        <i className="bi bi-play-fill me-1" />Run &amp; Practice in Code Studio
                      </button>
                    )}
                    <a
                      href={`/learning/code?lesson=${encodeURIComponent(activeLesson.id)}`}
                      className="btn btn-sm btn-outline-info rounded-pill px-2 py-0 text-decoration-none"
                      style={{ fontSize: '0.72rem' }}
                      title="Open in Full-Screen Side-by-Side Code Studio"
                    >
                      <i className="bi bi-arrows-fullscreen me-1" />Full IDE
                    </a>
                  </div>
                </div>
                <pre
                  className="m-0 p-3 text-light"
                  style={{
                    fontSize: '0.8rem',
                    lineHeight: 1.55,
                    overflowX: 'auto',
                    fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
                  }}
                >
                  <code>{activeLesson.code.trimEnd()}</code>
                </pre>
                <div
                  className="px-3 py-2"
                  style={{ background: '#060d19', borderTop: '1px solid rgba(148,163,184,0.16)' }}
                >
                  <div style={{ fontSize: '0.68rem', color: '#97f827', fontWeight: 700, letterSpacing: '0.06em' }}>
                    EXPECTED OUTPUT
                  </div>
                  <pre
                    className="m-0 mt-1"
                    style={{
                      fontSize: '0.76rem',
                      color: '#cbd5e1',
                      whiteSpace: 'pre-wrap',
                      fontFamily: "'JetBrains Mono', Consolas, monospace",
                    }}
                  >
                    {activeLesson.expectedOutput}
                  </pre>
                </div>
              </div>

              {/* Practical Exercise Challenge + Toggleable Solution */}
              <div className="rounded-3 p-3" style={{ background: 'rgba(151, 248, 39, 0.1)', border: '1px solid rgba(151, 248, 39, 0.35)' }}>
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
                  <div className="small fw-bold">
                    <i className="bi bi-terminal-fill text-success me-1" />Hands-On Practice Challenge
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary rounded-pill px-2 py-0"
                    style={{ fontSize: '0.72rem' }}
                    onClick={() => setShowSolution((s) => !s)}
                  >
                    {showSolution ? 'Hide Solution' : 'Show Solution'}
                  </button>
                </div>
                <p className="small mb-2">{activeLesson.practicePrompt}</p>
                {showSolution && (
                  <pre
                    className="m-0 p-2 rounded-3 bg-dark text-light"
                    style={{ fontSize: '0.76rem', overflowX: 'auto', fontFamily: "'JetBrains Mono', Consolas, monospace" }}
                  >
                    <code>{activeLesson.practiceSolution}</code>
                  </pre>
                )}
              </div>

              {/* Pro Tip */}
              <div className="small text-muted-ayuob d-flex align-items-start gap-2">
                <i className="bi bi-lightbulb-fill text-warning mt-1" />
                <div>
                  <strong>Pro Tip:</strong> {activeLesson.proTip}
                </div>
              </div>

              {/* Prev / Next Navigation Footer */}
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-3 border-top border-ayuob">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary rounded-pill px-3 fw-semibold"
                  disabled={!prevLesson}
                  onClick={() => {
                    if (!prevLesson) return;
                    setActiveLessonId(prevLesson.id);
                    setShowSolution(false);
                  }}
                >
                  ← {prevLesson ? `Lesson ${prevLesson.number}` : 'Start'}
                </button>
                <span className="small text-muted-ayuob fw-semibold">
                  Lesson {activeIndex + 1} of {totalLessons}
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-accent rounded-pill px-3 fw-bold"
                  disabled={!nextLesson}
                  onClick={() => {
                    if (!nextLesson) return;
                    setActiveLessonId(nextLesson.id);
                    setShowSolution(false);
                  }}
                >
                  {nextLesson ? `Next: Lesson ${nextLesson.number} →` : 'Roadmap Complete 🎉'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* VIEW 2: Full Python & Data Science Master Cheatsheet */
        <div className="d-flex flex-column gap-3">
          <div className="dash-card p-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div className="d-flex flex-wrap gap-1">
              {(['All', 'Core Python', 'Structures & OOP', 'Advanced Python', 'Data Science & ML'] as CheatCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`btn btn-sm rounded-pill px-3 fw-semibold ${cheatCat === cat ? 'btn-accent' : 'btn-outline-secondary'}`}
                  onClick={() => setCheatCat(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="form-control form-control-sm"
              style={{ maxWidth: 280 }}
              placeholder="Search cheatsheet (e.g. pandas, dict, sklearn)…"
              value={cheatSearch}
              onChange={(e) => setCheatSearch(e.target.value)}
            />
          </div>

          <div className="row g-3">
            {filteredCheatsheet.map((card) => (
              <div key={card.id} className="col-12 col-lg-6">
                <div className="dash-card h-100 p-0 overflow-hidden d-flex flex-column">
                  <div className="px-3 py-2 d-flex align-items-center justify-content-between gap-2 border-bottom border-ayuob">
                    <div className="d-flex align-items-center gap-2 min-w-0">
                      <span
                        className="rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                        style={{ width: 28, height: 28, background: `${card.color}1c`, color: card.color }}
                      >
                        <i className={`bi ${card.icon}`} />
                      </span>
                      <div className="min-w-0">
                        <div className="fw-bold small text-truncate">{card.title}</div>
                        <div className="text-muted-ayuob" style={{ fontSize: '0.67rem' }}>{card.category}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary rounded-pill px-2 py-0"
                      style={{ fontSize: '0.7rem' }}
                      onClick={() => {
                        void navigator.clipboard.writeText(card.snippet);
                        toast.success(`Copied ${card.title}`);
                      }}
                    >
                      <i className="bi bi-clipboard me-1" />Copy
                    </button>
                  </div>
                  <div className="px-3 py-2 small text-muted-ayuob" style={{ fontSize: '0.74rem', background: 'var(--ayuob-soft)' }}>
                    {card.notes}
                  </div>
                  <pre
                    className="m-0 p-3 flex-grow-1 text-light"
                    style={{
                      background: '#0b1628',
                      fontSize: '0.76rem',
                      lineHeight: 1.5,
                      overflowX: 'auto',
                      fontFamily: "'JetBrains Mono', Consolas, monospace",
                    }}
                  >
                    <code>{card.snippet}</code>
                  </pre>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
