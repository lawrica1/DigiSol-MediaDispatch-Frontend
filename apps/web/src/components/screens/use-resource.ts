'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';

interface State<T> {
  path: string | null;
  data: T | null;
  error: ApiError | null;
}

/** Loads a GET resource; a null path loads nothing (for screens the caller may not use). */
export function useResource<T>(path: string | null) {
  const [state, setState] = useState<State<T>>({ path: null, data: null, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (path === null) return;
    let alive = true;
    api<T>(path).then(
      (data) => alive && setState({ path, data, error: null }),
      (e: unknown) =>
        alive &&
        setState((s) => ({
          path,
          data: s.data,
          error: e instanceof ApiError ? e : new ApiError(0, 'network', String(e)),
        })),
    );
    return () => {
      alive = false;
    };
  }, [path, tick]);
  const reload = useCallback(async () => {
    if (path === null) return;
    try {
      setState({ path, data: await api<T>(path), error: null });
    } catch {
      setTick((n) => n + 1);
    }
  }, [path]);
  return { data: state.data, error: state.error, loading: path !== null && state.path !== path, reload };
}
