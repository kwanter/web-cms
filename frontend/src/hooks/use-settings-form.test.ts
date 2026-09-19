import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
});
