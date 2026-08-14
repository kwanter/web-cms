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

describe("usePaginatedList — setParams URL round-trip", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/cms/dashboard/audit-logs");
    replaceMock.mockClear();
    pushMock.mockClear();
    fetcher.mockClear();
  });

  afterEach(() => {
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
