"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, describeError } from "@/lib/api";

interface UseAdminPageOptions<T> {
  token: string;
  key?: string;
  load: (token: string) => Promise<T>;
  onUnauthorized: () => void;
}

export function useAdminPage<T>({ token, key = "", load, onUnauthorized }: UseAdminPageOptions<T>) {
  const [state, setState] = useState<{
    key: string | null;
    data: T | null;
    error: string | null;
  }>({ key: null, data: null, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  const requestKey = `${key}:${reloadKey}`;
  const loading = state.key !== requestKey;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const result = await load(token);
        if (!cancelled) setState({ key: requestKey, data: result, error: null });
      } catch (loadError) {
        if (cancelled) return;
        if (loadError instanceof ApiError && loadError.status === 401) {
          onUnauthorized();
          return;
        }
        setState((previous) => ({
          ...previous,
          key: requestKey,
          error: describeError(loadError),
        }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, load, onUnauthorized, requestKey]);

  return {
    data: state.data,
    loading,
    error: loading ? null : state.error,
    reload,
  };
}
