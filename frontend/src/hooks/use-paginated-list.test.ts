import { renderHook, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usePaginatedList } from "./use-paginated-list";

import type { AdminPaginatedResponse } from "@/lib/cms-admin-types";

// Hoisted mock router so vi.mock (which is hoisted) can reference the same
// replace fn the tests assert against. replace() mirrors Next's URL update by
// syncing window.location — that is what lets setParams read a FRESH snapshot
// on every call (the original stale-closure bug).
const { replaceMock, pushMock } = vi.hoisted(() => ({
  replaceMock: vi.fn((url: string) => {
    const u = new URL(url, window.location.origin);
    window.history.replaceState({}, "", `${u.pathname}${u.search}`);
  }),
  pushMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, push: pushMock }),
  usePathname: () => "/cms/dashboard/audit-logs",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const PAGE = { current_page: 1, last_page: 1, per_page: 15, total: 0 };
const fetcher = vi.fn(
  async (): Promise<AdminPaginatedResponse<unknown>> => ({ data: [], meta: PAGE }),
);

function renderList() {
  return renderHook(() => usePaginatedList({ fetcher }));
}

// The search input commits to the URL through a 300ms debounce — advance the
// settled keystrokes before asserting on replace() calls.
function settleSearch() {
  act(() => {
    vi.advanceTimersByTime(300);
  });
}

describe("usePaginatedList — setParams URL round-trip", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState({}, "", "/cms/dashboard/audit-logs");
    replaceMock.mockClear();
    pushMock.mockClear();
    fetcher.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    window.history.replaceState({}, "", "/");
  });

  it("batched setParams composes all keys into one URL", () => {
    const { result } = renderList();
    act(() => {
      result.current.setParams({ search: "foo", page: 2, status: "draft" });
    });
    expect(replaceMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenLastCalledWith(
      "/cms/dashboard/audit-logs?search=foo&page=2&status=draft",
      { scroll: false },
    );
  });

  it("drops page=1 to keep URLs clean", () => {
    const { result } = renderList();
    act(() => {
      result.current.setParams({ page: 1 });
    });
    expect(replaceMock).toHaveBeenLastCalledWith("/cms/dashboard/audit-logs", {
      scroll: false,
    });
  });

  it("deleting a key via undefined removes it", () => {
    const { result } = renderList();
    act(() => {
      result.current.setParams({ search: "foo", status: "draft" });
    });
    act(() => {
      result.current.setParams({ status: undefined });
    });
    expect(replaceMock).toHaveBeenLastCalledWith(
      "/cms/dashboard/audit-logs?search=foo",
      { scroll: false },
    );
  });

  it("setSearch resets page to 1 (drops the page param)", () => {
    const { result } = renderList();
    act(() => {
      result.current.setPage(3);
    });
    act(() => {
      result.current.setSearch("bar");
    });
    settleSearch();
    expect(replaceMock).toHaveBeenLastCalledWith(
      "/cms/dashboard/audit-logs?search=bar",
      { scroll: false },
    );
  });

  it("setFilter preserves an existing search via the fresh snapshot", () => {
    const { result } = renderList();
    act(() => {
      result.current.setSearch("alpha");
    });
    settleSearch();
    act(() => {
      result.current.setFilter("status", "published");
    });
    expect(replaceMock).toHaveBeenLastCalledWith(
      "/cms/dashboard/audit-logs?search=alpha&status=published",
      { scroll: false },
    );
  });

  it("back-to-back individual updates compose (no stale-snapshot loss)", () => {
    // This is the regression that A2 fixes: previously each setter built its
    // URL from a stale closure snapshot, so only the last survived.
    const { result } = renderList();
    act(() => {
      result.current.setSearch("query");
    });
    settleSearch();
    act(() => {
      result.current.setFilter("from", "2026-01-01");
    });
    act(() => {
      result.current.setFilter("to", "2026-12-31");
    });
    expect(replaceMock).toHaveBeenLastCalledWith(
      "/cms/dashboard/audit-logs?search=query&from=2026-01-01&to=2026-12-31",
      { scroll: false },
    );
  });

  it("resets all filters in a single batched call", () => {
    const { result } = renderList();
    act(() => {
      result.current.setParams({ search: "x", status: "draft", from: "a", to: "b", page: 4 });
    });
    act(() => {
      result.current.setParams({
        search: undefined,
        status: undefined,
        from: undefined,
        to: undefined,
        page: undefined,
      });
    });
    expect(replaceMock).toHaveBeenLastCalledWith("/cms/dashboard/audit-logs", {
      scroll: false,
    });
  });
});

describe("usePaginatedList — search debounce (D1)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState({}, "", "/cms/dashboard/audit-logs");
    replaceMock.mockClear();
    fetcher.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    window.history.replaceState({}, "", "/");
  });

  it("coalesces keystrokes into one URL commit", () => {
    const { result } = renderList();

    act(() => {
      result.current.setSearch("b");
    });
    act(() => {
      result.current.setSearch("be");
    });
    act(() => {
      result.current.setSearch("ber");
    });
    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(replaceMock).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(replaceMock).toHaveBeenCalledTimes(1);
    expect(replaceMock).toHaveBeenLastCalledWith(
      "/cms/dashboard/audit-logs?search=ber",
      { scroll: false },
    );
  });

  it("echoes the input immediately (responsive controlled input)", () => {
    const { result } = renderList();
    act(() => {
      result.current.setSearch("abc");
    });
    expect(result.current.search).toBe("abc");
  });
});

describe("usePaginatedList — error resilience (D2)", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/cms/dashboard/audit-logs");
    replaceMock.mockClear();
    fetcher.mockReset();
  });

  afterEach(() => {
    window.history.replaceState({}, "", "/");
  });

  it("shows pending state on every render of a new URL and uses the latest fetcher", async () => {
    const firstFetcher = vi.fn().mockRejectedValue(new Error("previous failure"));
    const nextFetcher = vi.fn(() => new Promise<AdminPaginatedResponse<unknown>>(() => {}));
    const renders: { page: number; loading: boolean; error: string | null }[] = [];
    const { result, rerender } = renderHook(({ load }) => {
      const list = usePaginatedList({ fetcher: load });
      renders.push({ page: list.page, loading: list.loading, error: list.error });
      return list;
    }, { initialProps: { load: firstFetcher } });
    await vi.waitFor(() => expect(result.current.error).toBe("previous failure"));

    window.history.replaceState({}, "", "/cms/dashboard/audit-logs?page=2");
    rerender({ load: nextFetcher });
    const nextRenders = renders.filter(({ page }) => page === 2);
    expect(nextRenders.length).toBeGreaterThan(0);
    expect(nextRenders.every(({ loading, error }) => loading && error === null)).toBe(true);
    expect(nextFetcher).toHaveBeenCalledWith(
      { page: 2, search: "" }, expect.any(AbortSignal),
    );
    expect(firstFetcher).toHaveBeenCalledTimes(1);
  });

  it("keeps stale data when a refetch fails", async () => {
    fetcher.mockResolvedValueOnce({
      data: [{ id: 1 }] as unknown[],
      meta: PAGE,
    });
    fetcher.mockRejectedValueOnce(new Error("Network down"));

    const { result } = renderList();
    await vi.waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.data).toEqual([{ id: 1 }]);

    act(() => {
      result.current.refetch();
    });
    await vi.waitFor(() => {
      expect(result.current.error).toBe("Network down");
    });
    expect(result.current.data).toEqual([{ id: 1 }]);
  });

  it("aborts a superseded URL request and ignores its late response", async () => {
    let finishOld!: (value: AdminPaginatedResponse<unknown>) => void;
    let oldSignal!: AbortSignal;
    const load = vi.fn((_params: Record<string, string | number | undefined>, signal: AbortSignal): Promise<AdminPaginatedResponse<unknown>> => {
      oldSignal = signal;
      return new Promise((resolve) => { finishOld = resolve; });
    }).mockImplementationOnce((_params, signal) => {
      oldSignal = signal;
      return new Promise((resolve) => { finishOld = resolve; });
    }).mockResolvedValueOnce({ data: ["current"], meta: { ...PAGE, current_page: 2, last_page: 2 } });
    const { result, rerender } = renderHook(() => usePaginatedList({ fetcher: load }));
    const supersededSignal = oldSignal;
    window.history.replaceState({}, "", "/cms/dashboard/audit-logs?page=2");
    rerender();
    await vi.waitFor(() => expect(result.current.data).toEqual(["current"]));
    expect(supersededSignal.aborted).toBe(true);
    await act(async () => finishOld({ data: ["stale"], meta: PAGE }));
    expect(result.current.data).toEqual(["current"]);
    expect(result.current.loading).toBe(false);
  });

  it("clamps the URL to last_page when the page overflows", async () => {
    window.history.replaceState({}, "", "/cms/dashboard/audit-logs?page=5");
    fetcher.mockResolvedValue({
      data: [],
      meta: { ...PAGE, current_page: 5, last_page: 2, total: 20 },
    });

    const { result } = renderList();
    await vi.waitFor(() => {
      expect(replaceMock).toHaveBeenCalled();
    });
    expect(replaceMock).toHaveBeenLastCalledWith(
      "/cms/dashboard/audit-logs?page=2",
      { scroll: false },
    );
    // Off-page rows must not flash into the table while clamping.
    expect(result.current.data).toEqual([]);
  });
});
