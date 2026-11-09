import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

import { useResourceForm } from "./use-resource-form";

interface Form {
  title: string;
  slug: string;
}

const initial: Form = { title: "", slug: "" };

describe("useResourceForm", () => {
  beforeEach(() => pushMock.mockClear());

  it("create mode: loading starts false and no loader runs", () => {
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/list" }),
    );
    expect(result.current.loading).toBe(false);
    expect(result.current.form).toEqual(initial);
  });

  it("edit mode: runs the loader once and hydrates the form", async () => {
    const load = vi.fn().mockResolvedValue({ title: "Berita", slug: "berita" });
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, load, loadErrorMessage: "load-fail", successPath: "/list" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(load).toHaveBeenCalledTimes(1);
    expect(result.current.form).toEqual({ title: "Berita", slug: "berita" });
  });

  it("edit mode: load failure maps to loadErrorMessage", async () => {
    const load = vi.fn().mockRejectedValue(new Error("500"));
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, load, loadErrorMessage: "load-fail", successPath: "/list" }),
    );

    await waitFor(() => expect(result.current.error).toBe("load-fail"));
    expect(result.current.loading).toBe(false);
  });

  it("edit mode: synchronously-throwing loader maps to error instead of sticking at loading", async () => {
    const load = vi.fn().mockImplementation(() => {
      throw new Error("sync boom");
    });
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, load, loadErrorMessage: "load-fail", successPath: "/list" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe("load-fail");
  });

  it("edit mode: loadKey change reloads the new record", async () => {
    const records: Record<number, Form> = {
      1: { title: "Satu", slug: "satu" },
      2: { title: "Dua", slug: "dua" },
    };
    const load = vi.fn((id: number) => Promise.resolve(records[id]));
    const { result, rerender } = renderHook(
      ({ id }: { id: number }) =>
        useResourceForm<Form>({
          initial,
          load: () => load(id),
          loadKey: id,
          loadErrorMessage: "load-fail",
          successPath: "/list",
        }),
      { initialProps: { id: 1 } },
    );

    await waitFor(() => expect(result.current.form).toEqual(records[1]));
    rerender({ id: 2 });
    await waitFor(() => expect(result.current.form).toEqual(records[2]));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("setField updates one key", () => {
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/list" }),
    );
    act(() => result.current.setField("title", "Judul"));
    expect(result.current.form.title).toBe("Judul");
    expect(result.current.form.slug).toBe("");
  });

  it("submit: saving is true mid-flight, then navigates and clears a prior error", async () => {
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/cms/x" }),
    );

    // Seed an error so the success path's error-clear is exercised.
    await act(async () => {
      await result.current.submit(() => Promise.reject(new Error("Boom")));
    });
    expect(result.current.error).toBe("Boom");

    let resolveRun!: () => void;
    const gate = new Promise<void>((resolve) => {
      resolveRun = resolve;
    });
    const run = vi.fn().mockReturnValue(gate);

    let pending: Promise<void> | undefined;
    act(() => {
      pending = result.current.submit(run);
    });
    // Mid-flight: the save is still running.
    expect(run).toHaveBeenCalledTimes(1);
    expect(result.current.saving).toBe(true);

    await act(async () => {
      resolveRun();
      await pending;
    });

    expect(pushMock).toHaveBeenCalledWith("/cms/x");
    expect(result.current.saving).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("submit: concurrent submits collapse to a single run", async () => {
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/cms/x" }),
    );

    let resolveRun!: () => void;
    const gate = new Promise<void>((resolve) => {
      resolveRun = resolve;
    });
    const run = vi.fn().mockReturnValue(gate);

    let first: Promise<void> | undefined;
    let second: Promise<void> | undefined;
    act(() => {
      first = result.current.submit(run);
      second = result.current.submit(run);
    });
    expect(run).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveRun();
      await first;
      await second;
    });

    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(result.current.saving).toBe(false);
  });

  it("setError(null) during a save cannot re-open the submit guard", async () => {
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/cms/x" }),
    );

    let resolveRun!: () => void;
    const gate = new Promise<void>((resolve) => {
      resolveRun = resolve;
    });
    const run = vi.fn().mockReturnValue(gate);

    let first: Promise<void> | undefined;
    act(() => {
      first = result.current.submit(run);
    });
    // A consumer clearing the banner mid-save (e.g. an upload callback) must
    // not reset the machine while the request is still running.
    act(() => result.current.setError(null));
    expect(result.current.saving).toBe(true);

    let second: Promise<void> | undefined;
    act(() => {
      second = result.current.submit(run);
    });
    expect(run).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveRun();
      await first;
      await second;
    });

    expect(pushMock).toHaveBeenCalledTimes(1);
  });

  it("submit: clearing a failed save removes the message from the banner", async () => {
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/cms/x" }),
    );

    await act(async () => {
      await result.current.submit(() => Promise.reject(new Error("Boom")));
    });
    expect(result.current.error).toBe("Boom");

    act(() => result.current.setError(null));

    expect(result.current.error).toBeNull();
    expect(result.current.saving).toBe(false);
  });

  it("submit: unmount mid-save skips navigation", async () => {
    const { result, unmount } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/cms/x" }),
    );

    let resolveRun!: () => void;
    const gate = new Promise<void>((resolve) => {
      resolveRun = resolve;
    });
    const run = vi.fn().mockReturnValue(gate);

    let pending: Promise<void> | undefined;
    act(() => {
      pending = result.current.submit(run);
    });
    unmount();

    await act(async () => {
      resolveRun();
      await pending;
    });

    expect(pushMock).not.toHaveBeenCalled();
  });

  it("submit: Error messages surface, non-Errors use the fallback copy", async () => {
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/list" }),
    );

    await act(async () => {
      await result.current.submit(() => Promise.reject(new Error("Boom")));
    });
    expect(result.current.error).toBe("Boom");

    // Empty-string messages still win over the fallback (?? semantics).
    await act(async () => {
      await result.current.submit(() => Promise.reject(new Error("")));
    });
    expect(result.current.error).toBe("");

    await act(async () => {
      await result.current.submit(() => Promise.reject("nope"));
    });
    expect(result.current.error).toBe("Gagal menyimpan");
  });

  it("submit: mapSaveError overrides the message", async () => {
    const { result } = renderHook(() =>
      useResourceForm<Form>({
        initial,
        loadErrorMessage: "load-fail",
        successPath: "/list",
        mapSaveError: () => "mapped!",
      }),
    );

    await act(async () => {
      await result.current.submit(() => Promise.reject(new Error("x")));
    });
    expect(result.current.error).toBe("mapped!");
  });
});
