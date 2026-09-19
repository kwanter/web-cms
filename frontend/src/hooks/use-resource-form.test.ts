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

  it("setField updates one key", () => {
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/list" }),
    );
    act(() => result.current.setField("title", "Judul"));
    expect(result.current.form.title).toBe("Judul");
    expect(result.current.form.slug).toBe("");
  });

  it("submit: runs the callback, navigates and clears saving", async () => {
    const run = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/cms/x" }),
    );

    await act(async () => {
      await result.current.submit(run);
    });

    expect(run).toHaveBeenCalledTimes(1);
    expect(pushMock).toHaveBeenCalledWith("/cms/x");
    expect(result.current.saving).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it("submit: Error messages surface, non-Errors use the fallback copy", async () => {
    const { result } = renderHook(() =>
      useResourceForm<Form>({ initial, loadErrorMessage: "load-fail", successPath: "/list" }),
    );

    await act(async () => {
      await result.current.submit(() => Promise.reject(new Error("Boom")));
    });
    expect(result.current.error).toBe("Boom");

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
