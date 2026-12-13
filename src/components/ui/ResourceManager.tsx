import { useMemo, useState, type ReactNode } from 'react';
import { api } from '../../services/api';
import { bulkDeleteItems, tableFromApiPath } from '../../services/bulkDelete';
import { useApiList } from '../../hooks/useApi';
import type { QueryParams } from '../../services/api';
import LoadingSkeleton from './LoadingSkeleton';
import EmptyState from './EmptyState';
import ErrorBanner from './ErrorBanner';
import Modal from './Modal';
import { ConfirmDialog } from './ConfirmDialog';
import BulkSelectBar, { useMultiSelect } from './BulkSelectBar';
import { useToast } from './Toast';
import ImportButton from '../import/ImportButton';
import type { ImportEntityKey } from '../../features/import/importSchemas';

export interface Field {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'textarea' | 'select' | 'checkbox' | 'url' | 'datetime' | 'list';
  options?: string[];
  optionLabels?: Record<string, string>;
  required?: boolean;
  placeholder?: string;
  help?: string;
  initial?: unknown;
}

export interface Column {
  key: string;
  label: string;
  render?: (row: any) => ReactNode;
}

interface Props<T> {
  title: string;
  path: string;
  fields: Field[];
  columns: Column[];
  query?: QueryParams;
  deps?: unknown[];
  emptyTitle?: string;
  emptyMessage?: string;
  icon?: string;
  createLabel?: string;
  createHref?: string;
  importEntity?: ImportEntityKey;
  initial?: Record<string, unknown>;
  onChanged?: () => void;
  extra?: ReactNode;
}

function initialForm(fields: Field[], initial?: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const f of fields) result[f.key] = initial?.[f.key] ?? f.initial ?? (f.type === 'checkbox' ? false : f.type === 'number' ? 0 : '');
  return result;
}

/** Reusable CRUD UI: list, create, edit, delete, validation, confirmations. */
export default function ResourceManager<T extends { id: string }>({ title, path, fields, columns, query, deps = [], emptyTitle = `No ${title.toLowerCase()}`, emptyMessage, icon = 'bi-list', createLabel, createHref, importEntity, initial, onChanged, extra }: Props<T>) {
  const list = useApiList<T>(path, query, deps);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, unknown>>(() => initialForm(fields, initial));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const toast = useToast();

  const visibleIds = useMemo(() => list.items.map((r) => r.id), [list.items]);
  const selection = useMultiSelect(visibleIds);

  async function deleteSelected() {
    if (selection.count === 0) return;
    try {
      setBulkBusy(true);
      const table = tableFromApiPath(path);
      if (table) {
        const res = await bulkDeleteItems(table, selection.selectedIds);
        toast.success(
          `Moved ${res.deleted} ${title.toLowerCase()} to Recycle Bin`,
          res.archived ? 'You can restore them anytime from Recycle Bin.' : undefined,
        );
      } else {
        for (const id of selection.selectedIds) {
          await api.del(`${path}/${id}`);
        }
        toast.success(`Deleted ${selection.count} ${title.toLowerCase()}`);
      }
      selection.clear();
      await list.reload();
      onChanged?.();
    } catch (err) {
      toast.error('Could not delete selected items', err instanceof Error ? err.message : undefined);
    } finally {
      setBulkBusy(false);
    }
  }

  function openNew() { setEditingId(null); setForm(initialForm(fields, initial)); setError(null); setOpen(true); }
  function openEdit(row: T) {
    setEditingId(row.id);
    const next = initialForm(fields);
    for (const f of fields) {
      const value = (row as Record<string, unknown>)[f.key] ?? next[f.key];
      next[f.key] = f.type === 'list' && Array.isArray(value) ? value.join('\n') : value;
    }
    setForm(next); setError(null); setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const missing = fields.find((f) => f.required && (form[f.key] === '' || form[f.key] === undefined || form[f.key] === null));
    if (missing) { setError(`${missing.label} is required.`); return; }
    const payload: Record<string, unknown> = {};
    for (const f of fields) {
      let value = form[f.key];
      if (f.type === 'number') value = value === '' || value === null ? 0 : Number(value);
      if (f.type === 'checkbox') value = Boolean(value);
      if (f.type === 'list') value = String(value ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
      // Empty optional values are omitted so database defaults apply and
      // NOT NULL columns with defaults are never overwritten with null.
      if (value === '' || value === undefined) continue;
      payload[f.key] = value;
    }
    try {
      setBusy(true);
      if (editingId) await api.patch(`${path}/${editingId}`, payload);
      else await api.post(path, payload);
      toast.success(editingId ? `${title} updated` : `${title} created`);
      setOpen(false); await list.reload(); onChanged?.();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save'); }
    finally { setBusy(false); }
  }

  return (
    <div className="card-ayuob">
      <div className="card-header d-flex justify-content-between align-items-center">
        <span>{title} <span className="small text-muted-ayuob fw-normal">· {list.total}</span></span>
        <div className="d-flex flex-wrap gap-2">
          {extra}
          {importEntity && (
            <ImportButton
              entity={importEntity}
              size="sm"
              label="Import"
              onImported={() => { void list.reload(); onChanged?.(); }}
            />
          )}
          {createHref ? (
            <a href={createHref} className="btn btn-accent btn-sm text-decoration-none">
              <i className="bi bi-plus-lg me-1" />{createLabel ?? `New ${title.replace(/s$/, '').toLowerCase()}`}
            </a>
          ) : (
            <button className="btn btn-accent btn-sm" onClick={openNew}>
              <i className="bi bi-plus-lg me-1" />{createLabel ?? `New ${title.replace(/s$/, '').toLowerCase()}`}
            </button>
          )}
        </div>
      </div>
      <div className="card-body">
        <ErrorBanner error={list.error} onRetry={() => void list.reload()} />
        {list.loading ? <LoadingSkeleton rows={4} /> : list.items.length === 0 ? (
          <EmptyState
            icon={icon}
            title={emptyTitle}
            message={emptyMessage ?? `Create your first ${title.toLowerCase().replace(/s$/, '')} to get started.`}
            action={createHref ? <a href={createHref} className="btn btn-accent btn-sm text-decoration-none">Create</a> : <button className="btn btn-accent btn-sm" onClick={openNew}>Create</button>}
          />
        ) : (
          <>
            <BulkSelectBar
              totalVisible={list.items.length}
              selection={selection}
              itemLabel={title.toLowerCase()}
              busy={bulkBusy}
              onDeleteSelected={deleteSelected}
              className="mb-3"
            />
            <div className="table-responsive"><table className="table table-ayuob table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th style={{ width: 38 }}>
                    <input
                      type="checkbox"
                      className="form-check-input m-0"
                      checked={selection.allSelected}
                      onChange={selection.toggleAll}
                      aria-label={`Select all ${title.toLowerCase()}`}
                    />
                  </th>
                  {columns.map((c) => <th key={c.key}>{c.label}</th>)}
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>{list.items.map((row) => (
                <tr key={row.id} className={selection.isSelected(row.id) ? 'table-active' : undefined}>
                  <td>
                    <input
                      type="checkbox"
                      className="form-check-input m-0"
                      checked={selection.isSelected(row.id)}
                      onChange={() => selection.toggle(row.id)}
                      aria-label={`Select row ${row.id}`}
                    />
                  </td>
                  {columns.map((c) => <td key={c.key}>{c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? '—')}</td>)}
                  <td className="text-end">
                    <button className="btn btn-sm btn-outline-secondary" aria-label="Edit" onClick={() => openEdit(row)}><i className="bi bi-pencil" /></button>{' '}
                    <ConfirmDialog title={`Move ${title.toLowerCase().replace(/s$/, '')} to Recycle Bin?`} message="You can restore it anytime from Recycle Bin." danger confirmLabel="Move to Recycle Bin" onConfirm={async () => { await api.del(`${path}/${row.id}`); await list.reload(); onChanged?.(); }} trigger={(open) => <button className="btn btn-sm btn-outline-danger" aria-label="Delete" onClick={open}><i className="bi bi-trash" /></button>} />
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
          </>
        )}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title={`${editingId ? 'Edit' : 'New'} ${title.replace(/s$/, '').toLowerCase()}`} size="lg">
        <form onSubmit={save} noValidate>
          {error && <div className="alert alert-danger small" role="alert">{error}</div>}
          <div className="row g-3">{fields.map((f) => (
            <div className={`col-md-${f.type === 'textarea' ? 12 : 6}`} key={f.key}>
              <label className="form-label small fw-semibold" htmlFor={`f-${f.key}`}>{f.label}{f.required && ' *'}</label>
              {f.type === 'textarea' || f.type === 'list' ? <textarea id={`f-${f.key}`} className="form-control" rows={3} placeholder={f.placeholder} value={String(form[f.key] ?? '')} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                : f.type === 'select' ? <select id={`f-${f.key}`} className="form-select" value={String(form[f.key] ?? '')} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}><option value="">—</option>{(f.options ?? []).map((o) => <option key={o} value={o}>{f.optionLabels?.[o] ?? o}</option>)}</select>
                : f.type === 'checkbox' ? <div className="form-check mt-2"><input id={`f-${f.key}`} className="form-check-input" type="checkbox" checked={Boolean(form[f.key])} onChange={(e) => setForm({ ...form, [f.key]: e.target.checked })} /><label className="form-check-label small" htmlFor={`f-${f.key}`}>Yes</label></div>
                : <input id={`f-${f.key}`} type={f.type ?? 'text'} className="form-control" placeholder={f.placeholder} value={String(form[f.key] ?? '')} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />}
              {f.help && <div className="form-text">{f.help}</div>}
            </div>
          ))}</div>
          <div className="d-flex justify-content-end gap-2 mt-4"><button type="button" className="btn btn-outline-secondary" onClick={() => setOpen(false)}>Cancel</button><button type="submit" className="btn btn-primary-ayuob" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>
        </form>
      </Modal>
    </div>
  );
}
