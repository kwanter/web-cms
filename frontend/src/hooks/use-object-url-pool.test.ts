import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useObjectUrlPool } from "./use-object-url-pool";

function blobSource(label: string): Blob {
  return new Blob([label], { type: "image/png" });
}

describe("useObjectUrlPool", () => {
  const revoked: string[] = [];
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;
  let minted = 0;

  beforeEach(() => {
    revoked.length = 0;
    minted = 0;
    createObjectURL = vi.fn(() => {
      minted += 1;
      return `blob:mock-${minted}`;
    });
    revokeObjectURL = vi.fn((url: string) => {
      revoked.push(url);
    });
    Object.defineProperty(window.URL, "createObjectURL", {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window.URL, "revokeObjectURL", {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });
  });

  it("mints one URL per blob and revokes exactly that URL on release", () => {
    const { result } = renderHook(() => useObjectUrlPool());

    let url: string | null = null;
    act(() => {
      url = result.current.create(blobSource("a"));
    });

    expect(url).toBe("blob:mock-1");
    expect(createObjectURL).toHaveBeenCalledTimes(1);

    act(() => result.current.revoke(url));

    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:mock-1");
  });

  it("never revokes a URL it did not mint (server URLs stay untouched)", () => {
    const { result } = renderHook(() => useObjectUrlPool());

    act(() => result.current.revoke("/storage/media/court.jpg"));
    act(() => result.current.revoke("https://api.example.test/storage/a.png"));
    act(() => result.current.revoke(null));
    act(() => result.current.revoke(undefined));

    expect(revokeObjectURL).not.toHaveBeenCalled();
  });

  it("revokes every live URL once when the owner unmounts", () => {
    const { result, unmount } = renderHook(() => useObjectUrlPool());

    act(() => {
      result.current.create(blobSource("a"));
      result.current.create(blobSource("b"));
    });

    unmount();

    expect(revoked).toEqual(["blob:mock-1", "blob:mock-2"]);
  });

  it("does not double-revoke a URL that was released before unmount", () => {
    const { result, unmount } = renderHook(() => useObjectUrlPool());

    let url: string | null = null;
    act(() => {
      url = result.current.create(blobSource("a"));
    });
    act(() => result.current.revoke(url));

    unmount();

    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:mock-1");
  });

  it("refuses to mint a URL after unmount so late async completions cannot leak", () => {
    const { result, unmount } = renderHook(() => useObjectUrlPool());

    unmount();
    let late: string | null = "sentinel";

    act(() => {
      late = result.current.create(blobSource("late"));
    });

    expect(late).toBeNull();
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it("revokes the live URLs on revokeAll and stays safe when called twice", () => {
    const { result } = renderHook(() => useObjectUrlPool());

    act(() => {
      result.current.create(blobSource("a"));
      result.current.create(blobSource("b"));
    });
    act(() => result.current.revokeAll());

    expect(revoked).toEqual(["blob:mock-1", "blob:mock-2"]);

    act(() => result.current.revokeAll());

    expect(revokeObjectURL).toHaveBeenCalledTimes(2);
  });
});
