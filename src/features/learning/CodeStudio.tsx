import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useApiList } from '../../hooks/useApi';
import { api } from '../../services/api';
import {
  authorizeGoogleDrive,
  buildHtmlPreviewDoc,
  buildVsCodeUri,
  CODE_TEMPLATES,
  createDriveProjectFolder,
  deleteDriveFile,
  deleteLocalWorkspaceFile,
  detectLanguage,
  downloadTextFile,
  ensureDriveRootFolder,
  fileIconClass,
  getDefaultGoogleDriveClientId,
  highlightCodeHtml,
  isLocalFolderApiSupported,
  listAndReadDriveProjectFiles,
  listDriveProjects,
  openLocalWorkspaceFolder,
  refreshLocalWorkspaceFolder,
  runJavaScriptSandboxed,
  runPythonInBrowser,
  saveDriveFile,
  writeLocalWorkspaceFile,
  type CodeTemplate,
  type ConsoleEntry,
  type DriveProjectFolder,
  type WorkspaceFile,
} from '../../services/codeWorkspace';
import type { CodeDriveBookmark, Course, Project } from '../../types';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';

type StorageMode = 'sandbox' | 'local' | 'gdrive';
type OutputTab = 'console' | 'preview';
type EditorTheme = 'dark' | 'midnight' | 'light';
type ConnectTab = 'drive' | 'vscode' | 'bookmark';

interface CodeStudioProps {
  fullPage?: boolean;
  onSessionLogged?: () => void;
}

function nowTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function CodeStudio({ fullPage = false, onSessionLogged }: CodeStudioProps) {
  const { settings, updateSettings } = useAuth();
  const toast = useToast();

  const courses = useApiList<Course>('/api/learning/courses', { page_size: 100 });
  const projects = useApiList<Project>('/api/projects', { page_size: 100 });

  // Editor state
  const [files, setFiles] = useState<WorkspaceFile[]>(() =>
    CODE_TEMPLATES[0].files.map((f) => ({ ...f, dirty: false })),
  );
  const [openTabs, setOpenTabs] = useState<string[]>([CODE_TEMPLATES[0].files[0].path]);
  const [activePath, setActivePath] = useState<string>(CODE_TEMPLATES[0].files[0].path);
  const [workspaceName, setWorkspaceName] = useState<string>('Python Practice');
  const [storageMode, setStorageMode] = useState<StorageMode>('sandbox');

  // Local VS Code / Google Drive Desktop Folder handle
  const [localDirHandle, setLocalDirHandle] = useState<FileSystemDirectoryHandle | null>(null);

  // Google Drive Cloud state (in-memory OAuth token — never stored in Supabase or localStorage)
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [driveRoot, setDriveRoot] = useState<DriveProjectFolder | null>(null);
  const [driveProjects, setDriveProjects] = useState<DriveProjectFolder[]>([]);
  const [activeDriveProject, setActiveDriveProject] = useState<DriveProjectFolder | null>(null);
  const [driveBusy, setDriveBusy] = useState(false);
  const [newDriveProjectName, setNewDriveProjectName] = useState('');

  // Preferences synced via Supabase user_settings.ui_preferences (tiny metadata only — 0 code bytes)
  const savedClientId = settings?.ui_preferences?.google_drive_client_id || getDefaultGoogleDriveClientId() || '';
  const savedVsCodeRoot = settings?.ui_preferences?.vscode_workspace_root || '';
  const bookmarks = settings?.ui_preferences?.code_drive_bookmarks ?? [];

  const [clientIdInput, setClientIdInput] = useState(savedClientId);
  const [vsCodeRootInput, setVsCodeRootInput] = useState(savedVsCodeRoot);

  useEffect(() => {
    if (savedClientId && !clientIdInput) setClientIdInput(savedClientId);
  }, [savedClientId]);

  useEffect(() => {
    if (savedVsCodeRoot && !vsCodeRootInput) setVsCodeRootInput(savedVsCodeRoot);
  }, [savedVsCodeRoot]);

  // UI & Runner state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [outputTab, setOutputTab] = useState<OutputTab>('console');
  const [editorTheme, setEditorTheme] = useState<EditorTheme>('dark');
  const [fontSize, setFontSize] = useState(14);
  const [wordWrap, setWordWrap] = useState(false);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewKey, setPreviewKey] = useState(1);
  const [previewDoc, setPreviewDoc] = useState('');
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([
    {
      id: 'init',
      level: 'system',
      text: 'AYUOB OS Code Studio ready · 0 MB Supabase storage used. Press Ctrl+Enter to Run or connect Google Drive / VS Code.',
      time: nowTime(),
    },
  ]);

  // Course practice & session logging
  const [linkedCourseId, setLinkedCourseId] = useState('');
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [sessionMinutes, setSessionMinutes] = useState(30);
  const [sessionNotes, setSessionNotes] = useState('');
  const [loggingSession, setLoggingSession] = useState(false);

  // Connect & New File modals
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectTab, setConnectTab] = useState<ConnectTab>('drive');
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileName, setNewFileName] = useState('');

  // Bookmark form
  const [bmName, setBmName] = useState('');
  const [bmDriveUrl, setBmDriveUrl] = useState('');
  const [bmVsCodePath, setBmVsCodePath] = useState('');
  const [bmProjectId, setBmProjectId] = useState('');
  const [bmSaving, setBmSaving] = useState(false);

  // Synchronized scroll refs
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const activeFile = useMemo(
    () => files.find((f) => f.path === activePath) ?? files[0] ?? null,
    [files, activePath],
  );
  const activeLang = activeFile ? detectLanguage(activeFile.path) : 'plaintext';
  const highlightedHtml = useMemo(
    () => highlightCodeHtml(activeFile?.content ?? '', activeLang),
    [activeFile?.content, activeLang],
  );
  const lineCount = useMemo(
    () => Math.max(1, (activeFile?.content ?? '').split('\n').length),
    [activeFile?.content],
  );
  const hasUnsaved = useMemo(() => files.some((f) => f.dirty), [files]);

  const appendLog = useCallback((level: ConsoleEntry['level'], text: string) => {
    setConsoleLogs((prev) => [
      ...prev.slice(-150),
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, level, text, time: nowTime() },
    ]);
  }, []);

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = ta.scrollTop;
      highlightRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  function openFile(path: string) {
    setActivePath(path);
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
  }

  function closeTab(path: string) {
    setOpenTabs((prev) => {
      const next = prev.filter((p) => p !== path);
      if (activePath === path) {
        setActivePath(next[next.length - 1] ?? files[0]?.path ?? '');
      }
      return next;
    });
  }

  function updateActiveContent(nextContent: string) {
    if (!activeFile) return;
    const target = activeFile.path;
    setFiles((prev) =>
      prev.map((f) => (f.path === target ? { ...f, content: nextContent, dirty: true } : f)),
    );
  }

  function applyTemplate(tpl: CodeTemplate) {
    const cloned = tpl.files.map((f) => ({ ...f, dirty: false }));
    setFiles(cloned);
    setOpenTabs(cloned.map((f) => f.path));
    setActivePath(cloned[0].path);
    setWorkspaceName(tpl.name);
    setStorageMode('sandbox');
    setLocalDirHandle(null);
    setActiveDriveProject(null);
    if (tpl.id === 'web') {
      setPreviewDoc(buildHtmlPreviewDoc(cloned, cloned[0].path));
      setOutputTab('preview');
    } else {
      setOutputTab('console');
    }
    appendLog('system', `Loaded starter template: ${tpl.name}`);
  }

  async function handleCreateFile(e: React.FormEvent) {
    e.preventDefault();
    const clean = newFileName.trim().replace(/^\/+/, '').replace(/\\/g, '/');
    if (!clean) return;
    if (files.some((f) => f.path === clean)) {
      toast.warning('File already exists', clean);
      openFile(clean);
      setNewFileOpen(false);
      return;
    }

    const newFile: WorkspaceFile = { path: clean, content: '', dirty: storageMode !== 'sandbox' };
    try {
      if (storageMode === 'local' && localDirHandle) {
        await writeLocalWorkspaceFile(localDirHandle, clean, '');
        newFile.dirty = false;
      } else if (storageMode === 'gdrive' && driveToken && activeDriveProject) {
        const saved = await saveDriveFile(driveToken, activeDriveProject.id, clean, '');
        newFile.driveFileId = saved.id;
        newFile.dirty = false;
      }
      setFiles((prev) => [...prev, newFile].sort((a, b) => a.path.localeCompare(b.path)));
      openFile(clean);
      setNewFileName('');
      setNewFileOpen(false);
      toast.success('File created', clean);
    } catch (err) {
      toast.error('Could not create file', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleDeleteFile(path: string) {
    const target = files.find((f) => f.path === path);
    if (!target) return;
    if (files.length <= 1) {
      toast.warning('Keep at least one file in the workspace');
      return;
    }
    try {
      if (storageMode === 'local' && localDirHandle) {
        await deleteLocalWorkspaceFile(localDirHandle, path);
      } else if (storageMode === 'gdrive' && driveToken && target.driveFileId) {
        await deleteDriveFile(driveToken, target.driveFileId);
      }
      const remaining = files.filter((f) => f.path !== path);
      setFiles(remaining);
      setOpenTabs((prev) => prev.filter((p) => p !== path));
      if (activePath === path) setActivePath(remaining[0]?.path ?? '');
      toast.success('File deleted', path);
    } catch (err) {
      toast.error('Could not delete file', err instanceof Error ? err.message : undefined);
    }
  }

  const handleSave = useCallback(async (saveAll = false) => {
    const targets = saveAll ? files.filter((f) => f.dirty) : activeFile ? [activeFile] : [];
    if (targets.length === 0) {
      toast.info('Nothing to save');
      return;
    }

    if (storageMode === 'sandbox') {
      if (activeFile) {
        downloadTextFile(activeFile.path, activeFile.content);
        setFiles((prev) => prev.map((f) => (f.path === activeFile.path ? { ...f, dirty: false } : f)));
        toast.info(
          'File downloaded',
          'Connect a Local VS Code / Google Drive folder or Google Drive Cloud for direct 1-click saving.',
        );
      }
      return;
    }

    try {
      setSaving(true);
      if (storageMode === 'local' && localDirHandle) {
        for (const f of targets) {
          await writeLocalWorkspaceFile(localDirHandle, f.path, f.content);
        }
        const savedPaths = new Set(targets.map((f) => f.path));
        setFiles((prev) => prev.map((f) => (savedPaths.has(f.path) ? { ...f, dirty: false } : f)));
        appendLog('system', `Saved ${targets.length} file(s) directly to "${workspaceName}" (synced with VS Code / Drive Desktop).`);
        toast.success('Saved to disk', `${targets.length} file${targets.length === 1 ? '' : 's'} synced immediately.`);
      } else if (storageMode === 'gdrive' && driveToken && activeDriveProject) {
        const updatedIds = new Map<string, string>();
        for (const f of targets) {
          const saved = await saveDriveFile(driveToken, activeDriveProject.id, f.path, f.content, f.driveFileId);
          updatedIds.set(f.path, saved.id);
        }
        setFiles((prev) =>
          prev.map((f) =>
            updatedIds.has(f.path) ? { ...f, driveFileId: updatedIds.get(f.path), dirty: false } : f,
          ),
        );
        appendLog('system', `Saved ${targets.length} file(s) to Google Drive → AYUOB OS Code Projects/${activeDriveProject.name}`);
        toast.success('Saved to Google Drive', '0 bytes stored in Supabase.');
      }
    } catch (err) {
      toast.error('Save failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }, [activeDriveProject, activeFile, appendLog, driveToken, files, localDirHandle, storageMode, toast, workspaceName]);

  const handleRun = useCallback(async () => {
    if (!activeFile) return;
    const lang = detectLanguage(activeFile.path);

    if (lang === 'html' || lang === 'css') {
      const doc = buildHtmlPreviewDoc(files, activeFile.path);
      setPreviewDoc(doc);
      setPreviewKey((k) => k + 1);
      setOutputTab('preview');
      appendLog('system', `Rendered live preview for ${activeFile.path}`);
      return;
    }

    if (lang === 'javascript' || lang === 'typescript') {
      setRunning(true);
      setOutputTab('console');
      appendLog('system', `Running ${activeFile.path}…`);
      try {
        // Strip simple TS type annotations if user runs a light .ts exercise
        const runnable = lang === 'typescript'
          ? activeFile.content.replace(/:\s*(string|number|boolean|any|void|unknown)(\[\])?(?=[,\)\s=;])/g, '')
          : activeFile.content;
        const result = await runJavaScriptSandboxed(runnable);
        if (result.logs.length === 0) {
          appendLog('info', `Finished in ${result.durationMs}ms (no console output).`);
        } else {
          result.logs.forEach((l) => appendLog(l.level, l.text));
          appendLog('system', `Completed in ${result.durationMs}ms`);
        }
      } catch (err) {
        appendLog('error', err instanceof Error ? err.message : String(err));
      } finally {
        setRunning(false);
      }
      return;
    }

    if (lang === 'python') {
      setRunning(true);
      setOutputTab('console');
      appendLog('system', `Running ${activeFile.path} in Python 3 (first run loads Pyodide ~5s)…`);
      try {
        const result = await runPythonInBrowser(activeFile.content);
        if (result.logs.length === 0) {
          appendLog('info', `Python finished in ${result.durationMs}ms (no stdout).`);
        } else {
          result.logs.forEach((l) => appendLog(l.level, l.text));
          appendLog('system', `Python completed in ${result.durationMs}ms`);
        }
      } catch (err) {
        appendLog('error', err instanceof Error ? err.message : String(err));
      } finally {
        setRunning(false);
      }
      return;
    }

    // If user has an index.html in workspace, preview it; otherwise copy/inspect
    if (files.some((f) => f.path.toLowerCase().endsWith('.html'))) {
      setPreviewDoc(buildHtmlPreviewDoc(files, activeFile.path));
      setPreviewKey((k) => k + 1);
      setOutputTab('preview');
      appendLog('system', 'Updated HTML live preview.');
    } else {
      appendLog('info', `${activeFile.path} is a ${lang} file. Save to Google Drive or Open in VS Code to run with external runtimes.`);
    }
  }, [activeFile, appendLog, files]);

  // Local VS Code / Google Drive Desktop Folder Sync
  async function handleOpenLocalFolder() {
    try {
      const session = await openLocalWorkspaceFolder();
      const loaded = session.files.length > 0
        ? session.files
        : [{ path: 'README.md', content: `# ${session.name}\n\nConnected to AYUOB OS Code Studio.`, dirty: false }];
      setLocalDirHandle(session.handle);
      setActiveDriveProject(null);
      setStorageMode('local');
      setWorkspaceName(session.name);
      setFiles(loaded);
      setOpenTabs([loaded[0].path]);
      setActivePath(loaded[0].path);
      setConnectOpen(false);
      appendLog('system', `Connected local VS Code / Drive folder "${session.name}" (${loaded.length} files).`);
      toast.success(`Opened folder: ${session.name}`, 'Edits save directly to disk & sync with VS Code / Google Drive Desktop.');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      toast.error('Could not open folder', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleRefreshWorkspace() {
    try {
      if (storageMode === 'local' && localDirHandle) {
        const refreshed = await refreshLocalWorkspaceFolder(localDirHandle);
        if (refreshed.length > 0) {
          setFiles(refreshed);
          if (!refreshed.some((f) => f.path === activePath)) {
            setActivePath(refreshed[0].path);
            setOpenTabs([refreshed[0].path]);
          }
        }
        toast.success('Refreshed from disk', 'Loaded latest changes from VS Code / local folder.');
      } else if (storageMode === 'gdrive' && driveToken && activeDriveProject) {
        setDriveBusy(true);
        const refreshed = await listAndReadDriveProjectFiles(driveToken, activeDriveProject.id);
        if (refreshed.length > 0) {
          setFiles(refreshed);
          if (!refreshed.some((f) => f.path === activePath)) {
            setActivePath(refreshed[0].path);
            setOpenTabs([refreshed[0].path]);
          }
        }
        toast.success('Refreshed from Google Drive');
      }
    } catch (err) {
      toast.error('Refresh failed', err instanceof Error ? err.message : undefined);
    } finally {
      setDriveBusy(false);
    }
  }

  // Google Drive Cloud OAuth + Project management
  async function handleConnectGoogleDrive() {
    const cid = clientIdInput.trim();
    if (!cid) {
      toast.warning('Google OAuth Client ID needed', 'Paste your Google OAuth Web Client ID first.');
      return;
    }
    try {
      setDriveBusy(true);
      if (cid !== savedClientId) {
        await updateSettings({ ui_preferences: { google_drive_client_id: cid } }).catch(() => undefined);
      }
      const token = await authorizeGoogleDrive(cid);
      setDriveToken(token);
      const root = await ensureDriveRootFolder(token);
      setDriveRoot(root);
      const projectFolders = await listDriveProjects(token, root.id);
      setDriveProjects(projectFolders);
      toast.success('Google Drive Connected!', `Folder "${root.name}" is ready (0 bytes in Supabase).`);
    } catch (err) {
      toast.error('Google Drive sign-in failed', err instanceof Error ? err.message : undefined);
    } finally {
      setDriveBusy(false);
    }
  }

  async function handleOpenDriveProject(folder: DriveProjectFolder) {
    if (!driveToken) return;
    try {
      setDriveBusy(true);
      const loaded = await listAndReadDriveProjectFiles(driveToken, folder.id);
      const nextFiles = loaded.length > 0
        ? loaded
        : [{ path: 'main.py', content: `# ${folder.name} — Google Drive Project\nprint("Hello from Google Drive!")\n`, dirty: true }];
      setFiles(nextFiles);
      setOpenTabs([nextFiles[0].path]);
      setActivePath(nextFiles[0].path);
      setActiveDriveProject(folder);
      setLocalDirHandle(null);
      setStorageMode('gdrive');
      setWorkspaceName(folder.name);
      setConnectOpen(false);
      appendLog('system', `Opened Google Drive project "${folder.name}" (${nextFiles.length} file(s)).`);
      toast.success(`Opened Drive project: ${folder.name}`);
    } catch (err) {
      toast.error('Could not open Drive project', err instanceof Error ? err.message : undefined);
    } finally {
      setDriveBusy(false);
    }
  }

  async function handleCreateDriveProject(e: React.FormEvent) {
    e.preventDefault();
    if (!driveToken || !driveRoot) return;
    const name = newDriveProjectName.trim() || workspaceName || 'My Coding Project';
    try {
      setDriveBusy(true);
      const folder = await createDriveProjectFolder(driveToken, driveRoot.id, name);
      // Push all current editor files directly into the newly created Google Drive folder
      const uploadedFiles: WorkspaceFile[] = [];
      for (const f of files) {
        const created = await saveDriveFile(driveToken, folder.id, f.path, f.content);
        uploadedFiles.push({ ...f, driveFileId: created.id, dirty: false });
      }
      setDriveProjects((prev) => [folder, ...prev]);
      setActiveDriveProject(folder);
      setLocalDirHandle(null);
      setStorageMode('gdrive');
      setWorkspaceName(folder.name);
      setFiles(uploadedFiles);
      setNewDriveProjectName('');
      setConnectOpen(false);
      appendLog('system', `Created Google Drive project "${folder.name}" and uploaded ${uploadedFiles.length} file(s).`);
      toast.success('Project saved to Google Drive!', `Synced to My Drive / AYUOB OS Code Projects / ${folder.name}`);
    } catch (err) {
      toast.error('Could not create Drive project', err instanceof Error ? err.message : undefined);
    } finally {
      setDriveBusy(false);
    }
  }

  async function handleSaveVsCodeRoot() {
    try {
      await updateSettings({ ui_preferences: { vscode_workspace_root: vsCodeRootInput.trim() || null } });
      toast.success('VS Code workspace root saved');
    } catch (err) {
      toast.error('Could not save VS Code path', err instanceof Error ? err.message : undefined);
    }
  }

  function handleLaunchVsCode(customPath?: string) {
    const base = (customPath || vsCodeRootInput || savedVsCodeRoot).trim();
    if (!base) {
      setConnectTab('vscode');
      setConnectOpen(true);
      toast.info('Set your VS Code folder path first', 'Example: G:\\My Drive\\AYUOB-Projects or D:\\Projects');
      return;
    }
    const targetPath =
      customPath
        ? customPath
        : storageMode === 'local'
          ? `${base.replace(/[\\/]+$/, '')}/${workspaceName}`
          : base;
    window.location.href = buildVsCodeUri(targetPath);
  }

  async function handleSaveBookmark(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = bmName.trim();
    if (!cleanName) return;
    try {
      setBmSaving(true);
      const nextItem: CodeDriveBookmark = {
        id: `bm-${Date.now()}`,
        name: cleanName,
        drive_url: bmDriveUrl.trim() || activeDriveProject?.webViewLink || undefined,
        drive_folder_id: activeDriveProject?.id || undefined,
        vscode_path: bmVsCodePath.trim() || undefined,
        language: activeLang,
        course_id: linkedCourseId || null,
        project_id: bmProjectId || null,
        updated_at: new Date().toISOString(),
      };
      const nextList = [nextItem, ...bookmarks.filter((b) => b.name !== cleanName)].slice(0, 100);
      await updateSettings({ ui_preferences: { code_drive_bookmarks: nextList } });

      // Optionally also attach the Google Drive URL to the linked AYUOB OS Project (0 file bytes!)
      if (bmProjectId && nextItem.drive_url) {
        await api.patch(`/api/projects/${bmProjectId}`, { documentation_url: nextItem.drive_url }).catch(() => undefined);
      }

      setBmName('');
      setBmDriveUrl('');
      setBmVsCodePath('');
      setBmProjectId('');
      setConnectOpen(false);
      toast.success('VS Code / Google Drive project linked!', 'Zero Supabase storage used.');
    } catch (err) {
      toast.error('Could not save bookmark', err instanceof Error ? err.message : undefined);
    } finally {
      setBmSaving(false);
    }
  }

  async function handleDeleteBookmark(id: string) {
    try {
      const nextList = bookmarks.filter((b) => b.id !== id);
      await updateSettings({ ui_preferences: { code_drive_bookmarks: nextList } });
      toast.success('Bookmark removed');
    } catch (err) {
      toast.error('Could not remove bookmark', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleLogStudySession(e: React.FormEvent) {
    e.preventDefault();
    try {
      setLoggingSession(true);
      const course = courses.items.find((c) => c.id === linkedCourseId);
      const title = course
        ? `Code Practice: ${course.title}`
        : `Code Studio: ${workspaceName}`;
      await api.post('/api/learning/sessions', {
        title,
        course_id: linkedCourseId || null,
        session_date: new Date().toISOString().slice(0, 10),
        duration_minutes: Math.max(5, Math.min(480, Number(sessionMinutes) || 30)),
        notes: sessionNotes.trim() || `Practiced ${activeFile?.path || 'code'} in AYUOB OS Code Studio (${storageMode}).`,
        resource_url: activeDriveProject?.webViewLink || null,
      });
      setSessionModalOpen(false);
      setSessionNotes('');
      onSessionLogged?.();
      toast.success('Coding practice logged!', `${sessionMinutes} min added to your Learning streak.`);
    } catch (err) {
      toast.error('Could not log study session', err instanceof Error ? err.message : undefined);
    } finally {
      setLoggingSession(false);
    }
  }

  function handleEditorKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Ctrl/Cmd + S -> Save
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void handleSave(false);
      return;
    }
    // Ctrl/Cmd + Enter -> Run
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleRun();
      return;
    }
    // Tab -> 2-space indent
    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const val = ta.value;
      if (e.shiftKey) {
        const lineStart = val.lastIndexOf('\n', start - 1) + 1;
        if (val.slice(lineStart, lineStart + 2) === '  ') {
          const next = val.slice(0, lineStart) + val.slice(lineStart + 2);
          updateActiveContent(next);
          requestAnimationFrame(() => {
            ta.selectionStart = Math.max(lineStart, start - 2);
            ta.selectionEnd = Math.max(lineStart, end - 2);
          });
        }
      } else {
        const next = `${val.slice(0, start)}  ${val.slice(end)}`;
        updateActiveContent(next);
        requestAnimationFrame(() => {
          ta.selectionStart = start + 2;
          ta.selectionEnd = start + 2;
        });
      }
      return;
    }
    // Auto-indent on Enter
    if (e.key === 'Enter') {
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const val = ta.value;
      const lineStart = val.lastIndexOf('\n', start - 1) + 1;
      const currentLine = val.slice(lineStart, start);
      const indentMatch = currentLine.match(/^(\s*)/);
      const baseIndent = indentMatch ? indentMatch[1] : '';
      const extraIndent = /[:{\[]\s*$/.test(currentLine) ? '  ' : '';
      if (baseIndent || extraIndent) {
        e.preventDefault();
        const insertion = `\n${baseIndent}${extraIndent}`;
        const next = val.slice(0, start) + insertion + val.slice(ta.selectionEnd);
        updateActiveContent(next);
        requestAnimationFrame(() => {
          const caret = start + insertion.length;
          ta.selectionStart = caret;
          ta.selectionEnd = caret;
        });
      }
    }
  }

  return (
    <div className={`code-studio-shell ${fullPage ? 'is-fullpage' : ''} theme-${editorTheme}`}>
      {/* Top IDE Command Bar */}
      <div className="code-studio-topbar">
        <div className="d-flex align-items-center gap-2 min-w-0 flex-wrap">
          <button
            type="button"
            className="code-tool-btn"
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? 'Hide Explorer' : 'Show Explorer'}
          >
            <i className="bi bi-layout-sidebar" />
          </button>

          <span className="code-mode-badge">
            <i
              className={`bi ${
                storageMode === 'gdrive'
                  ? 'bi-google text-info'
                  : storageMode === 'local'
                    ? 'bi-folder2-open text-warning'
                    : 'bi-code-square'
              }`}
            />
            <span className="text-truncate" style={{ maxWidth: 165 }}>{workspaceName}</span>
            <span className="code-mode-tag">
              {storageMode === 'gdrive' ? 'Google Drive' : storageMode === 'local' ? 'VS Code Disk' : 'Sandbox'}
            </span>
          </span>

          <span className="code-zero-storage-pill d-none d-xl-inline-flex" title="Code files live on your Google Drive or local disk — 0 MB used in Supabase">
            <i className="bi bi-cloud-check-fill" />
            <span>0 MB Supabase Storage</span>
          </span>
        </div>

        <div className="d-flex align-items-center gap-1 gap-sm-2 flex-wrap">
          <select
            className="code-select d-none d-md-inline-block"
            aria-label="Link coding course"
            value={linkedCourseId}
            onChange={(e) => setLinkedCourseId(e.target.value)}
            title="Select a course you are practicing"
          >
            <option value="">Link Course (Optional)</option>
            {courses.items.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>

          <button
            type="button"
            className="code-run-btn"
            disabled={running || !activeFile}
            onClick={() => void handleRun()}
            title="Run code or update live preview (Ctrl+Enter)"
          >
            <i className={`bi ${running ? 'bi-hourglass-split' : 'bi-play-fill'}`} />
            <span>{running ? 'Running…' : 'Run'}</span>
          </button>

          <button
            type="button"
            className={`code-tool-btn ${hasUnsaved ? 'is-dirty' : ''}`}
            disabled={saving}
            onClick={() => void handleSave(storageMode !== 'sandbox')}
            title="Save file (Ctrl+S)"
          >
            <i className="bi bi-floppy-fill" />
            <span className="d-none d-sm-inline">{saving ? 'Saving…' : 'Save'}</span>
          </button>

          <button
            type="button"
            className="code-tool-btn"
            onClick={() => void handleOpenLocalFolder()}
            title="Open your local VS Code or Google Drive Desktop folder directly"
          >
            <i className="bi bi-folder-symlink-fill text-warning" />
            <span className="d-none d-lg-inline">Open Folder</span>
          </button>

          <button
            type="button"
            className={`code-tool-btn ${driveToken ? 'is-connected' : ''}`}
            onClick={() => {
              setConnectTab('drive');
              setConnectOpen(true);
            }}
            title="Connect Google Drive Cloud & VS Code projects"
          >
            <i className="bi bi-google text-info" />
            <span className="d-none d-lg-inline">{driveToken ? 'Drive Synced ✓' : 'Google Drive'}</span>
          </button>

          <button
            type="button"
            className="code-tool-btn d-none d-sm-inline-flex"
            onClick={() => handleLaunchVsCode()}
            title="Open workspace in VS Code desktop app"
          >
            <i className="bi bi-braces-asterisk text-primary" />
            <span className="d-none d-xl-inline">VS Code</span>
          </button>

          <button
            type="button"
            className="code-tool-btn"
            onClick={() => setSessionModalOpen(true)}
            title="Log this coding practice as a Learning Session"
          >
            <i className="bi bi-journal-check text-success" />
            <span className="d-none d-xl-inline">Log Practice</span>
          </button>

          {!fullPage && (
            <a
              href="/learning/code"
              className="code-tool-btn text-decoration-none"
              title="Open full-screen Code Studio"
            >
              <i className="bi bi-arrows-fullscreen" />
            </a>
          )}
        </div>
      </div>

      {/* Main 3-Pane IDE Body */}
      <div className="code-studio-body">
        {/* Left Explorer Sidebar */}
        {sidebarOpen && (
          <aside className="code-studio-sidebar">
            <div className="code-sidebar-section">
              <div className="code-sidebar-head">
                <span>FILES</span>
                <div className="d-flex gap-1">
                  {storageMode !== 'sandbox' && (
                    <button
                      type="button"
                      className="code-mini-icon-btn"
                      onClick={() => void handleRefreshWorkspace()}
                      title="Refresh files from disk / Google Drive"
                    >
                      <i className="bi bi-arrow-clockwise" />
                    </button>
                  )}
                  <button
                    type="button"
                    className="code-mini-icon-btn"
                    onClick={() => setNewFileOpen(true)}
                    title="New File"
                  >
                    <i className="bi bi-file-earmark-plus" />
                  </button>
                </div>
              </div>

              <div className="code-file-list">
                {files.map((f) => {
                  const active = f.path === activeFile?.path;
                  const meta = fileIconClass(f.path);
                  return (
                    <div
                      key={f.path}
                      className={`code-file-row ${active ? 'active' : ''}`}
                      onClick={() => openFile(f.path)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter') openFile(f.path); }}
                    >
                      <i className={`bi ${meta.icon}`} style={{ color: meta.color }} />
                      <span className="text-truncate flex-grow-1">{f.path}</span>
                      {f.dirty && <span className="code-dirty-dot" title="Unsaved changes" />}
                      <button
                        type="button"
                        className="code-file-del"
                        aria-label={`Delete ${f.path}`}
                        title="Delete file"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteFile(f.path);
                        }}
                      >
                        <i className="bi bi-x" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Starter Practice Templates */}
            <div className="code-sidebar-section">
              <div className="code-sidebar-head">
                <span>COURSE PRACTICE LABS</span>
              </div>
              <div className="d-flex flex-column gap-1 px-2 pb-2">
                {CODE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className="code-tpl-btn"
                    onClick={() => applyTemplate(tpl)}
                  >
                    <i className={`bi ${tpl.icon}`} style={{ color: tpl.color }} />
                    <span className="text-truncate flex-grow-1 text-start">{tpl.name}</span>
                    <span className="code-tpl-badge">{tpl.badge}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Linked VS Code / Google Drive Projects */}
            <div className="code-sidebar-section flex-grow-1">
              <div className="code-sidebar-head">
                <span>DRIVE &amp; VS CODE LINKS</span>
                <button
                  type="button"
                  className="code-mini-icon-btn"
                  onClick={() => {
                    setConnectTab('bookmark');
                    setConnectOpen(true);
                  }}
                  title="Link a VS Code / Google Drive project"
                >
                  <i className="bi bi-plus-lg" />
                </button>
              </div>

              <div className="px-2 pb-2 d-flex flex-column gap-1">
                {bookmarks.length === 0 ? (
                  <button
                    type="button"
                    className="code-empty-link-btn"
                    onClick={() => {
                      setConnectTab('drive');
                      setConnectOpen(true);
                    }}
                  >
                    <i className="bi bi-google me-1" />
                    Connect Drive or VS Code Project
                  </button>
                ) : (
                  bookmarks.map((bm) => (
                    <div key={bm.id} className="code-bookmark-card">
                      <div className="d-flex align-items-center justify-content-between gap-1">
                        <span className="fw-semibold text-truncate" style={{ fontSize: '0.74rem' }}>
                          <i className="bi bi-folder-fill text-warning me-1" />
                          {bm.name}
                        </span>
                        <button
                          type="button"
                          className="code-mini-icon-btn text-danger"
                          onClick={() => void handleDeleteBookmark(bm.id)}
                          title="Remove link"
                        >
                          <i className="bi bi-x" />
                        </button>
                      </div>
                      <div className="d-flex gap-1 mt-1">
                        {bm.drive_url && (
                          <a
                            href={bm.drive_url}
                            target="_blank"
                            rel="noreferrer"
                            className="code-bm-chip text-decoration-none"
                          >
                            <i className="bi bi-google" /> Drive
                          </a>
                        )}
                        {bm.vscode_path && (
                          <button
                            type="button"
                            className="code-bm-chip"
                            onClick={() => handleLaunchVsCode(bm.vscode_path)}
                          >
                            <i className="bi bi-code-slash" /> VS Code
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        )}

        {/* Center Editor Surface */}
        <div className="code-studio-editor-col">
          {/* Open Tabs Bar */}
          <div className="code-tabs-bar">
            {openTabs.map((path) => {
              const f = files.find((x) => x.path === path);
              if (!f) return null;
              const active = path === activeFile?.path;
              const meta = fileIconClass(path);
              return (
                <div
                  key={path}
                  className={`code-tab ${active ? 'active' : ''}`}
                  onClick={() => setActivePath(path)}
                  role="tab"
                  aria-selected={active}
                >
                  <i className={`bi ${meta.icon}`} style={{ color: meta.color }} />
                  <span>{path.split('/').pop()}</span>
                  {f.dirty && <span className="code-dirty-dot" />}
                  {openTabs.length > 1 && (
                    <button
                      type="button"
                      className="code-tab-close"
                      aria-label={`Close ${path}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(path);
                      }}
                    >
                      <i className="bi bi-x" />
                    </button>
                  )}
                </div>
              );
            })}

            <div className="ms-auto d-flex align-items-center gap-1 px-2">
              <button
                type="button"
                className="code-mini-icon-btn"
                onClick={() => setFontSize((s) => Math.max(11, s - 1))}
                title="Decrease font size"
              >
                A-
              </button>
              <button
                type="button"
                className="code-mini-icon-btn"
                onClick={() => setFontSize((s) => Math.min(20, s + 1))}
                title="Increase font size"
              >
                A+
              </button>
              <button
                type="button"
                className={`code-mini-icon-btn ${wordWrap ? 'active' : ''}`}
                onClick={() => setWordWrap((w) => !w)}
                title="Toggle word wrap"
              >
                <i className="bi bi-text-wrap" />
              </button>
              <button
                type="button"
                className="code-mini-icon-btn"
                onClick={() => {
                  if (!activeFile) return;
                  void navigator.clipboard.writeText(activeFile.content);
                  toast.success('Code copied');
                }}
                title="Copy file contents"
              >
                <i className="bi bi-clipboard" />
              </button>
              <button
                type="button"
                className="code-mini-icon-btn"
                onClick={() => activeFile && downloadTextFile(activeFile.path, activeFile.content)}
                title="Download this file"
              >
                <i className="bi bi-download" />
              </button>
              <select
                className="code-theme-select"
                aria-label="Editor theme"
                value={editorTheme}
                onChange={(e) => setEditorTheme(e.target.value as EditorTheme)}
              >
                <option value="dark">VS Dark+</option>
                <option value="midnight">Midnight</option>
                <option value="light">Light</option>
              </select>
            </div>
          </div>

          {/* Code Area (Line Gutter + Syntax Highlight Overlay + Editable Textarea) */}
          <div className="code-editor-stage" style={{ fontSize: `${fontSize}px` }}>
            <div className="code-gutter" ref={gutterRef} aria-hidden="true">
              {Array.from({ length: lineCount }, (_, idx) => (
                <div key={idx + 1} className="code-gutter-num">{idx + 1}</div>
              ))}
            </div>

            <div className="code-input-stack">
              <pre
                ref={highlightRef}
                className={`code-highlight-layer ${wordWrap ? 'is-wrap' : ''}`}
                aria-hidden="true"
              >
                <code dangerouslySetInnerHTML={{ __html: `${highlightedHtml}\n` }} />
              </pre>
              <textarea
                ref={textareaRef}
                className={`code-textarea-layer ${wordWrap ? 'is-wrap' : ''}`}
                value={activeFile?.content ?? ''}
                onChange={(e) => updateActiveContent(e.target.value)}
                onScroll={syncScroll}
                onKeyDown={handleEditorKeyDown}
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                aria-label={`Code editor for ${activeFile?.path || 'file'}`}
              />
            </div>
          </div>

          {/* Bottom Status Bar */}
          <div className="code-statusbar">
            <span>
              <i className="bi bi-code-slash me-1" />
              {activeLang.toUpperCase()} · {lineCount} lines
            </span>
            <span className="d-none d-sm-inline">Ctrl+Enter Run · Ctrl+S Save</span>
            <span>
              {storageMode === 'gdrive'
                ? 'Synced with Google Drive Cloud'
                : storageMode === 'local'
                  ? 'Synced with VS Code / Local Disk'
                  : 'In-Browser Practice Mode'}
            </span>
          </div>
        </div>

        {/* Right Split Console & Live Preview Pane */}
        <div className="code-studio-output-col">
          <div className="code-output-tabs">
            <button
              type="button"
              className={`code-output-tab ${outputTab === 'console' ? 'active' : ''}`}
              onClick={() => setOutputTab('console')}
            >
              <i className="bi bi-terminal-fill me-1" />Console
            </button>
            <button
              type="button"
              className={`code-output-tab ${outputTab === 'preview' ? 'active' : ''}`}
              onClick={() => {
                setPreviewDoc(buildHtmlPreviewDoc(files, activeFile?.path || ''));
                setOutputTab('preview');
              }}
            >
              <i className="bi bi-globe me-1" />Live Preview
            </button>

            <div className="ms-auto d-flex gap-1 pe-2">
              {outputTab === 'console' ? (
                <button
                  type="button"
                  className="code-mini-icon-btn"
                  onClick={() => setConsoleLogs([])}
                  title="Clear console"
                >
                  <i className="bi bi-trash3" />
                </button>
              ) : (
                <button
                  type="button"
                  className="code-mini-icon-btn"
                  onClick={() => {
                    setPreviewDoc(buildHtmlPreviewDoc(files, activeFile?.path || ''));
                    setPreviewKey((k) => k + 1);
                  }}
                  title="Reload preview"
                >
                  <i className="bi bi-arrow-clockwise" />
                </button>
              )}
            </div>
          </div>

          {outputTab === 'console' ? (
            <div className="code-console-pane">
              {consoleLogs.length === 0 ? (
                <div className="text-muted small p-3">Click <strong>Run</strong> (or press <code>Ctrl+Enter</code>) to see Python / JavaScript output here.</div>
              ) : (
                consoleLogs.map((entry) => (
                  <div key={entry.id} className={`code-console-line level-${entry.level}`}>
                    <span className="code-console-time">{entry.time}</span>
                    <pre className="code-console-text">{entry.text}</pre>
                  </div>
                ))
              )}
            </div>
          ) : (
            <iframe
              key={previewKey}
              title="AYUOB OS Code Studio Live Preview"
              sandbox="allow-scripts"
              srcDoc={previewDoc || buildHtmlPreviewDoc(files, activeFile?.path || '')}
              className="code-preview-frame"
            />
          )}
        </div>
      </div>

      {/* Modal: Connect Google Drive & VS Code (0 MB Supabase Storage) */}
      <Modal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        title="Connect Google Drive & VS Code (Zero Supabase Storage)"
        size="lg"
      >
        <div className="d-flex flex-wrap gap-2 mb-3">
          {([
            ['drive', 'Google Drive Cloud', 'bi-google'],
            ['vscode', 'VS Code + Drive Desktop', 'bi-folder-symlink-fill'],
            ['bookmark', 'Link Existing Project', 'bi-bookmark-plus-fill'],
          ] as [ConnectTab, string, string][]).map(([key, label, icon]) => (
            <button
              key={key}
              type="button"
              className={`btn btn-sm rounded-pill px-3 fw-semibold ${connectTab === key ? 'btn-accent' : 'btn-outline-secondary'}`}
              onClick={() => setConnectTab(key)}
            >
              <i className={`bi ${icon} me-1`} />{label}
            </button>
          ))}
        </div>

        {connectTab === 'drive' && (
          <div className="d-flex flex-column gap-3">
            <div className="rounded-3 p-3 small" style={{ background: 'var(--ayuob-soft)', border: '1px solid var(--ayuob-border)' }}>
              <div className="fw-bold mb-1">
                <i className="bi bi-cloud-check-fill text-success me-1" />
                Save all coding projects directly in your Google Drive (15 GB free)
              </div>
              <div className="text-muted-ayuob">
                Files are stored directly inside <strong>My Drive / AYUOB OS Code Projects</strong> using Google Drive API v3 — <strong>0 bytes</strong> used in Supabase.
              </div>
            </div>

            <div>
              <label className="form-label small fw-semibold" htmlFor="gdrive-client-id">
                Google OAuth 2.0 Web Client ID
              </label>
              <div className="d-flex flex-column flex-sm-row gap-2">
                <input
                  id="gdrive-client-id"
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="xxxxx.apps.googleusercontent.com"
                  value={clientIdInput}
                  onChange={(e) => setClientIdInput(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary-ayuob btn-sm px-3 flex-shrink-0 fw-semibold"
                  disabled={driveBusy || !clientIdInput.trim()}
                  onClick={() => void handleConnectGoogleDrive()}
                >
                  <i className="bi bi-google me-1" />
                  {driveBusy ? 'Connecting…' : driveToken ? 'Reconnect Drive' : 'Sign in with Google Drive'}
                </button>
              </div>
              <div className="form-text" style={{ fontSize: '0.72rem' }}>
                In Google Cloud Console → <strong>APIs &amp; Services → Enable Google Drive API</strong> → <strong>Credentials → OAuth 2.0 Client ID (Web)</strong>, add Authorized JavaScript Origin:{' '}
                <code>{typeof window !== 'undefined' ? window.location.origin : 'https://ayuobos.jsomtech.com'}</code>
              </div>
            </div>

            {driveToken && driveRoot && (
              <div className="border-top border-ayuob pt-3 d-flex flex-column gap-3">
                <form onSubmit={(e) => void handleCreateDriveProject(e)} className="d-flex flex-column flex-sm-row gap-2">
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="New Google Drive project name (saves current editor files)"
                    value={newDriveProjectName}
                    onChange={(e) => setNewDriveProjectName(e.target.value)}
                  />
                  <button type="submit" className="btn btn-accent btn-sm px-3 fw-semibold flex-shrink-0" disabled={driveBusy}>
                    <i className="bi bi-cloud-arrow-up-fill me-1" />Save Current Code to Drive
                  </button>
                </form>

                <div>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="small fw-bold">Your Google Drive Code Projects ({driveProjects.length})</span>
                    {driveRoot.webViewLink && (
                      <a href={driveRoot.webViewLink} target="_blank" rel="noreferrer" className="small text-decoration-none">
                        Open Folder in Google Drive <i className="bi bi-box-arrow-up-right" />
                      </a>
                    )}
                  </div>
                  {driveProjects.length === 0 ? (
                    <div className="small text-muted-ayuob">No projects yet in <code>AYUOB OS Code Projects</code>. Create one above!</div>
                  ) : (
                    <div className="d-flex flex-column gap-2" style={{ maxHeight: 220, overflowY: 'auto' }}>
                      {driveProjects.map((proj) => (
                        <div key={proj.id} className="d-flex align-items-center justify-content-between gap-2 p-2 rounded-3 border border-ayuob">
                          <div className="min-w-0">
                            <div className="fw-semibold small text-truncate">
                              <i className="bi bi-folder-fill text-warning me-2" />
                              {proj.name}
                            </div>
                            {proj.modifiedTime && (
                              <div className="text-muted-ayuob" style={{ fontSize: '0.7rem' }}>
                                Updated {new Date(proj.modifiedTime).toLocaleString()}
                              </div>
                            )}
                          </div>
                          <div className="d-flex gap-1 flex-shrink-0">
                            <button
                              type="button"
                              className="btn btn-sm btn-accent rounded-pill px-3 fw-semibold"
                              disabled={driveBusy}
                              onClick={() => void handleOpenDriveProject(proj)}
                            >
                              Open
                            </button>
                            {proj.webViewLink && (
                              <a
                                href={proj.webViewLink}
                                target="_blank"
                                rel="noreferrer"
                                className="btn btn-sm btn-outline-secondary rounded-pill"
                                title="View in Google Drive"
                              >
                                <i className="bi bi-box-arrow-up-right" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {connectTab === 'vscode' && (
          <div className="d-flex flex-column gap-3">
            <div className="rounded-3 p-3 small" style={{ background: 'var(--ayuob-soft)', border: '1px solid var(--ayuob-border)' }}>
              <div className="fw-bold mb-1">
                <i className="bi bi-lightning-charge-fill text-warning me-1" />
                Fastest VS Code + Google Drive Workflow (Zero OAuth Setup)
              </div>
              <ol className="mb-0 ps-3 text-muted-ayuob d-flex flex-column gap-1">
                <li>Keep your VS Code projects inside your <strong>Google Drive for Desktop</strong> folder (e.g. <code>G:\My Drive\AYUOB-Projects</code>).</li>
                <li>Click <strong>Open Local / VS Code Folder</strong> below and pick that project folder.</li>
                <li>Every save in AYUOB OS writes directly to disk — <strong>VS Code sees it instantly</strong> and <strong>Google Drive syncs it to the cloud automatically</strong>!</li>
              </ol>
            </div>

            <div className="d-flex flex-wrap gap-2 align-items-center">
              <button
                type="button"
                className="btn btn-accent btn-sm rounded-3 px-3 fw-semibold"
                onClick={() => void handleOpenLocalFolder()}
              >
                <i className="bi bi-folder-symlink-fill me-1" />
                Open Local / VS Code Folder Now
              </button>
              {!isLocalFolderApiSupported() && (
                <span className="small text-warning">
                  Note: Direct folder picker works in Chrome, Edge &amp; Brave on desktop. Use Google Drive Cloud tab on mobile/Safari.
                </span>
              )}
            </div>

            <div className="border-top border-ayuob pt-3">
              <label className="form-label small fw-semibold" htmlFor="vscode-root-path">
                Default VS Code / Google Drive Folder Path (for 1-click &ldquo;Open in VS Code&rdquo;)
              </label>
              <div className="d-flex flex-column flex-sm-row gap-2">
                <input
                  id="vscode-root-path"
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Example: G:\My Drive\AYUOB-Projects  or  D:\Projects"
                  value={vsCodeRootInput}
                  onChange={(e) => setVsCodeRootInput(e.target.value)}
                />
                <button type="button" className="btn btn-primary-ayuob btn-sm px-3" onClick={() => void handleSaveVsCodeRoot()}>
                  Save Path
                </button>
                <button type="button" className="btn btn-outline-primary btn-sm px-3" onClick={() => handleLaunchVsCode(vsCodeRootInput)}>
                  Launch VS Code
                </button>
              </div>
            </div>
          </div>
        )}

        {connectTab === 'bookmark' && (
          <form onSubmit={(e) => void handleSaveBookmark(e)} className="d-flex flex-column gap-3">
            <div className="small text-muted-ayuob">
              Save a lightweight bookmark to any VS Code project stored in your Google Drive — links straight to your AYUOB OS Projects &amp; Courses with zero file storage.
            </div>
            <div>
              <label className="form-label small fw-semibold" htmlFor="bm-name">Project Name *</label>
              <input
                id="bm-name"
                type="text"
                required
                className="form-control form-control-sm"
                placeholder="e.g. Python ML Bootcamp Repo"
                value={bmName}
                onChange={(e) => setBmName(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label small fw-semibold" htmlFor="bm-drive">Google Drive Folder Link</label>
              <input
                id="bm-drive"
                type="url"
                className="form-control form-control-sm"
                placeholder="https://drive.google.com/drive/folders/..."
                value={bmDriveUrl}
                onChange={(e) => setBmDriveUrl(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label small fw-semibold" htmlFor="bm-vscode">Local VS Code Path (Optional)</label>
              <input
                id="bm-vscode"
                type="text"
                className="form-control form-control-sm"
                placeholder="G:\My Drive\AYUOB-Projects\ml-bootcamp"
                value={bmVsCodePath}
                onChange={(e) => setBmVsCodePath(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label small fw-semibold" htmlFor="bm-project">Link to AYUOB OS Project (Optional)</label>
              <select
                id="bm-project"
                className="form-select form-select-sm"
                value={bmProjectId}
                onChange={(e) => setBmProjectId(e.target.value)}
              >
                <option value="">No project linked</option>
                {projects.items.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setConnectOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-accent btn-sm px-3 fw-semibold" disabled={bmSaving || !bmName.trim()}>
                {bmSaving ? 'Saving…' : 'Save Project Link'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: New File */}
      <Modal open={newFileOpen} onClose={() => setNewFileOpen(false)} title="Create New File" size="sm">
        <form onSubmit={(e) => void handleCreateFile(e)} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold" htmlFor="new-code-file">File Name</label>
            <input
              id="new-code-file"
              type="text"
              required
              autoFocus
              className="form-control form-control-sm"
              placeholder="e.g. app.py, utils.js, index.html, query.sql"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
            />
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setNewFileOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-accent btn-sm px-3 fw-semibold">Create</button>
          </div>
        </form>
      </Modal>

      {/* Modal: Log Practice Session */}
      <Modal open={sessionModalOpen} onClose={() => setSessionModalOpen(false)} title="Log Coding Practice Session" size="sm">
        <form onSubmit={(e) => void handleLogStudySession(e)} className="d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold" htmlFor="practice-course">Course (Optional)</label>
            <select
              id="practice-course"
              className="form-select form-select-sm"
              value={linkedCourseId}
              onChange={(e) => setLinkedCourseId(e.target.value)}
            >
              <option value="">General Coding Practice</option>
              {courses.items.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label small fw-semibold" htmlFor="practice-mins">Duration (Minutes)</label>
            <input
              id="practice-mins"
              type="number"
              min={5}
              max={480}
              className="form-control form-control-sm"
              value={sessionMinutes}
              onChange={(e) => setSessionMinutes(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="form-label small fw-semibold" htmlFor="practice-notes">What did you build or practice?</label>
            <textarea
              id="practice-notes"
              rows={3}
              className="form-control form-control-sm"
              placeholder="Solved binary search exercises in Python and saved to Google Drive..."
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
            />
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setSessionModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-accent btn-sm px-3 fw-semibold" disabled={loggingSession}>
              {loggingSession ? 'Logging…' : 'Log Session ✓'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
