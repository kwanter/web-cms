import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useAdminResource } from "./use-admin-resource";

describe("useAdminResource", () => {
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
