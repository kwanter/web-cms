import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useAdminResource } from "./use-admin-resource";

describe("useAdminResource", () => {
  it("ignores the discarded StrictMode mount request", async () => {
    let finishDiscarded!: (value: string) => void;
    const fetcher = vi.fn<() => Promise<string>>()
      .mockImplementationOnce(() => new Promise((resolve) => { finishDiscarded = resolve; }))
      .mockResolvedValue("current");
    const { result } = renderHook(() => useAdminResource(fetcher), {
      reactStrictMode: true,
    });
    await waitFor(() => expect(result.current.data).toBe("current"));
    await act(async () => finishDiscarded("discarded"));
    expect(result.current.data).toBe("current");
    expect(result.current.loading).toBe(false);
  });

  it("exposes loading without the previous error on every render after dependencies change", async () => {
    const fetcher = vi.fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("old failure"))
      .mockImplementationOnce(() => new Promise(() => {}));
    const renders: { dep: number; loading: boolean; error: string | null }[] = [];
    const { result, rerender } = renderHook(({ dep }) => {
      const resource = useAdminResource(fetcher, [dep]);
      renders.push({ dep, loading: resource.loading, error: resource.error });
      return resource;
    }, { initialProps: { dep: 1 } });

    await waitFor(() => expect(result.current.error).toBe("old failure"));
    rerender({ dep: 2 });

    const nextRenders = renders.filter(({ dep }) => dep === 2);
    expect(nextRenders.length).toBeGreaterThan(0);
    expect(nextRenders.every(({ loading, error }) => loading && error === null)).toBe(true);
    expect(result.current.loading).toBe(true);
  });

  it("keeps previous rows while refetching and ignores a superseded response", async () => {
    let resolveStale!: (value: string) => void;
    let resolveCurrent!: (value: string) => void;
    const fetcher = vi.fn<() => Promise<string>>()
      .mockResolvedValueOnce("initial")
      .mockImplementationOnce(() => new Promise((resolve) => { resolveStale = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveCurrent = resolve; }));
    const { result } = renderHook(() => useAdminResource(fetcher));
    await waitFor(() => expect(result.current.data).toBe("initial"));

    act(() => result.current.refetch());
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBe("initial");
    act(() => result.current.refetch());
    await act(async () => resolveStale("stale"));
    expect(result.current.data).toBe("initial");
    expect(result.current.loading).toBe(true);
    await act(async () => resolveCurrent("current"));
    expect(result.current.data).toBe("current");
    expect(result.current.loading).toBe(false);
  });

  it("loads data on mount", async () => {
    const fetcher = vi.fn().mockResolvedValue(42);
    const { result } = renderHook(() => useAdminResource<number>(fetcher));

    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBeNull();
    expect(result.current.error).toBeNull();

    await waitFor(() => expect(result.current.data).toBe(42));
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("captures fetch errors instead of throwing", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useAdminResource<number>(fetcher));

    await waitFor(() => expect(result.current.error).toBe("boom"));
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toBeNull();
  });

  it("keeps known data when a refresh fails", async () => {
    const fetcher = vi.fn<() => Promise<string>>()
      .mockResolvedValueOnce("known")
      .mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useAdminResource(fetcher));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.refetch());
    expect(result.current.data).toBe("known");
    await waitFor(() => expect(result.current.error).toBe("offline"));
    expect(result.current.data).toBe("known");
    expect(result.current.loading).toBe(false);
  });

  it("stringifies non-Error rejections", async () => {
    const fetcher = vi.fn().mockRejectedValue("raw failure");
    const { result } = renderHook(() => useAdminResource<number>(fetcher));

    await waitFor(() => expect(result.current.error).toBe("raw failure"));
    expect(result.current.loading).toBe(false);
  });

  it("re-fetches on refresh()", async () => {
    let value = 1;
    const fetcher = vi.fn(async () => value);
    const { result } = renderHook(() => useAdminResource<number>(fetcher, []));

    await waitFor(() => expect(result.current.data).toBe(1));

    act(() => {
      value = 2;
      result.current.refresh();
    });

    await waitFor(() => expect(result.current.data).toBe(2));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("re-runs the fetch when deps change", async () => {
    let value = "a";
    const fetcher = vi.fn(async () => value);
    const { result, rerender } = renderHook(
      ({ dep }) => useAdminResource<string>(fetcher, [dep]),
      { initialProps: { dep: 1 } },
    );

    await waitFor(() => expect(result.current.data).toBe("a"));

    value = "b";
    rerender({ dep: 2 });

    await waitFor(() => expect(result.current.data).toBe("b"));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("refetch() calls the latest fetcher, not the first-render closure", async () => {
    const fetcherA = vi.fn(async () => "a");
    const fetcherB = vi.fn(async () => "b");
    const { result, rerender } = renderHook(
      ({ fetcher }) => useAdminResource<string>(fetcher, []),
      { initialProps: { fetcher: fetcherA } },
    );

    await waitFor(() => expect(result.current.data).toBe("a"));

    rerender({ fetcher: fetcherB });
    act(() => {
      result.current.refetch();
    });

    await waitFor(() => expect(result.current.data).toBe("b"));
    expect(fetcherA).toHaveBeenCalledTimes(1);
    expect(fetcherB).toHaveBeenCalledTimes(1);
  });
});
