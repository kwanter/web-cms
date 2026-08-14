"use client";

import { useCallback, useEffect, useState } from "react";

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

  const refetch = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetcher()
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
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps,react-hooks/use-memo

  useEffect(refetch, [refetch]);

  return { data, meta, loading, error, refetch, refresh: refetch };
}
