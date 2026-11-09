import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cms-admin-client", () => ({
  adminRequest: vi.fn(),
  adminUpdateSettings: vi.fn().mockResolvedValue({ message: "ok" }),
}));

import { adminRequest, adminUpdateSettings } from "@/lib/cms-admin-client";

import { useSettingsForm } from "./use-settings-form";

const WIRE = {
  general: [
    { key: "site_name", value: "PN Grogot" },
    { key: "tts_ignore_selectors", value: '["a","b"]' },
    { key: "unrelated_key", value: "x" },
  ],
};

describe("useSettingsForm", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("flattens, filters by keys, transforms and merges defaults", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    const { result } = renderHook(() =>
      useSettingsForm({
        keys: ["site_name", "tts_ignore_selectors"],
        defaults: { site_name: "Default" },
        transform: (key, value) => (key === "tts_ignore_selectors" ? `pretty:${value}` : value),
        successMessage: "ok-msg",
        errorMessage: "err-msg",
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.values).toEqual({
      site_name: "PN Grogot",
      tts_ignore_selectors: 'pretty:["a","b"]',
    });
    expect(result.current.values).not.toHaveProperty("unrelated_key");
  });

  it("accepts all keys and exposes raw when keys is omitted", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    const { result } = renderHook(() =>
      useSettingsForm({ successMessage: "ok-msg", errorMessage: "err-msg" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.values).toEqual({
      site_name: "PN Grogot",
      tts_ignore_selectors: '["a","b"]',
      unrelated_key: "x",
    });
    expect(result.current.raw).toEqual(WIRE);
  });

  it("saves exactly the managed keys with defaults fallback", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    const { result } = renderHook(() =>
      useSettingsForm({
        keys: ["site_name", "missing_key"],
        defaults: { missing_key: "fallback" },
        successMessage: "ok-msg",
        errorMessage: "err-msg",
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.save();
    });

    expect(adminUpdateSettings).toHaveBeenCalledWith({
      site_name: "PN Grogot",
      missing_key: "fallback",
    });
    expect(result.current.message).toBe("ok-msg");
  });

  it("aborts the save when validate returns a message", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    const { result } = renderHook(() =>
      useSettingsForm({
        validate: () => "invalid!",
        successMessage: "ok-msg",
        errorMessage: "err-msg",
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.save();
    });

    expect(adminUpdateSettings).not.toHaveBeenCalled();
    expect(result.current.message).toBe("invalid!");
  });

  it("maps client failures to errorMessage and load failures to loadError", async () => {
    vi.mocked(adminRequest).mockRejectedValueOnce(new Error("down"));

    const { result } = renderHook(() =>
      useSettingsForm({ successMessage: "ok-msg", errorMessage: "err-msg" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.loadError).toBe("err-msg");

    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    act(() => result.current.refetch());
    await waitFor(() => expect(result.current.loading).toBe(false));

    vi.mocked(adminUpdateSettings).mockRejectedValueOnce(new Error("nope"));
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.message).toBe("err-msg");
  });

  it("updates a single value with setValue", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    const { result } = renderHook(() =>
      useSettingsForm({ successMessage: "ok-msg", errorMessage: "err-msg" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setValue("site_name", "Baru"));
    expect(result.current.values.site_name).toBe("Baru");
  });

  it("skips the protected load until enabled", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) =>
        useSettingsForm({ enabled, successMessage: "ok-msg", errorMessage: "err-msg" }),
      { initialProps: { enabled: false } },
    );

    expect(result.current.loading).toBe(false);
    expect(adminRequest).not.toHaveBeenCalled();

    rerender({ enabled: true });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(adminRequest).toHaveBeenCalledTimes(1);
  });

  it("exposes loading immediately when authentication enables the protected read", () => {
    vi.mocked(adminRequest).mockImplementation(() => new Promise(() => {}));
    const renders: { enabled: boolean; loading: boolean }[] = [];
    const { result, rerender } = renderHook(({ enabled }) => {
      const form = useSettingsForm({ enabled, successMessage: "ok", errorMessage: "failed" });
      renders.push({ enabled, loading: form.loading });
      return form;
    }, { initialProps: { enabled: false } });

    rerender({ enabled: true });
    expect(renders.filter(({ enabled }) => enabled).every(({ loading }) => loading)).toBe(true);
    expect(result.current.loading).toBe(true);
  });

  it("uses the latest committed options when a pending load resolves without refetching", async () => {
    let resolveLoad!: (wire: typeof WIRE) => void;
    vi.mocked(adminRequest).mockImplementationOnce(() => new Promise((resolve) => { resolveLoad = resolve; }));
    const { result, rerender } = renderHook(({ suffix }) => useSettingsForm({
      keys: suffix ? ["site_name"] : ["unrelated_key"],
      defaults: { fallback: suffix },
      transform: (_key, value) => `${value}${suffix}`,
      successMessage: "ok", errorMessage: "failed",
    }), { initialProps: { suffix: "" } });
    rerender({ suffix: "!" });
    await act(async () => resolveLoad(WIRE));
    expect(result.current.values).toEqual({ fallback: "!", site_name: "PN Grogot!" });
    expect(adminRequest).toHaveBeenCalledTimes(1);
  });

  it("normalizes null wire values to empty strings", async () => {
    vi.mocked(adminRequest).mockResolvedValue({
      general: [{ key: "site_name", value: null }],
    });

    const { result } = renderHook(() =>
      useSettingsForm({ successMessage: "ok-msg", errorMessage: "err-msg" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.values.site_name).toBe("");
  });

  it("uses loadErrorMessage for load failures when provided", async () => {
    vi.mocked(adminRequest).mockRejectedValueOnce(new Error("down"));

    const { result } = renderHook(() =>
      useSettingsForm({
        successMessage: "ok-msg",
        errorMessage: "err-msg",
        loadErrorMessage: "load-msg",
      }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.loadError).toBe("load-msg");
  });

  it("blocks saving when the initial load failed", async () => {
    vi.mocked(adminRequest).mockRejectedValueOnce(new Error("down"));

    const { result } = renderHook(() =>
      useSettingsForm({ successMessage: "ok-msg", errorMessage: "err-msg" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.save();
    });

    expect(adminUpdateSettings).not.toHaveBeenCalled();
  });

  it.each([false, true])("blocks saving before a reliable snapshot exists with enabled=%s", async (enabled) => {
    vi.mocked(adminRequest).mockImplementation(() => new Promise(() => {}));
    const { result } = renderHook(() => useSettingsForm({
      enabled, defaults: { site_name: "Default" }, successMessage: "ok", errorMessage: "failed",
    }));
    await act(async () => result.current.save());
    expect(adminUpdateSettings).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(enabled);
    expect(adminRequest).toHaveBeenCalledTimes(enabled ? 1 : 0);
  });

  it("clears the previous message while a save is pending", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    const { result } = renderHook(() =>
      useSettingsForm({ successMessage: "ok-msg", errorMessage: "err-msg" }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    // First save completes and leaves its success message on screen.
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.message).toBe("ok-msg");

    // Second save: the previous message must clear while it is pending.
    let resolveUpdate!: () => void;
    vi.mocked(adminUpdateSettings).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpdate = () => resolve({ message: "ok" });
        }),
    );

    let pending!: Promise<void>;
    act(() => {
      pending = result.current.save();
    });

    expect(result.current.message).toBeNull();

    await act(async () => {
      resolveUpdate();
      await pending;
    });
    expect(result.current.message).toBe("ok-msg");
  });

  it("sends one request when save is triggered twice before the first settles", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const pendingUpdate = Promise.withResolvers<{ message: string }>();
    vi.mocked(adminUpdateSettings).mockReturnValueOnce(pendingUpdate.promise);

    const { result } = renderHook(() =>
      useSettingsForm({ successMessage: "ok-msg", errorMessage: "err-msg" }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.save();
      second = result.current.save();
    });

    expect(adminUpdateSettings).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe("pending");

    await act(async () => {
      pendingUpdate.resolve({ message: "ok" });
      await Promise.all([first, second]);
    });

    expect(result.current.status).toBe("succeeded");
    expect(result.current.message).toBe("ok-msg");
  });

  it("exposes a rejected payload as a failed status without a request", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    const { result } = renderHook(() =>
      useSettingsForm({
        successMessage: "ok-msg",
        errorMessage: "err-msg",
        validate: () => "Interval tidak valid",
      }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.save();
    });

    expect(result.current.status).toBe("failed");
    expect(result.current.message).toBe("Interval tidak valid");
    expect(adminUpdateSettings).not.toHaveBeenCalled();
  });
});
