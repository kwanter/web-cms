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
  const [error, setError] = useState<string | null>(null);
  const [request, setRequest] = useState(() => ({ deps: [...deps], key: 0 }));
  const [settledKey, setSettledKey] = useState(-1);

  // Track caller dependency changes before commit so loading belongs to the
  // new request immediately, without a second effect that triggers a refetch.
  let currentRequest = request;
  if (deps.length !== request.deps.length || deps.some((dep, index) => !Object.is(dep, request.deps[index]))) {
    currentRequest = { deps: [...deps], key: request.key + 1 };
    setRequest(currentRequest);
  }
  const refreshKey = currentRequest.key;
  const loading = settledKey !== refreshKey;

  // Latest fetcher without capturing it in the refetch identity — a refetch
  // must call the CURRENT fetcher, not the one from the first render. The
  // assignment happens in an effect, not during render (react-hooks/refs).
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  useEffect(() => {
    let cancelled = false;
    fetcherRef.current()
      .then((result) => {
        if (cancelled) return;
        setError(null);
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
        if (!cancelled) setSettledKey(refreshKey);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const refetch = useCallback(() => setRequest((current) => ({ ...current, key: current.key + 1 })), []);

  return { data, meta, loading, error: loading ? null : error, refetch, refresh: refetch };
}
