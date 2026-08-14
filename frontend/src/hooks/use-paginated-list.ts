"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import type { AdminPaginationMeta, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export type PaginatedFetchParams = Record<string, string | number | undefined>;

export interface UsePaginatedListOptions<T> {
  fetcher: (
    params: PaginatedFetchParams,
    signal: AbortSignal,
  ) => Promise<AdminPaginatedResponse<T>>;
}

export interface PaginatedListState<T> {
  data: T[];
  meta: AdminPaginationMeta;
  loading: boolean;
  error: string | null;
  refetch: () => void;
  page: number;
  search: string;
  filters: Record<string, string>;
  setPage: (page: number) => void;
  setSearch: (search: string) => void;
  setFilter: (key: string, value: string | undefined) => void;
  setParams: (updates: Record<string, string | number | undefined | null>) => void;
}

const EMPTY_META: AdminPaginationMeta = {
  current_page: 1,
  last_page: 1,
  per_page: 15,
  total: 0,
};

/**
 * One paginated-list contract for dashboard list pages: page/search/filter
 * state lives in the URL (survives reloads, back/forward), fetches go through
 * the admin client with AbortController cancellation, and the whole response
 * (data + meta) is returned — no setState side-effects in fetchers.
 */
export function usePaginatedList<T>(
  options: UsePaginatedListOptions<T>,
): PaginatedListState<T> {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();

  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const search = searchParams.get("search") ?? "";
  const filters: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    if (key !== "page" && key !== "search") filters[key] = value;
  });

  const [data, setData] = useState<T[]>([]);
  const [meta, setMeta] = useState<AdminPaginationMeta>(EMPTY_META);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Latest fetcher without re-triggering the effect on identity changes.
  const fetcherRef = useRef(options.fetcher);
  fetcherRef.current = options.fetcher;

  // Apply many param updates from ONE fresh URL snapshot. Reading
  // window.location.search directly (not the searchParamsString closure) is
  // what makes batched updates and back-to-back calls compose correctly — the
  // closure snapshot goes stale between synchronous router.replace() calls.
  const setParams = useCallback(
    (updates: Record<string, string | number | undefined | null>) => {
      const params = new URLSearchParams(
        typeof window !== "undefined" ? window.location.search : "",
      );
      Object.entries(updates).forEach(([key, value]) => {
        if (value === undefined || value === null || value === "") {
          params.delete(key);
        } else {
          params.set(key, String(value));
        }
      });
      // Page 1 is the default — drop it to keep URLs clean.
      if (params.get("page") === "1") params.delete("page");
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [router, pathname],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetcherRef
      .current({ page, search, ...filters }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result.data);
        setMeta(result.meta);
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        setError(e instanceof Error ? e.message : String(e));
        setData([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParamsString, refreshKey]);

  const refetch = useCallback(() => setRefreshKey((k) => k + 1), []);

  const setPage = useCallback(
    (next: number) => setParams({ page: next }),
    [setParams],
  );
  const setSearch = useCallback(
    (next: string) => setParams({ search: next, page: undefined }),
    [setParams],
  );
  const setFilter = useCallback(
    (key: string, value: string | undefined) =>
      setParams({ [key]: value, page: undefined }),
    [setParams],
  );

  return {
    data,
    meta,
    loading,
    error,
    refetch,
    page,
    search,
    filters,
    setPage,
    setSearch,
    setFilter,
    setParams,
  };
}
