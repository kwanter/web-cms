import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cms-admin-client", () => ({
  adminDelete: vi.fn().mockResolvedValue(undefined),
  adminDuplicate: vi.fn().mockResolvedValue(undefined),
  adminRestore: vi.fn().mockResolvedValue(undefined),
}));

import { adminDelete, adminDuplicate, adminRestore } from "@/lib/cms-admin-client";

import { useResourceActions } from "./use-resource-actions";

const ITEM = { id: 7, title: "Sidang Perdana" };

describe("useResourceActions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("deletes the requested target, clears it and refetches", async () => {
    const refetch = vi.fn();
    const { result } = renderHook(() =>
      useResourceActions<typeof ITEM>({ basePath: "admin/posts", refetch }),
    );

    act(() => result.current.requestDelete(ITEM));
    expect(result.current.deleteTarget).toEqual(ITEM);

    await act(async () => {
      await result.current.confirmDelete();
    });

    expect(adminDelete).toHaveBeenCalledWith("admin/posts", 7);
    expect(result.current.deleteTarget).toBeNull();
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("duplicates and restores through the right endpoints", async () => {
    const refetch = vi.fn();
    const { result } = renderHook(() =>
      useResourceActions<typeof ITEM>({ basePath: "admin/pages", refetch }),
    );

    await act(async () => {
      await result.current.duplicate(ITEM);
    });
    expect(adminDuplicate).toHaveBeenCalledWith("admin/pages", 7);

    await act(async () => {
      await result.current.restore(ITEM);
    });
    expect(adminRestore).toHaveBeenCalledWith("admin/pages", 7);
    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it("surfaces client errors, resets the busy flag and keeps the dialog target", async () => {
    vi.mocked(adminDelete).mockRejectedValueOnce(new Error("boom"));
    const refetch = vi.fn();
    const { result } = renderHook(() =>
      useResourceActions<typeof ITEM>({ basePath: "admin/posts", refetch }),
    );

    act(() => result.current.requestDelete(ITEM));
    await act(async () => {
      await result.current.confirmDelete();
    });

    expect(result.current.deleting).toBe(false);
    expect(result.current.deleteTarget).toEqual(ITEM);
    expect(result.current.error).toBe("boom");
    expect(refetch).not.toHaveBeenCalled();
    // The failure path must still have attempted the delete; without this the
    // test would pass even if confirmDelete early-returned.
    expect(adminDelete).toHaveBeenCalledWith("admin/posts", 7);
  });

  it("clears a failed delete message when the dialog is cancelled", async () => {
    vi.mocked(adminDelete).mockRejectedValueOnce(new Error("boom"));
    const { result } = renderHook(() =>
      useResourceActions<typeof ITEM>({ basePath: "admin/posts", refetch: vi.fn() }),
    );

    act(() => result.current.requestDelete(ITEM));
    await act(async () => {
      await result.current.confirmDelete();
    });
    expect(result.current.error).toBe("boom");

    act(() => result.current.cancelDelete());

    expect(result.current.deleteTarget).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("keeps a newer delete target when a superseded request completes", async () => {
    let resolveDelete!: () => void;
    vi.mocked(adminDelete).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveDelete = resolve;
        }),
    );
    const OTHER = { id: 8, title: "Halaman Lain" };
    const refetch = vi.fn();
    const { result } = renderHook(() =>
      useResourceActions<typeof ITEM>({ basePath: "admin/posts", refetch }),
    );

    act(() => result.current.requestDelete(ITEM));
    let confirm!: Promise<void>;
    act(() => {
      confirm = result.current.confirmDelete();
    });

    // The dialog target changes while the first delete is still in flight.
    act(() => result.current.requestDelete(OTHER));

    await act(async () => {
      resolveDelete();
      await confirm;
    });

    expect(result.current.deleteTarget).toEqual(OTHER);
  });

  it("keeps the busy flag of a later duplicate when an earlier request completes", async () => {
    let resolveFirst!: () => void;
    let resolveSecond!: () => void;
    vi.mocked(adminDuplicate)
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveSecond = resolve;
          }),
      );
    const OTHER = { id: 8, title: "Halaman Lain" };
    const refetch = vi.fn();
    const { result } = renderHook(() =>
      useResourceActions<typeof ITEM>({ basePath: "admin/posts", refetch }),
    );

    let first!: Promise<void>;
    act(() => {
      first = result.current.duplicate(ITEM);
    });
    let second!: Promise<void>;
    act(() => {
      second = result.current.duplicate(OTHER);
    });
    expect([...result.current.duplicatingIds].sort()).toEqual([ITEM.id, OTHER.id]);

    await act(async () => {
      resolveFirst();
      await first;
    });
    // The first request finishing must not clear the later one's busy state.
    expect(result.current.duplicatingIds.has(OTHER.id)).toBe(true);
    expect(result.current.duplicatingIds.has(ITEM.id)).toBe(false);

    await act(async () => {
      resolveSecond();
      await second;
    });
    expect(result.current.duplicatingIds.size).toBe(0);
  });

  it("ignores a second click on the same row while its request is in flight", async () => {
    const pending = Promise.withResolvers<void>();
    vi.mocked(adminDuplicate).mockReturnValueOnce(pending.promise);
    const refetch = vi.fn();
    const { result } = renderHook(() =>
      useResourceActions<typeof ITEM>({ basePath: "admin/posts", refetch }),
    );

    let first!: Promise<void>;
    act(() => {
      first = result.current.duplicate(ITEM);
    });
    let second!: Promise<void>;
    act(() => {
      second = result.current.duplicate(ITEM);
    });

    expect(adminDuplicate).toHaveBeenCalledTimes(1);
    expect(result.current.duplicatingIds.has(ITEM.id)).toBe(true);

    await act(async () => {
      pending.resolve();
      await Promise.all([first, second]);
    });
    expect(result.current.duplicatingIds.size).toBe(0);
  });

  it("reports a failed row action without leaving the row busy", async () => {
    vi.mocked(adminDuplicate).mockRejectedValueOnce(new Error("API error 500"));
    const refetch = vi.fn();
    const { result } = renderHook(() =>
      useResourceActions<typeof ITEM>({ basePath: "admin/posts", refetch }),
    );

    await act(async () => {
      await result.current.duplicate(ITEM);
    });

    expect(result.current.error).toBe("API error 500");
    expect(result.current.duplicatingIds.size).toBe(0);
    expect(refetch).not.toHaveBeenCalled();
  });
});
