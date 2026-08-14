"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { AdminPaginationMeta } from "@/lib/cms-admin-types";

// Envelope: fetchers may return `{ data, meta }` (paginated endpoints) or a
// bare payload. Detection keys on the presence of BOTH `data` and `meta` so
// domain payloads that legitimately carry a `data` key (e.g. status
// responses) are not misclassified.
interface ResourceEnvelope<T> {
  data: T;
  meta: AdminPaginationMeta;
}

function isEnvelope<T>(value: T | ResourceEnvelope<T>): value is ResourceEnvelope<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    "data" in value &&
    "meta" in value
  );
}

export interface AdminResourceState<T> {
  data: T | null;
  meta: AdminPaginationMeta | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
  /** @deprecated Alias for `refetch`; kept for existing consumers. */
  refresh: () => void;
}

export function useAdminResource<T>(
  fetcher: () => Promise<T | ResourceEnvelope<T>>,
  deps: unknown[] = [],
): AdminResourceState<T> {
  const [data, setData] = useState<T | null>(null);
  const [meta, setMeta] = useState<AdminPaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Latest fetcher without capturing it in the refetch identity — a refetch
  // must call the CURRENT fetcher, not the one from the first render. The
  // assignment happens in an effect, not during render (react-hooks/refs).
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  // Re-fire when the caller's deps change (previous useCallback-deps
  // semantics), skipping the mount run so it never double-fetches.
  const skipFirstDepsRun = useRef(true);
  useEffect(() => {
    if (skipFirstDepsRun.current) {
      skipFirstDepsRun.current = false;
      return;
    }
    setRefreshKey((key) => key + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetcherRef.current()
      .then((result) => {
        if (cancelled) return;
        if (isEnvelope(result)) {
          setData(result.data);
          setMeta(result.meta);
        } else {
          setData(result);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const refetch = useCallback(() => setRefreshKey((key) => key + 1), []);

  return { data, meta, loading, error, refetch, refresh: refetch };
}
