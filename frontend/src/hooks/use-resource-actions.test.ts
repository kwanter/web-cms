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

  it("swallows client errors, resets the busy flag and keeps the dialog target", async () => {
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
    expect(refetch).not.toHaveBeenCalled();
  });
});
