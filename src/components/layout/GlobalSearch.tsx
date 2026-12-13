import { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';

interface SearchResult {
  type: string;
  title: string;
  subtitle: string | null;
  href: string;
  icon: string;
}

export default function GlobalSearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (query.trim().length < 2) { setResults([]); return; }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        setLoading(true);
        const found = await api.get<SearchResult[]>('/api/search', { q: query.trim() });
        if (!cancelled) setResults(found);
      } catch { if (!cancelled) setResults([]); }
      finally { if (!cancelled) setLoading(false); }
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query]);

  return (
    <div className="position-relative search-pill flex-grow-1" style={{ maxWidth: 620 }}>
      <div className="input-group">
        <span className="input-group-text"><i className="bi bi-search" /></span>
        <input
          ref={inputRef}
          type="search"
          className="form-control"
          placeholder="Search projects, tasks, or anything…"
          aria-label="Global search"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
        />
        <span className="input-group-text kbd-hint d-none d-md-flex"><span className="kbd-badge">⌘ K</span></span>
      </div>
      {open && query.trim().length >= 2 && (
        <div className="list-group position-absolute w-100 shadow border-ayuob" style={{ zIndex: 1050, top: 'calc(100% + 6px)', borderRadius: 12, overflow: 'hidden' }}>
          {loading ? (
            <div className="list-group-item small text-muted-ayuob">Searching…</div>
          ) : results.length === 0 ? (
            <div className="list-group-item small text-muted-ayuob">No matches for “{query}”</div>
          ) : results.map((r, i) => (
            <a href={r.href} key={`${r.type}-${i}`} className="list-group-item list-group-item-action d-flex gap-2 align-items-center py-2">
              <i className={`bi ${r.icon} text-muted-ayuob`} />
              <span>
                <span className="d-block fw-semibold small">{r.title}</span>
                <span className="d-block text-muted-ayuob" style={{ fontSize: '0.72rem' }}>{r.type}{r.subtitle ? ` · ${r.subtitle}` : ''}</span>
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
