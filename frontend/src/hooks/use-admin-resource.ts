"use client";

import { useCallback, useEffect, useState } from "react";

export interface AdminResourceState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useAdminResource<T>(
  fetcher: () => Promise<T>,
  deps: unknown[] = [],
): AdminResourceState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    setLoading(true);
    setError(null);
    fetcher()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps,react-hooks/use-memo

  useEffect(refresh, [refresh]);

  return { data, loading, error, refresh };
}
