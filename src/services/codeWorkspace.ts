// Zero-Supabase-Storage Code Workspace Engine for AYUOB OS (Tech Track Only)
// Supports:
//   1. Local VS Code / Google Drive Desktop synced folders (File System Access API)
//   2. Direct Google Drive Cloud Sync (Google Drive REST API v3 + Google Identity Services)
//   3. In-browser sandboxed JavaScript, live HTML/CSS/JS preview & real Python (Pyodide)

export type CodeLanguage = 'python' | 'javascript' | 'typescript' | 'html' | 'css' | 'json' | 'sql' | 'markdown' | 'plaintext';

export interface WorkspaceFile {
  path: string;
  content: string;
  dirty?: boolean;
  driveFileId?: string;
}

export interface ConsoleEntry {
  id: string;
  level: 'log' | 'info' | 'warn' | 'error' | 'system';
  text: string;
  time: string;
}

export interface CodeTemplate {
  id: string;
  name: string;
  badge: string;
  icon: string;
  color: string;
  description: string;
  files: WorkspaceFile[];
}

export interface DriveProjectFolder {
  id: string;
  name: string;
  webViewLink?: string;
  modifiedTime?: string;
}

export interface LocalFolderSession {
  name: string;
  handle: FileSystemDirectoryHandle;
  files: WorkspaceFile[];
}

export const CODE_TEMPLATES: CodeTemplate[] = [
  {
    id: 'python',
    name: 'Python Practice',
    badge: 'Python 3',
    icon: 'bi-filetype-py',
    color: '#3b82f6',
    description: 'Run real Python right in your browser (algorithms, data science, scripts).',
    files: [
      {
        path: 'main.py',
        content: `# AYUOB OS — Python Course Practice\n# Press Ctrl+Enter or click Run to execute real Python!\n\ndef fibonacci(n: int) -> list[int]:\n    seq = [0, 1]\n    while len(seq) < n:\n        seq.append(seq[-1] + seq[-2])\n    return seq[:n]\n\nnums = fibonacci(10)\nprint("First 10 Fibonacci numbers:", nums)\nprint("Sum:", sum(nums))\n\nscores = [88, 92, 79, 95, 91]\navg = sum(scores) / len(scores)\nprint(f"Average course score: {avg:.2f}%")\n`,
      },
      {
        path: 'notes.md',
        content: `# Python Practice Notes\n\n- Practice functions, lists, dictionaries, and comprehensions.\n- Save directly to your **Google Drive** or **VS Code** folder (0 MB used in Supabase).\n`,
      },
    ],
  },
  {
    id: 'javascript',
    name: 'JavaScript Lab',
    badge: 'ES2024',
    icon: 'bi-filetype-js',
    color: '#f59e0b',
    description: 'Practice modern JS, async logic, arrays, and interview problems.',
    files: [
      {
        path: 'index.js',
        content: `// AYUOB OS — JavaScript Course Lab\n// Press Ctrl+Enter or click Run to execute!\n\nconst courses = [\n  { title: 'Algorithms & Data Structures', hours: 18, completed: true },\n  { title: 'Full-Stack TypeScript', hours: 24, completed: true },\n  { title: 'Machine Learning Foundations', hours: 32, completed: false },\n];\n\nconst totalHours = courses.reduce((sum, c) => sum + c.hours, 0);\nconst done = courses.filter((c) => c.completed);\n\nconsole.log('Total study hours:', totalHours);\nconsole.log('Completed courses:', done.map((c) => c.title).join(', '));\n`,
      },
    ],
  },
  {
    id: 'web',
    name: 'HTML / CSS / JS App',
    badge: 'Live Preview',
    icon: 'bi-window-sidebar',
    color: '#10b981',
    description: 'Build interactive web UIs with instant split-pane preview.',
    files: [
      {
        path: 'index.html',
        content: `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <title>AYUOB OS Web Lab</title>\n    <link rel="stylesheet" href="style.css" />\n  </head>\n  <body>\n    <main class="card">\n      <span class="pill">AYUOB OS · Code Studio</span>\n      <h1>Interactive Web Lab</h1>\n      <p>Edit HTML, CSS, and JS and watch the live preview update instantly.</p>\n      <button id="counter-btn">Clicked <span id="count">0</span> times</button>\n    </main>\n    <script src="script.js"></script>\n  </body>\n</html>\n`,
      },
      {
        path: 'style.css',
        content: `body {\n  margin: 0;\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  font-family: Inter, system-ui, sans-serif;\n  background: linear-gradient(135deg, #061529, #0f2f5f);\n  color: #f8fafc;\n}\n.card {\n  max-width: 380px;\n  padding: 28px;\n  border-radius: 20px;\n  background: rgba(255, 255, 255, 0.08);\n  border: 1px solid rgba(151, 248, 39, 0.35);\n  text-align: center;\n}\n.pill {\n  display: inline-block;\n  padding: 4px 12px;\n  border-radius: 999px;\n  background: rgba(151, 248, 39, 0.2);\n  color: #97f827;\n  font-size: 12px;\n  font-weight: 700;\n}\nbutton {\n  margin-top: 14px;\n  padding: 10px 22px;\n  border: 0;\n  border-radius: 999px;\n  background: #97f827;\n  color: #08172b;\n  font-weight: 800;\n  cursor: pointer;\n}\n`,
      },
      {
        path: 'script.js',
        content: `let clicks = 0;\nconst btn = document.getElementById('counter-btn');\nconst countEl = document.getElementById('count');\n\nbtn?.addEventListener('click', () => {\n  clicks += 1;\n  if (countEl) countEl.textContent = String(clicks);\n  console.log('Button clicked:', clicks);\n});\n`,
      },
    ],
  },
  {
    id: 'sql',
    name: 'SQL & Data Practice',
    badge: 'PostgreSQL',
    icon: 'bi-database-fill',
    color: '#8b5cf6',
    description: 'Draft SQL queries, schemas, and joins for database courses.',
    files: [
      {
        path: 'query.sql',
        content: `-- AYUOB OS — SQL Practice Sheet\nSELECT\n  p.category,\n  COUNT(*) AS total_projects,\n  ROUND(AVG(p.progress), 1) AS avg_progress\nFROM projects p\nWHERE p.status != 'Archived'\nGROUP BY p.category\nORDER BY avg_progress DESC;\n`,
      },
    ],
  },
];

export function detectLanguage(filePath: string): CodeLanguage {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.jsx') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) return 'javascript';
  if (lower.endsWith('.html') || lower.endsWith('.htm') || lower.endsWith('.astro') || lower.endsWith('.xml') || lower.endsWith('.svg')) return 'html';
  if (lower.endsWith('.css') || lower.endsWith('.scss')) return 'css';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.md') || lower.endsWith('.mdx')) return 'markdown';
  return 'plaintext';
}

export function fileIconClass(filePath: string): { icon: string; color: string } {
  const lang = detectLanguage(filePath);
  switch (lang) {
    case 'python': return { icon: 'bi-filetype-py', color: '#60a5fa' };
    case 'javascript': return { icon: 'bi-filetype-js', color: '#facc15' };
    case 'typescript': return { icon: 'bi-filetype-tsx', color: '#38bdf8' };
    case 'html': return { icon: 'bi-filetype-html', color: '#fb923c' };
    case 'css': return { icon: 'bi-filetype-css', color: '#a78bfa' };
    case 'json': return { icon: 'bi-filetype-json', color: '#4ade80' };
    case 'sql': return { icon: 'bi-filetype-sql', color: '#c084fc' };
    case 'markdown': return { icon: 'bi-filetype-md', color: '#94a3b8' };
    default: return { icon: 'bi-file-earmark-code', color: '#94a3b8' };
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const PY_KEYWORDS = /\b(def|class|return|if|elif|else|for|while|in|not|and|or|import|from|as|try|except|finally|with|yield|lambda|pass|break|continue|True|False|None|async|await|raise|global|nonlocal)\b/g;
const JS_KEYWORDS = /\b(const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|default|import|export|from|as|class|extends|new|this|super|try|catch|finally|throw|async|await|typeof|instanceof|in|of|true|false|null|undefined|interface|type|enum|implements|public|private|readonly)\b/g;
const SQL_KEYWORDS = /\b(SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|ON|GROUP|BY|ORDER|ASC|DESC|LIMIT|OFFSET|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|ALTER|DROP|AS|AND|OR|NOT|NULL|IS|IN|DISTINCT|HAVING|CASE|WHEN|THEN|ELSE|END|COUNT|SUM|AVG|MIN|MAX|ROUND)\b/gi;

/** Lightweight XSS-safe syntax highlighter for the code editor overlay. */
export function highlightCodeHtml(code: string, lang: CodeLanguage): string {
  if (!code) return '&nbsp;';

  // Protect strings & comments first via placeholders so keyword regex never corrupts spans
  const tokens: string[] = [];
  const stash = (cls: string, raw: string) => {
    const idx = tokens.length;
    tokens.push(`<span class="tok-${cls}">${escapeHtml(raw)}</span>`);
    return `\u0001${idx}\u0002`;
  };

  let src = code;

  if (lang === 'python') {
    src = src.replace(/(#[^\n]*|"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/g, (m) =>
      m.startsWith('#') ? stash('comment', m) : stash('string', m),
    );
  } else if (lang === 'javascript' || lang === 'typescript') {
    src = src.replace(/(\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/g, (m) =>
      m.startsWith('//') || m.startsWith('/*') ? stash('comment', m) : stash('string', m),
    );
  } else if (lang === 'sql') {
    src = src.replace(/(--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*')/g, (m) =>
      m.startsWith('--') || m.startsWith('/*') ? stash('comment', m) : stash('string', m),
    );
  } else if (lang === 'css') {
    src = src.replace(/(\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/g, (m) =>
      m.startsWith('/*') ? stash('comment', m) : stash('string', m),
    );
  } else if (lang === 'json') {
    src = src.replace(/("(?:\\.|[^"\\\n])*")(\s*:)?/g, (_m, str: string, colon?: string) =>
      colon ? `${stash('prop', str)}:` : stash('string', str),
    );
  } else if (lang === 'html') {
    src = src.replace(/(<!--[\s\S]*?-->|<\/?[a-zA-Z0-9-]+|\s[a-zA-Z0-9-]+=|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/g, (m) => {
      if (m.startsWith('<!--')) return stash('comment', m);
      if (m.startsWith('<')) return stash('tag', m);
      if (m.endsWith('=')) return stash('prop', m);
      return stash('string', m);
    });
  }

  let escaped = escapeHtml(src);

  if (lang === 'python') {
    escaped = escaped
      .replace(PY_KEYWORDS, '<span class="tok-kw">$1</span>')
      .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');
  } else if (lang === 'javascript' || lang === 'typescript') {
    escaped = escaped
      .replace(JS_KEYWORDS, '<span class="tok-kw">$1</span>')
      .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');
  } else if (lang === 'sql') {
    escaped = escaped
      .replace(SQL_KEYWORDS, '<span class="tok-kw">$1</span>')
      .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');
  } else if (lang === 'css') {
    escaped = escaped
      .replace(/([a-z-]+)(\s*:)/gi, '<span class="tok-prop">$1</span>$2')
      .replace(/(#[0-9a-fA-F]{3,8}|\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%|s|ms)?\b)/g, '<span class="tok-num">$1</span>');
  } else if (lang === 'json') {
    escaped = escaped
      .replace(/\b(true|false|null)\b/g, '<span class="tok-kw">$1</span>')
      .replace(/\b(-?\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');
  } else if (lang === 'markdown') {
    escaped = escaped.replace(/^(#{1,6}\s+.*)$/gm, '<span class="tok-kw">$1</span>');
  }

  // Restore protected string/comment spans
  return escaped.replace(/\u0001(\d+)\u0002/g, (_m, idx) => tokens[Number(idx)] ?? '');
}

// ---------------------------------------------------------------------------
// 1. Local VS Code / Google Drive Desktop Folder Sync (File System Access API)
// ---------------------------------------------------------------------------

const IGNORED_DIRS = new Set([
  'node_modules', '.git', '.astro', '.vercel', '.next', 'dist', 'build',
  '__pycache__', '.venv', 'venv', '.idea', '.vscode-test', 'coverage',
]);

const TEXT_EXTENSIONS = new Set([
  '.py', '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.html', '.htm', '.css',
  '.scss', '.json', '.sql', '.md', '.mdx', '.txt', '.yml', '.yaml', '.env',
  '.sh', '.bash', '.astro', '.vue', '.svelte', '.xml', '.svg', '.csv', '.toml',
  '.java', '.c', '.cpp', '.h', '.cs', '.go', '.rs', '.php', '.rb', '.dart',
]);

export function isLocalFolderApiSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

function isEditableTextFile(name: string): boolean {
  const lower = name.toLowerCase();
  if (['dockerfile', 'makefile', 'readme', '.gitignore', '.env.example'].includes(lower)) return true;
  const dot = lower.lastIndexOf('.');
  return dot !== -1 && TEXT_EXTENSIONS.has(lower.slice(dot));
}

async function scanDirectoryRecursive(
  dir: FileSystemDirectoryHandle,
  prefix: string,
  out: WorkspaceFile[],
  maxFiles = 200,
): Promise<void> {
  if (out.length >= maxFiles) return;
  const iter = (dir as unknown as { entries: () => AsyncIterable<[string, FileSystemHandle]> }).entries();
  for await (const [name, handle] of iter) {
    if (out.length >= maxFiles) break;
    if (handle.kind === 'directory') {
      if (IGNORED_DIRS.has(name) || name.startsWith('.')) continue;
      await scanDirectoryRecursive(handle as FileSystemDirectoryHandle, prefix ? `${prefix}/${name}` : name, out, maxFiles);
    } else if (handle.kind === 'file') {
      if (!isEditableTextFile(name)) continue;
      try {
        const file = await (handle as FileSystemFileHandle).getFile();
        if (file.size > 400_000) continue; // Skip very large files
        const content = await file.text();
        out.push({ path: prefix ? `${prefix}/${name}` : name, content, dirty: false });
      } catch {
        // Skip unreadable file
      }
    }
  }
}

export async function openLocalWorkspaceFolder(): Promise<LocalFolderSession> {
  if (!isLocalFolderApiSupported()) {
    throw new Error('Local Folder Sync requires Chrome, Edge, or Brave on desktop. On mobile/Safari, use Google Drive Cloud Sync or Download Files.');
  }
  const picker = (window as unknown as { showDirectoryPicker: (opts?: Record<string, unknown>) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
  const handle = await picker({ mode: 'readwrite' });
  const files: WorkspaceFile[] = [];
  await scanDirectoryRecursive(handle, '', files, 200);
  files.sort((a, b) => a.path.localeCompare(b.path));
  return { name: handle.name, handle, files };
}

export async function refreshLocalWorkspaceFolder(handle: FileSystemDirectoryHandle): Promise<WorkspaceFile[]> {
  const files: WorkspaceFile[] = [];
  await scanDirectoryRecursive(handle, '', files, 200);
  files.sort((a, b) => a.path.localeCompare(b.path));
  return files;
}

export async function writeLocalWorkspaceFile(
  rootHandle: FileSystemDirectoryHandle,
  relativePath: string,
  content: string,
): Promise<void> {
  const parts = relativePath.replace(/^\/+/, '').split('/').filter(Boolean);
  if (parts.length === 0) throw new Error('Invalid file path');
  let dir = rootHandle;
  for (let i = 0; i < parts.length - 1; i += 1) {
    dir = await dir.getDirectoryHandle(parts[i], { create: true });
  }
  const fileHandle = await dir.getFileHandle(parts[parts.length - 1], { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

export async function deleteLocalWorkspaceFile(
  rootHandle: FileSystemDirectoryHandle,
  relativePath: string,
): Promise<void> {
  const parts = relativePath.replace(/^\/+/, '').split('/').filter(Boolean);
  if (parts.length === 0) return;
  let dir = rootHandle;
  for (let i = 0; i < parts.length - 1; i += 1) {
    dir = await dir.getDirectoryHandle(parts[i]);
  }
  await dir.removeEntry(parts[parts.length - 1]);
}

export function buildVsCodeUri(localPath: string): string {
  const clean = localPath.trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean) return 'vscode://';
  return `vscode://file/${encodeURI(clean)}`;
}

// ---------------------------------------------------------------------------
// 2. Direct Google Drive Cloud Sync (Google Drive REST API v3 — 0 bytes in Supabase)
// ---------------------------------------------------------------------------

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DRIVE_ROOT_NAME = 'AYUOB OS Code Projects';

let gsiLoadedPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Browser required'));
  const w = window as Window & { google?: { accounts?: { oauth2?: unknown } } };
  if (w.google?.accounts?.oauth2) return Promise.resolve();
  if (gsiLoadedPromise) return gsiLoadedPromise;

  gsiLoadedPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoadedPromise = null;
      reject(new Error('Could not load Google Sign-In script. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });
  return gsiLoadedPromise;
}

export function getDefaultGoogleDriveClientId(): string {
  if (typeof window === 'undefined') return '';
  return (window.__AYUOB_PUBLIC_CONFIG__?.googleDriveClientId || '').trim();
}

export async function authorizeGoogleDrive(clientId: string): Promise<string> {
  const cleanId = clientId.trim();
  if (!cleanId) {
    throw new Error('Enter your Google OAuth Web Client ID first to sign in to Google Drive.');
  }
  await loadGoogleIdentityScript();
  const w = window as Window & {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string; error_description?: string }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
        };
      };
    };
  };

  if (!w.google?.accounts?.oauth2) {
    throw new Error('Google OAuth client failed to initialize.');
  }

  return new Promise<string>((resolve, reject) => {
    const tokenClient = w.google!.accounts!.oauth2!.initTokenClient({
      client_id: cleanId,
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Google Drive sign-in cancelled.'));
          return;
        }
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || 'Google Sign-In popup could not open.'));
      },
    });
    tokenClient.requestAccessToken({ prompt: '' });
  });
}

async function driveFetchJson<T>(accessToken: string, url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Google Drive error (${res.status}): ${detail.slice(0, 180)}`);
  }
  return (await res.json()) as T;
}

export async function ensureDriveRootFolder(accessToken: string): Promise<DriveProjectFolder> {
  const q = encodeURIComponent(
    `name='${DRIVE_ROOT_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
  );
  const found = await driveFetchJson<{ files: DriveProjectFolder[] }>(
    accessToken,
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink,modifiedTime)&pageSize=5`,
  );
  if (found.files && found.files.length > 0) return found.files[0];

  return driveFetchJson<DriveProjectFolder>(
    accessToken,
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink,modifiedTime',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: DRIVE_ROOT_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    },
  );
}

export async function listDriveProjects(accessToken: string, rootFolderId: string): Promise<DriveProjectFolder[]> {
  const q = encodeURIComponent(
    `'${rootFolderId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
  );
  const res = await driveFetchJson<{ files: DriveProjectFolder[] }>(
    accessToken,
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&fields=files(id,name,webViewLink,modifiedTime)&pageSize=100`,
  );
  return res.files ?? [];
}

export async function createDriveProjectFolder(
  accessToken: string,
  rootFolderId: string,
  name: string,
): Promise<DriveProjectFolder> {
  const cleanName = name.trim().slice(0, 120) || 'Untitled Project';
  return driveFetchJson<DriveProjectFolder>(
    accessToken,
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink,modifiedTime',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cleanName,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [rootFolderId],
      }),
    },
  );
}

export async function listAndReadDriveProjectFiles(
  accessToken: string,
  folderId: string,
): Promise<WorkspaceFile[]> {
  const q = encodeURIComponent(
    `'${folderId}' in parents and mimeType!='application/vnd.google-apps.folder' and trashed=false`,
  );
  const res = await driveFetchJson<{ files: Array<{ id: string; name: string; size?: string }> }>(
    accessToken,
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=name&fields=files(id,name,size)&pageSize=100`,
  );
  const items = (res.files ?? []).filter((f) => Number(f.size ?? 0) < 400_000);
  const loaded = await Promise.all(
    items.map(async (f): Promise<WorkspaceFile | null> => {
      try {
        const resp = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(f.id)}?alt=media`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!resp.ok) return null;
        const content = await resp.text();
        return { path: f.name, content, dirty: false, driveFileId: f.id };
      } catch {
        return null;
      }
    }),
  );
  return loaded.filter((x): x is WorkspaceFile => Boolean(x));
}

export async function saveDriveFile(
  accessToken: string,
  folderId: string,
  fileName: string,
  content: string,
  existingFileId?: string,
): Promise<{ id: string; name: string }> {
  const cleanName = fileName.trim().replace(/^\/+/, '');
  if (existingFileId) {
    const res = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=media&fields=id,name`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'text/plain; charset=utf-8',
        },
        body: content,
      },
    );
    if (!res.ok) throw new Error(`Could not update ${cleanName} in Google Drive (${res.status})`);
    return (await res.json()) as { id: string; name: string };
  }

  const boundary = `ayuob_drive_${Date.now()}`;
  const metadata = JSON.stringify({
    name: cleanName,
    parents: [folderId],
    mimeType: 'text/plain',
  });
  const multipart = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    '',
    content,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipart,
    },
  );
  if (!res.ok) throw new Error(`Could not create ${cleanName} in Google Drive (${res.status})`);
  return (await res.json()) as { id: string; name: string };
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Could not delete file from Google Drive (${res.status})`);
  }
}

// ---------------------------------------------------------------------------
// 3. Safe In-Browser Code Runners (Sandboxed JavaScript, HTML Preview & Python Pyodide)
// ---------------------------------------------------------------------------

export function runJavaScriptSandboxed(code: string, timeoutMs = 5000): Promise<{ logs: Array<{ level: ConsoleEntry['level']; text: string }>; durationMs: number }> {
  return new Promise((resolve) => {
    const started = performance.now();
    const logs: Array<{ level: ConsoleEntry['level']; text: string }> = [];
    const runId = `ayuob_run_${Date.now()}_${Math.random().toString(36).slice(2)}`;

    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.display = 'none';

    let settled = false;
    const cleanup = () => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMsg);
      window.clearTimeout(timer);
      iframe.remove();
      resolve({ logs, durationMs: Math.round(performance.now() - started) });
    };

    const onMsg = (ev: MessageEvent) => {
      if (!ev.data || ev.data.runId !== runId) return;
      if (ev.data.kind === 'log') {
        logs.push({ level: ev.data.level || 'log', text: String(ev.data.text ?? '') });
      } else if (ev.data.kind === 'done') {
        cleanup();
      }
    };

    const timer = window.setTimeout(() => {
      logs.push({ level: 'error', text: `Execution timed out after ${timeoutMs / 1000}s (check for infinite loops).` });
      cleanup();
    }, timeoutMs);

    window.addEventListener('message', onMsg);

    const safePayload = JSON.stringify(code).replace(/<\/script>/gi, '<\\/script>');
    iframe.srcdoc = `<!doctype html><html><body><script>
      (async function() {
        const runId = ${JSON.stringify(runId)};
        const fmt = (v) => {
          if (typeof v === 'string') return v;
          try { return JSON.stringify(v, null, 2); } catch { return String(v); }
        };
        const emit = (level, args) => parent.postMessage({ runId, kind: 'log', level, text: args.map(fmt).join(' ') }, '*');
        console.log = (...a) => emit('log', a);
        console.info = (...a) => emit('info', a);
        console.warn = (...a) => emit('warn', a);
        console.error = (...a) => emit('error', a);
        try {
          const fn = new Function('return (async () => { ' + ${safePayload} + '\\n})();');
          const res = await fn();
          if (res !== undefined) emit('info', ['↳', res]);
        } catch (err) {
          emit('error', [err && err.stack ? err.stack : String(err)]);
        } finally {
          parent.postMessage({ runId, kind: 'done' }, '*');
        }
      })();
    </script></body></html>`;

    document.body.appendChild(iframe);
  });
}

let pyodidePromise: Promise<{
  runPythonAsync: (code: string) => Promise<unknown>;
  setStdout: (opts: { batched: (msg: string) => void }) => void;
  setStderr: (opts: { batched: (msg: string) => void }) => void;
}> | null = null;

async function ensurePyodide() {
  if (pyodidePromise) return pyodidePromise;
  pyodidePromise = new Promise((resolve, reject) => {
    const w = window as Window & {
      loadPyodide?: (opts: { indexURL: string }) => Promise<{
        runPythonAsync: (code: string) => Promise<unknown>;
        setStdout: (opts: { batched: (msg: string) => void }) => void;
        setStderr: (opts: { batched: (msg: string) => void }) => void;
      }>;
    };
    const init = () => {
      if (!w.loadPyodide) {
        pyodidePromise = null;
        reject(new Error('Pyodide failed to initialize.'));
        return;
      }
      w.loadPyodide({ indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/' })
        .then(resolve)
        .catch((err) => {
          pyodidePromise = null;
          reject(err);
        });
    };

    if (w.loadPyodide) {
      init();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js';
    script.async = true;
    script.onload = init;
    script.onerror = () => {
      pyodidePromise = null;
      reject(new Error('Could not load Python runtime (Pyodide). Check your internet connection.'));
    };
    document.head.appendChild(script);
  });
  return pyodidePromise;
}

export async function runPythonInBrowser(code: string): Promise<{ logs: Array<{ level: ConsoleEntry['level']; text: string }>; durationMs: number }> {
  const started = performance.now();
  const logs: Array<{ level: ConsoleEntry['level']; text: string }> = [];
  const pyodide = await ensurePyodide();

  pyodide.setStdout({ batched: (msg) => logs.push({ level: 'log', text: msg }) });
  pyodide.setStderr({ batched: (msg) => logs.push({ level: 'error', text: msg }) });

  try {
    const result = await pyodide.runPythonAsync(code);
    if (result !== undefined && result !== null) {
      logs.push({ level: 'info', text: `↳ ${String(result)}` });
    }
  } catch (err) {
    logs.push({ level: 'error', text: err instanceof Error ? err.message : String(err) });
  }

  return { logs, durationMs: Math.round(performance.now() - started) };
}

/** Builds a combined live HTML preview document from workspace HTML/CSS/JS files. */
export function buildHtmlPreviewDoc(files: WorkspaceFile[], activeFilePath: string): string {
  const htmlFile =
    (activeFilePath.toLowerCase().endsWith('.html') ? files.find((f) => f.path === activeFilePath) : null) ??
    files.find((f) => f.path.toLowerCase().endsWith('index.html')) ??
    files.find((f) => f.path.toLowerCase().endsWith('.html'));

  const cssFiles = files.filter((f) => f.path.toLowerCase().endsWith('.css'));
  const jsFiles = files.filter((f) => f.path.toLowerCase().endsWith('.js') && !f.path.toLowerCase().endsWith('.config.js'));

  const inlineCss = cssFiles.map((f) => `<style>/* ${f.path} */\n${f.content}</style>`).join('\n');
  const inlineJs = jsFiles
    .map((f) => `<script>/* ${f.path} */\n${f.content.replace(/<\/script>/gi, '<\\/script>')}</script>`)
    .join('\n');

  if (!htmlFile) {
    return `<!doctype html><html><head><meta charset="UTF-8">${inlineCss}</head><body style="font-family:Inter,sans-serif;padding:24px;color:#334155;">Create an <code>index.html</code> file to see a live web preview.${inlineJs}</body></html>`;
  }

  let doc = htmlFile.content;
  // Replace local stylesheet/script tags with live in-memory file contents so edits preview immediately
  for (const css of cssFiles) {
    const base = css.path.split('/').pop() || css.path;
    doc = doc.replace(new RegExp(`<link[^>]+href=["'](?:\\./)?${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`, 'gi'), '');
  }
  for (const js of jsFiles) {
    const base = js.path.split('/').pop() || js.path;
    doc = doc.replace(new RegExp(`<script[^>]+src=["'](?:\\./)?${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>\\s*</script>`, 'gi'), '');
  }

  if (doc.includes('</head>')) {
    doc = doc.replace('</head>', `${inlineCss}\n</head>`);
  } else {
    doc = `${inlineCss}\n${doc}`;
  }
  if (doc.includes('</body>')) {
    doc = doc.replace('</body>', `${inlineJs}\n</body>`);
  } else {
    doc = `${doc}\n${inlineJs}`;
  }
  return doc;
}

export function downloadTextFile(fileName: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.split('/').pop() || 'code.txt';
  a.click();
  URL.revokeObjectURL(url);
}
