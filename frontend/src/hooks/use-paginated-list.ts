"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import type { AdminPaginationMeta, AdminPaginatedResponse } from "@/lib/cms-admin-types";

export type PaginatedFetchParams = Record<string, string | number | undefined>;

// Keystrokes settle before the search param commits to the URL — one fetch
// per settled query instead of one per keystroke.
const SEARCH_DEBOUNCE_MS = 300;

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
  const urlSearch = searchParams.get("search") ?? "";
  const filters: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    if (key !== "page" && key !== "search") filters[key] = value;
  });

  const [data, setData] = useState<T[]>([]);
  const [meta, setMeta] = useState<AdminPaginationMeta>(EMPTY_META);
  const [error, setError] = useState<string | null>(null);
  const [request, setRequest] = useState({ url: searchParamsString, key: 0 });
  const [settledKey, setSettledKey] = useState(-1);
  let currentRequest = request;
  if (request.url !== searchParamsString) {
    currentRequest = { url: searchParamsString, key: request.key + 1 };
    setRequest(currentRequest);
  }
  const refreshKey = currentRequest.key;
  const loading = settledKey !== refreshKey;
  // Immediate local echo of the search input; the URL (and therefore the
  // fetch) only updates after the debounce settles.
  const [searchInput, setSearchInput] = useState(urlSearch);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Latest fetcher without re-triggering the effect on identity changes.
  const fetcherRef = useRef(options.fetcher);
  useEffect(() => {
    fetcherRef.current = options.fetcher;
  });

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

  // Follow external URL changes (back/forward, cleared filters) when no
  // debounced commit is pending — a pending timer means OUR input owns the
  // value until it settles.
  useEffect(() => {
    if (searchTimerRef.current === null) setSearchInput(urlSearch);
  }, [urlSearch]);

  // Drop a pending debounce on unmount — committing after unmount would
  // navigate a page the user already left.
  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetcherRef
      .current({ page, search: urlSearch, ...filters }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        // A delete on the last page can leave page > last_page — clamp the
        // URL to the real last page and let the resulting refetch render it.
        if (page > result.meta.last_page && result.meta.last_page > 0) {
          setParams({ page: result.meta.last_page });
          return;
        }
        setData(result.data);
        setMeta(result.meta);
        setError(null);
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        // Keep the stale rows visible — an error banner over known data beats
        // an empty table.
        setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setSettledKey(refreshKey);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParamsString, refreshKey]);

  const refetch = useCallback(() => setRequest((current) => ({ ...current, key: current.key + 1 })), []);

  const setPage = useCallback(
    (next: number) => setParams({ page: next }),
    [setParams],
  );
  const setSearch = useCallback(
    (next: string) => {
      // Input stays responsive via local state; the URL commit (and with it
      // the fetch) waits for the debounce so keystrokes coalesce.
      setSearchInput(next);
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      searchTimerRef.current = setTimeout(() => {
        searchTimerRef.current = null;
        setParams({ search: next, page: undefined });
      }, SEARCH_DEBOUNCE_MS);
    },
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
    error: loading ? null : error,
    refetch,
    page,
    search: searchInput,
    filters,
    setPage,
    setSearch,
    setFilter,
    setParams,
  };
}
