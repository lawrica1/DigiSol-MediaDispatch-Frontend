'use client';
import { useState } from 'react';
import { ApiError } from '@/lib/api';

/** Busy and error state for a form; API errors arrive already in the user's language. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof ApiError ? e : new ApiError(0, 'network', e instanceof Error ? e.message : String(e)),
      );
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}
