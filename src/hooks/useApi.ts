import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, type QueryParams } from '../services/api';

export interface ListState<T> {
  items: T[];
  total: number;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  setItems: React.Dispatch<React.SetStateAction<T[]>>;
}

export function useApiList<T>(path: string | null, query?: QueryParams, deps: unknown[] = []): ListState<T> {
  const [items, setItems] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(Boolean(path));
  const [error, setError] = useState<string | null>(null);
  const queryKey = JSON.stringify(query ?? {});

  const reload = useCallback(async () => {
    if (!path) { setLoading(false); return; }
    try {
      setLoading(true);
      const result = await api.getPaged<T[]>(path, query);
      setItems(result.data ?? []);
      setTotal(result.meta?.total ?? result.data?.length ?? 0);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load data');
      setItems([]);
    } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, queryKey, ...deps]);

  useEffect(() => { void reload(); }, [reload]);
  return { items, total, loading, error, reload, setItems };
}

export interface DataState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  setData: React.Dispatch<React.SetStateAction<T | null>>;
}

export function useApiData<T>(path: string | null, deps: unknown[] = []): DataState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(Boolean(path));
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!path) { setLoading(false); return; }
    try {
      setLoading(true);
      setData(await api.get<T>(path));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Could not load data');
      setData(null);
    } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);

  useEffect(() => { void reload(); }, [reload]);
  return { data, loading, error, reload, setData };
}

export function useMutation() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run<T>(action: () => Promise<T>, onSuccess?: (result: T) => void): Promise<T | null> {
    try {
      setBusy(true); setError(null);
      const result = await action();
      onSuccess?.(result);
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed');
      return null;
    } finally { setBusy(false); }
  }

  return { busy, error, run, clearError: () => setError(null) };
}
