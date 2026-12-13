import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog';

export interface MultiSelectState {
  selectedIds: string[];
  selectedSet: Set<string>;
  count: number;
  allSelected: boolean;
  isSelected: (id: string) => boolean;
  toggle: (id: string) => void;
  toggleAll: () => void;
  clear: () => void;
}

export function useMultiSelect(visibleIds: string[]): MultiSelectState {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Prune any selected IDs that no longer exist in the current visible list
  const visibleKey = visibleIds.join('|');
  useEffect(() => {
    const allowed = new Set(visibleIds);
    setSelectedIds((prev) => {
      const next = prev.filter((id) => allowed.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [visibleKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedSet.has(id));

  const isSelected = useCallback((id: string) => selectedSet.has(id), [selectedSet]);

  const toggle = useCallback((id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const toggleAll = useCallback(() => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds([...visibleIds]);
    }
  }, [allSelected, visibleIds]);

  const clear = useCallback(() => setSelectedIds([]), []);

  return {
    selectedIds,
    selectedSet,
    count: selectedIds.length,
    allSelected,
    isSelected,
    toggle,
    toggleAll,
    clear,
  };
}

interface BulkSelectBarProps {
  totalVisible: number;
  selection: MultiSelectState;
  itemLabel: string; // plural label e.g. "tasks", "projects", "notes"
  busy?: boolean;
  archivesToRecycleBin?: boolean;
  onDeleteSelected: () => Promise<void>;
  className?: string;
}

/**
 * Reusable compact selection bar with Select All + confirmed bulk Delete.
 * Always shows a minimal "Select all" toggle when items exist, and highlights brightly once 1+ items are selected.
 */
export default function BulkSelectBar({
  totalVisible,
  selection,
  itemLabel,
  busy = false,
  archivesToRecycleBin = true,
  onDeleteSelected,
  className = 'mb-3',
}: BulkSelectBarProps) {
  if (totalVisible === 0) return null;

  const hasSelection = selection.count > 0;

  return (
    <div className={`bulk-select-bar ${hasSelection ? 'has-selection' : ''} ${className}`}>
      <div className="d-flex flex-wrap align-items-center gap-2">
        <label className="d-inline-flex align-items-center gap-2 mb-0 small fw-semibold" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            className="form-check-input m-0"
            checked={selection.allSelected}
            onChange={selection.toggleAll}
            aria-label={`Select all ${itemLabel}`}
          />
          <span>
            {hasSelection
              ? `${selection.count} of ${totalVisible} ${itemLabel} selected`
              : `Select ${itemLabel} (${totalVisible})`}
          </span>
        </label>
        {hasSelection && (
          <button
            type="button"
            className="btn btn-link btn-sm p-0 text-decoration-none text-muted-ayuob ms-1"
            onClick={selection.clear}
          >
            Clear
          </button>
        )}
      </div>

      {hasSelection && (
        <div className="d-flex flex-wrap align-items-center gap-2">
          <ConfirmDialog
            title={`Delete ${selection.count} ${itemLabel}?`}
            message={
              archivesToRecycleBin
                ? `The ${selection.count} selected ${itemLabel} will be moved to your Recycle Bin so you can restore them anytime.`
                : `The ${selection.count} selected ${itemLabel} will be removed.`
            }
            danger
            confirmLabel={archivesToRecycleBin ? `Move ${selection.count} to Recycle Bin` : `Delete ${selection.count}`}
            onConfirm={onDeleteSelected}
            trigger={(open) => (
              <button
                type="button"
                className="proj-action-pill proj-action-pill-danger py-1 px-3"
                disabled={busy}
                onClick={open}
              >
                <i className={`bi ${busy ? 'bi-arrow-repeat' : 'bi-trash3-fill'}`} />
                <span>{busy ? 'Deleting…' : `Delete Selected (${selection.count})`}</span>
              </button>
            )}
          />
        </div>
      )}
    </div>
  );
}
