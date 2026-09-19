import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/cms/dashboard/text-to-speech",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ hasRole: (role: string) => role === "admin_it" }),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return {
    ...actual,
    adminRequest: vi.fn(),
    adminUpdateSettings: vi.fn(),
  };
});

import { adminRequest, adminUpdateSettings } from "@/lib/cms-admin-client";

import TextToSpeechSettingsPage from "./page";

const PRETTY_SELECTORS = JSON.stringify([".banner", "nav"], null, 2);

const WIRE = {
  tts: [
    { key: "tts_enabled", value: "false" },
    { key: "tts_default_rate", value: "1.25" },
    { key: "tts_ignore_selectors", value: '[".banner","nav"]' },
  ],
  general: [{ key: "site_name", value: "PN Tanah Grogot" }],
};

const EXPECTED_PAYLOAD = {
  tts_enabled: "false",
  tts_provider: "browser",
  tts_default_voice: "",
  tts_default_rate: "1.25",
  tts_default_pitch: "1",
  tts_hover_enabled: "false",
  tts_hover_delay_ms: "700",
  tts_selection_enabled: "true",
  tts_max_chars: "300",
  tts_ignore_selectors: PRETTY_SELECTORS,
};

describe("TextToSpeechSettingsPage", () => {
  beforeEach(() => {
    vi.mocked(adminRequest).mockReset();
    vi.mocked(adminUpdateSettings).mockReset();
    vi.mocked(adminUpdateSettings).mockResolvedValue({ message: "ok" });
  });
  afterEach(cleanup);

  it("loads settings and renders loaded values in their controls", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    render(<TextToSpeechSettingsPage />);

    await screen.findByLabelText("Kecepatan");
    await waitFor(() => {
      expect(screen.getByLabelText("Kecepatan")).toHaveValue(1.25);
      expect(screen.getByLabelText("Selector yang diabaikan")).toHaveValue(
        PRETTY_SELECTORS,
      );
      expect(screen.getByLabelText("Aktifkan text to speech")).not.toBeChecked();
    });
  });

  it("saves the fixed tts key set with defaults fallback", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const user = userEvent.setup();

    render(<TextToSpeechSettingsPage />);

    await screen.findByLabelText("Kecepatan");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(adminUpdateSettings).toHaveBeenCalledWith(EXPECTED_PAYLOAD),
    );
  });
});
