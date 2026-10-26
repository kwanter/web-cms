import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  adminRequest: vi.fn(),
  adminUpdateSettings: vi.fn(),
  adminList: vi.fn(),
  adminDelete: vi.fn(),
  adminDuplicate: vi.fn(),
  adminRestore: vi.fn(),
  replace: vi.fn(),
}));

// Transport-level mock only: the real useSettingsForm hook runs against the
// mocked adminRequest (grouped read) and adminUpdateSettings (write).
vi.mock("@/lib/cms-admin-client", () => ({
  adminRequest: mocks.adminRequest,
  adminUpdateSettings: mocks.adminUpdateSettings,
  adminList: mocks.adminList,
  adminDelete: mocks.adminDelete,
  adminDuplicate: mocks.adminDuplicate,
  adminRestore: mocks.adminRestore,
  resolveAdminAssetUrl: (path: string | null) =>
    path ? `http://cms.test${path}` : null,
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/cms/dashboard/homepage-slides",
  useRouter: () => ({ replace: mocks.replace, push: vi.fn() }),
}));

import HomepageSlidesPage from "@/app/cms/dashboard/homepage-slides/page";
import { adminRequest, adminUpdateSettings } from "@/lib/cms-admin-client";

import HomepageSliderSettings from "./homepage-slider-settings";

import type { AdminHomepageSlide, AdminPaginatedResponse } from "@/lib/cms-admin-types";

const wireSetting = (key: string, value: string, group = "homepage_slider") => ({
  key,
  value,
  group,
  is_public: true,
});

/** Grouped wire payload with an unrelated sentinel key that must never be saved. */
const groupedSettings = ({
  autoplay = "false",
  interval = "6000",
} = {}) => ({
  homepage_slider: [
    wireSetting("homepage_slider_autoplay", autoplay),
    wireSetting("homepage_slider_interval_ms", interval),
  ],
  general: [wireSetting("tagline", "Sentinel umum", "general")],
});

const slide: AdminHomepageSlide = {
  id: 7,
  media_file_id: 3,
  image_alt: "Foto kegiatan",
  title: "Slide Pembuka",
  description: "",
  button_label: null,
  button_url: null,
  sort_order: 1,
  is_active: true,
  image_url: null,
  created_at: "2026-10-01T00:00:00.000000Z",
  updated_at: "2026-10-01T00:00:00.000000Z",
};

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(adminRequest).mockResolvedValue(groupedSettings());
  vi.mocked(adminUpdateSettings).mockResolvedValue({ message: "ok" });
});

describe("HomepageSliderSettings", () => {
  it("loads the canonical false value as an unchecked switch without truthy coercion", async () => {
    vi.mocked(adminRequest).mockResolvedValue(
      groupedSettings({ autoplay: "false" }),
    );
    render(<HomepageSliderSettings />);

    const autoplay = await screen.findByRole("switch", {
      name: "Putar Otomatis",
    });
    expect(autoplay).not.toBeChecked();
    expect(autoplay).toHaveAccessibleName("Putar Otomatis");
  });

  it("loads the canonical true value as a checked switch", async () => {
    vi.mocked(adminRequest).mockResolvedValue(
      groupedSettings({ autoplay: "true" }),
    );
    render(<HomepageSliderSettings />);

    expect(await screen.findByRole("switch", { name: "Putar Otomatis" }))
      .toBeChecked();
  });

  it("loads the stored interval in milliseconds and keeps the save explicit", async () => {
    render(<HomepageSliderSettings />);

    const interval = await screen.findByRole("spinbutton", {
      name: /Interval/,
    });
    expect(interval).toHaveValue(6000);
    expect(
      screen.getByRole("button", { name: "Simpan pengaturan slider" }),
    ).toBeInTheDocument();
  });

  it("saves only the two feature keys with canonical string values", async () => {
    const user = userEvent.setup();
    render(<HomepageSliderSettings />);

    await screen.findByRole("switch", { name: "Putar Otomatis" });
    await user.click(screen.getByRole("switch", { name: "Putar Otomatis" }));
    await user.click(
      screen.getByRole("button", { name: "Simpan pengaturan slider" }),
    );

    await waitFor(() =>
      expect(adminUpdateSettings).toHaveBeenCalledTimes(1),
    );
    // Deep equality: an unrelated sentinel key would make this fail.
    expect(adminUpdateSettings).toHaveBeenCalledWith({
      homepage_slider_autoplay: "true",
      homepage_slider_interval_ms: "6000",
    });
    expect(
      await screen.findByText("Pengaturan slider berhasil disimpan."),
    ).toBeInTheDocument();
  });

  it("saves the string false when autoplay is switched off", async () => {
    vi.mocked(adminRequest).mockResolvedValue(
      groupedSettings({ autoplay: "true" }),
    );
    const user = userEvent.setup();
    render(<HomepageSliderSettings />);

    const autoplay = await screen.findByRole("switch", {
      name: "Putar Otomatis",
    });
    expect(autoplay).toBeChecked();
    await user.click(autoplay);
    await user.click(
      screen.getByRole("button", { name: "Simpan pengaturan slider" }),
    );

    await waitFor(() =>
      expect(adminUpdateSettings).toHaveBeenCalledWith({
        homepage_slider_autoplay: "false",
        homepage_slider_interval_ms: "6000",
      }),
    );
  });

  it("accepts both inclusive interval bounds", async () => {
    const user = userEvent.setup();

    vi.mocked(adminRequest).mockResolvedValue(
      groupedSettings({ interval: "5000" }),
    );
    const { unmount } = render(<HomepageSliderSettings />);
    await screen.findByRole("spinbutton", { name: /Interval/ });
    await user.click(
      screen.getByRole("button", { name: "Simpan pengaturan slider" }),
    );
    await waitFor(() =>
      expect(adminUpdateSettings).toHaveBeenCalledWith({
        homepage_slider_autoplay: "false",
        homepage_slider_interval_ms: "5000",
      }),
    );
    unmount();

    vi.mocked(adminRequest).mockResolvedValue(
      groupedSettings({ interval: "30000" }),
    );
    render(<HomepageSliderSettings />);
    await screen.findByRole("spinbutton", { name: /Interval/ });
    await user.click(
      screen.getByRole("button", { name: "Simpan pengaturan slider" }),
    );
    await waitFor(() =>
      expect(adminUpdateSettings).toHaveBeenCalledWith({
        homepage_slider_autoplay: "false",
        homepage_slider_interval_ms: "30000",
      }),
    );
  });

  it("blocks an out-of-range interval with an explicit error and keeps the typed value", async () => {
    const user = userEvent.setup();
    render(<HomepageSliderSettings />);

    const interval = await screen.findByRole("spinbutton", {
      name: /Interval/,
    });
    await user.clear(interval);
    await user.type(interval, "4000");
    await user.click(
      screen.getByRole("button", { name: "Simpan pengaturan slider" }),
    );

    expect(
      await screen.findByText(
        "Interval harus berupa bilangan bulat antara 5000 dan 30000 milidetik.",
      ),
    ).toBeInTheDocument();
    expect(adminUpdateSettings).not.toHaveBeenCalled();
    expect(interval).toHaveValue(4000);
  });

  it("rejects a fractional interval instead of silently clamping it", async () => {
    const user = userEvent.setup();
    render(<HomepageSliderSettings />);

    const interval = await screen.findByRole("spinbutton", {
      name: /Interval/,
    });
    await user.clear(interval);
    await user.type(interval, "6000.5");
    await user.click(
      screen.getByRole("button", { name: "Simpan pengaturan slider" }),
    );

    expect(
      await screen.findByText(/bilangan bulat/),
    ).toBeInTheDocument();
    expect(adminUpdateSettings).not.toHaveBeenCalled();
    expect(interval).toHaveValue(6000.5);
  });

  it("shows a load error that blocks every control until retry succeeds", async () => {
    vi.mocked(adminRequest)
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(groupedSettings());
    const user = userEvent.setup();
    render(<HomepageSliderSettings />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Gagal memuat pengaturan slider.",
    );
    const autoplay = screen.getByRole("switch", { name: "Putar Otomatis" });
    expect(autoplay).toBeDisabled();
    expect(screen.getByRole("spinbutton", { name: /Interval/ })).toBeDisabled();
    const save = screen.getByRole("button", {
      name: "Simpan pengaturan slider",
    });
    expect(save).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Coba lagi" }));

    expect(
      await screen.findByRole("switch", { name: "Putar Otomatis" }),
    ).not.toBeDisabled();
    expect(
      screen.getByRole("spinbutton", { name: /Interval/ }),
    ).not.toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Simpan pengaturan slider" }),
    ).not.toBeDisabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps edits after a failed save and succeeds on retry", async () => {
    vi.mocked(adminUpdateSettings)
      .mockRejectedValueOnce(new Error("save failed"))
      .mockResolvedValueOnce({ message: "ok" });
    const user = userEvent.setup();
    render(<HomepageSliderSettings />);

    const interval = await screen.findByRole("spinbutton", {
      name: /Interval/,
    });
    await user.clear(interval);
    await user.type(interval, "8000");
    await user.click(
      screen.getByRole("button", { name: "Simpan pengaturan slider" }),
    );

    expect(
      await screen.findByText("Gagal menyimpan pengaturan slider."),
    ).toBeInTheDocument();
    expect(interval).toHaveValue(8000);

    const save = screen.getByRole("button", {
      name: "Simpan pengaturan slider",
    });
    await user.click(save);

    expect(
      await screen.findByText("Pengaturan slider berhasil disimpan."),
    ).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: /Interval/ })).toHaveValue(
      8000,
    );
    expect(adminUpdateSettings).toHaveBeenCalledTimes(2);
    expect(adminUpdateSettings).toHaveBeenLastCalledWith({
      homepage_slider_autoplay: "false",
      homepage_slider_interval_ms: "8000",
    });
  });

  it("ignores duplicate immediate submissions while a save is pending", async () => {
    let resolveSave: (() => void) | undefined;
    vi.mocked(adminUpdateSettings).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSave = () => resolve({ message: "ok" });
        }),
    );
    const user = userEvent.setup();
    render(<HomepageSliderSettings />);

    await screen.findByRole("switch", { name: "Putar Otomatis" });
    const save = screen.getByRole("button", {
      name: "Simpan pengaturan slider",
    });
    await user.click(save);
    expect(save).toBeDisabled();
    expect(save).toHaveTextContent("Menyimpan...");
    expect(
      screen.getByRole("switch", { name: "Putar Otomatis" }),
    ).toBeDisabled();

    await user.click(save);
    resolveSave?.();

    await waitFor(() => expect(adminUpdateSettings).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText("Pengaturan slider berhasil disimpan."),
    ).toBeInTheDocument();
  });

  it("announces the loading state and blocks saving until settings arrive", async () => {
    vi.mocked(adminRequest).mockImplementation(() => new Promise(() => {}));
    render(<HomepageSliderSettings />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Memuat pengaturan slider...",
    );
    expect(
      screen.getByRole("button", { name: "Simpan pengaturan slider" }),
    ).toBeDisabled();
  });

  it("meets the 44px touch target contract on switch row, interval field, and actions", async () => {
    render(<HomepageSliderSettings />);

    const switchLabel = (
      await screen.findByRole("switch", { name: "Putar Otomatis" })
    ).closest("label");
    expect(switchLabel).toHaveClass("min-h-11");
    expect(screen.getByRole("spinbutton", { name: /Interval/ })).toHaveClass(
      "min-h-11",
    );
    expect(
      screen.getByRole("button", { name: "Simpan pengaturan slider" }),
    ).toHaveClass("min-h-11");
  });
});

describe("HomepageSliderSettings on the list page", () => {
  it("keeps list CRUD usable while the settings load fails", async () => {
    vi.mocked(adminRequest).mockRejectedValue(new Error("settings down"));
    vi.mocked(mocks.adminList).mockResolvedValue({
      data: [slide],
      meta: { total: 1, current_page: 1, last_page: 1, per_page: 15 },
    } as AdminPaginatedResponse<AdminHomepageSlide>);
    const user = userEvent.setup();
    render(<HomepageSlidesPage />);

    // The list and its CRUD survive the settings failure.
    expect(await screen.findByText("Slide Pembuka")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Hapus Slide Pembuka" }),
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Hapus Slide")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Batal" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    // The settings form still reports its own load failure.
    const alerts = screen.getAllByRole("alert");
    expect(
      alerts.some((alert) =>
        alert.textContent?.includes("Gagal memuat pengaturan slider."),
      ),
    ).toBe(true);
  });

  it("renders a working settings form even when the slide list is empty", async () => {
    vi.mocked(mocks.adminList).mockResolvedValue({
      data: [],
      meta: { total: 0, current_page: 1, last_page: 1, per_page: 15 },
    } as AdminPaginatedResponse<AdminHomepageSlide>);
    render(<HomepageSlidesPage />);

    expect(
      await screen.findByText("Tidak ada slide ditemukan."),
    ).toBeInTheDocument();
    const autoplay = await screen.findByRole("switch", {
      name: "Putar Otomatis",
    });
    expect(autoplay).not.toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Simpan pengaturan slider" }),
    ).not.toBeDisabled();
  });
});
