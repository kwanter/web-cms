import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async () => {
  const { nextNavigationMock } = await import("@/test-utils/cms-page-mocks");
  return nextNavigationMock("/cms/dashboard/settings");
});

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ hasRole: (role: string) => role === "admin_it" }),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const { cmsAdminClientMock } = await import("@/test-utils/cms-page-mocks");
  return { ...(await cmsAdminClientMock()), uploadMediaFile: vi.fn() };
});

vi.mock("@/components/cms/media-library-browser", () => ({
  MediaLibraryBrowser: (props: { open: boolean; onSelect: (file: { url: string }) => void }) => (
    <div data-testid="picker-stub" data-open={String(props.open)}>
      {props.open ? (
        <button type="button" onClick={() => props.onSelect({ url: "/storage/media/hero-uploaded.jpg" })}>
          mock-pilih-berkas
        </button>
      ) : null}
    </div>
  ),
}));

import { adminRequest, adminUpdateSettings, uploadMediaFile } from "@/lib/cms-admin-client";

import SettingsPage from "./page";

const WIRE = {
  general: [
    { group: "general", key: "site_name", value: "PN Tanah Grogot", is_public: true },
    {
      group: "general",
      key: "tagline",
      value: "Melayani dengan integritas",
      is_public: true,
    },
  ],
  contact: [
    {
      group: "contact",
      key: "contact_email",
      value: "info@pn-tanahgrogot.go.id",
      is_public: true,
    },
  ],
};

const LOADED_VALUES = {
  site_name: "PN Tanah Grogot",
  tagline: "Melayani dengan integritas",
  contact_email: "info@pn-tanahgrogot.go.id",
};

describe("SettingsPage", () => {
  beforeEach(() => {
    vi.mocked(adminRequest).mockReset();
    vi.mocked(adminUpdateSettings).mockReset();
    vi.mocked(uploadMediaFile).mockReset();
    vi.mocked(adminUpdateSettings).mockResolvedValue({ message: "ok" });
  });
  afterEach(cleanup);

  it.each([
    ["hero_image", "Gambar Hero"],
    ["ketua_greeting_image", "Ketua Greeting Image"],
    ["maklumat_publik_image", "Maklumat Publik Image"],
    ["maklumat_informasi_image", "Maklumat Informasi Image"],
  ])("uploads %s and saves the selected image", async (key, label) => {
    vi.mocked(adminRequest).mockResolvedValue({ general: [{ group: "general", key, value: "/storage/old.png", is_public: true }] });
    vi.mocked(uploadMediaFile).mockResolvedValue({ url: "/storage/new.png", mime_type: "image/png" } as Awaited<ReturnType<typeof uploadMediaFile>>);
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByLabelText(label);
    await user.upload(screen.getByLabelText(`Unggah ${label}`), new File(["image"], "image.png", { type: "image/png" }));
    await waitFor(() => expect(screen.getByLabelText(label)).toHaveValue("/storage/new.png"));
    await user.click(screen.getByRole("button", { name: "Simpan Semua" }));
    await waitFor(() => expect(adminUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({ [key]: "/storage/new.png" })));
  });

  it.each(["wbk_logo", "wbbm_logo"])("uploads %s to Berkas and saves its URL", async (key) => {
    vi.mocked(adminRequest).mockResolvedValue({ general: [{ group: "general", key, value: "/storage/old.png", is_public: true }] });
    vi.mocked(uploadMediaFile).mockResolvedValue({ url: "/storage/new.png", mime_type: "image/png" } as Awaited<ReturnType<typeof uploadMediaFile>>);
    const label = key === "wbk_logo" ? "Logo WBK" : "Logo WBBM";
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByLabelText(label);
    await user.upload(screen.getByLabelText(`Unggah ${label}`), new File(["image"], "logo.png", { type: "image/png" }));
    await waitFor(() => expect(screen.getByLabelText(label)).toHaveValue("/storage/new.png"));
    await user.click(screen.getByRole("button", { name: "Simpan Semua" }));
    await waitFor(() => expect(adminUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({ [key]: "/storage/new.png" })));
  });

  it("retains the previous logo when upload fails", async () => {
    vi.mocked(adminRequest).mockResolvedValue({ general: [{ group: "general", key: "wbk_logo", value: "/storage/old.png", is_public: true }] });
    vi.mocked(uploadMediaFile).mockRejectedValue(new Error("upload failed"));
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByLabelText("Logo WBK");
    await user.upload(screen.getByLabelText("Unggah Logo WBK"), new File(["image"], "logo.png", { type: "image/png" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/gagal mengunggah/i);
    expect(screen.getByLabelText("Logo WBK")).toHaveValue("/storage/old.png");
  });

  it("rejects a non-image logo without uploading or changing the existing value", async () => {
    vi.mocked(adminRequest).mockResolvedValue({ general: [{ group: "general", key: "wbk_logo", value: "/storage/old.png", is_public: true }] });
    render(<SettingsPage />);
    await screen.findByLabelText("Logo WBK");
    fireEvent.change(screen.getByLabelText("Unggah Logo WBK"), {
      target: { files: [new File(["document"], "document.pdf", { type: "application/pdf" })] },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(/JPEG, PNG atau WebP/i);
    expect(uploadMediaFile).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Logo WBK")).toHaveValue("/storage/old.png");
  });

  it("rejects a logo when the server detects a different non-image type", async () => {
    vi.mocked(adminRequest).mockResolvedValue({ general: [{ group: "general", key: "wbk_logo", value: "/storage/old.png", is_public: true }] });
    vi.mocked(uploadMediaFile).mockResolvedValue({ url: "/storage/file.pdf", mime_type: "application/pdf" } as Awaited<ReturnType<typeof uploadMediaFile>>);
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByLabelText("Logo WBK");
    await user.upload(screen.getByLabelText("Unggah Logo WBK"), new File(["document"], "fake.png", { type: "image/png" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/JPEG, PNG atau WebP/i);
    expect(screen.getByLabelText("Logo WBK")).toHaveValue("/storage/old.png");
  });

  it("does not overwrite a newer logo choice when an earlier upload finishes", async () => {
    vi.mocked(adminRequest).mockResolvedValue({ general: [{ group: "general", key: "wbk_logo", value: "/storage/old.png", is_public: true }] });
    let finish!: (file: Awaited<ReturnType<typeof uploadMediaFile>>) => void;
    vi.mocked(uploadMediaFile).mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByLabelText("Logo WBK");
    await user.upload(screen.getByLabelText("Unggah Logo WBK"), new File(["image"], "logo.png", { type: "image/png" }));
    fireEvent.change(screen.getByLabelText("Logo WBK"), { target: { value: "/storage/newer.png" } });
    await act(async () => finish({ url: "/storage/old-upload.png", mime_type: "image/png" } as Awaited<ReturnType<typeof uploadMediaFile>>));
    await waitFor(() => expect(screen.getByLabelText("Logo WBK")).toHaveValue("/storage/newer.png"));
  });

  it("keeps the newest upload when uploads finish out of order", async () => {
    vi.mocked(adminRequest).mockResolvedValue({ general: [{ group: "general", key: "wbk_logo", value: "/storage/old.png", is_public: true }] });
    let finishFirst!: (file: Awaited<ReturnType<typeof uploadMediaFile>>) => void;
    let finishSecond!: (file: Awaited<ReturnType<typeof uploadMediaFile>>) => void;
    vi.mocked(uploadMediaFile)
      .mockReturnValueOnce(new Promise((resolve) => { finishFirst = resolve; }))
      .mockReturnValueOnce(new Promise((resolve) => { finishSecond = resolve; }));
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByLabelText("Logo WBK");
    await user.upload(screen.getByLabelText("Unggah Logo WBK"), new File(["one"], "one.png", { type: "image/png" }));
    await user.upload(screen.getByLabelText("Unggah Logo WBK"), new File(["two"], "two.png", { type: "image/png" }));
    expect(screen.getByRole("button", { name: "Simpan Semua" })).toBeDisabled();
    finishSecond({ url: "/storage/two.png", mime_type: "image/png" } as Awaited<ReturnType<typeof uploadMediaFile>>);
    await waitFor(() => expect(screen.getByLabelText("Logo WBK")).toHaveValue("/storage/two.png"));
    await act(async () => finishFirst({ url: "/storage/one.png", mime_type: "image/png" } as Awaited<ReturnType<typeof uploadMediaFile>>));
    expect(screen.getByLabelText("Logo WBK")).toHaveValue("/storage/two.png");
  });

  it("edits six named RSS feeds without dropping additional sources", async () => {
    const sources = {
      "Berita Mahkamah Agung RI": "https://court.example/ma-news",
      "Berita Badilum": "https://court.example/badilum-news",
      "Pengumuman Mahkamah Agung RI": "https://court.example/ma-announcements",
      "Pengumuman Badilum": "https://court.example/badilum-announcements",
      "Berita PT Samarinda": "https://court.example/pt-news",
      "Pengumuman PT Samarinda": "https://court.example/pt-announcements",
      "Sumber tambahan": "https://court.example/extra",
    };
    vi.mocked(adminRequest).mockResolvedValue({ integrations: [
      { group: "integrations", key: "rss_sources", value: JSON.stringify(sources), is_public: true },
    ] });
    render(<SettingsPage />);

    expect(await screen.findByLabelText("Berita Mahkamah Agung")).toHaveValue(sources["Berita Mahkamah Agung RI"]);
    expect(screen.getByLabelText("Berita Badilum")).toHaveValue(sources["Berita Badilum"]);
    expect(screen.getByLabelText("Pengumuman Mahkamah Agung")).toHaveValue(sources["Pengumuman Mahkamah Agung RI"]);
    expect(screen.getByLabelText("Pengumuman Badilum")).toHaveValue(sources["Pengumuman Badilum"]);
    expect(screen.getByLabelText("Berita PT")).toHaveValue(sources["Berita PT Samarinda"]);
    expect(screen.getByLabelText("Pengumuman PT")).toHaveValue(sources["Pengumuman PT Samarinda"]);
    fireEvent.change(screen.getByLabelText("Berita PT"), { target: { value: "https://court.example/updated" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Semua" }));

    await waitFor(() => expect(adminUpdateSettings).toHaveBeenCalledTimes(1));
    const saved = JSON.parse(vi.mocked(adminUpdateSettings).mock.calls[0][0].rss_sources);
    expect(saved).toEqual({ ...sources, "Berita PT Samarinda": "https://court.example/updated" });
  });

  it("saves unrelated settings without replacing unrecognized RSS sources", async () => {
    const sources = { "Custom source": "https://court.example/custom" };
    vi.mocked(adminRequest).mockResolvedValue({ integrations: [
      { group: "integrations", key: "rss_sources", value: JSON.stringify(sources), is_public: true },
      { group: "integrations", key: "site_name", value: "Original", is_public: true },
    ] });
    render(<SettingsPage />);

    expect(await screen.findByText(/sumber RSS.*tidak dapat dikenali/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Site Name"), { target: { value: "Updated" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Semua" }));
    await waitFor(() => expect(adminUpdateSettings).toHaveBeenCalledTimes(1));
    expect(vi.mocked(adminUpdateSettings).mock.calls[0][0]).toEqual({ site_name: "Updated" });
  });

  it("edits court schedules independently without overwriting the PTSP schedule", async () => {
    const keys = ["court_work_hours_mon_thu", "court_break_hours_mon_thu", "court_work_hours_fri", "court_break_hours_fri"];
    vi.mocked(adminRequest).mockResolvedValue({ contact: [
      ...keys.map((key) => ({ key, value: "", is_public: true })),
      { key: "service_hours_fri", value: "08.00 - 16.00 WITA", is_public: true },
    ] });
    render(<SettingsPage />);
    fireEvent.change(await screen.findByLabelText("Jam Kerja Pengadilan Senin-Kamis"), { target: { value: "07.30 - 16.00 WITA" } });
    expect(screen.getByLabelText("Jam Istirahat Pengadilan Senin-Kamis")).toHaveValue("");
    expect(screen.getByLabelText("Jam Kerja Pengadilan Jumat")).toHaveValue("");
    expect(screen.getByLabelText("Jam Istirahat Pengadilan Jumat")).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: "Simpan Semua" }));
    await waitFor(() => expect(adminUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({
      court_work_hours_mon_thu: "07.30 - 16.00 WITA",
      service_hours_fri: "08.00 - 16.00 WITA",
    })));
  });

  it.each(["wbk_logo", "wbbm_logo"])("offers the media picker for optional %s", async (key) => {
    vi.mocked(adminRequest).mockResolvedValue({
      general: [{ group: "general", key, value: "", is_public: true }],
    });
    render(<SettingsPage />);
    expect(await screen.findByLabelText(key === "wbk_logo" ? "Logo WBK" : "Logo WBBM")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Pilih dari Berkas" })).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("loads settings and renders a loaded value in its input", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    render(<SettingsPage />);

    expect(await screen.findByLabelText("Site Name")).toHaveValue("PN Tanah Grogot");
    expect(screen.getByLabelText("Site Tagline")).toHaveValue("Melayani dengan integritas");
  });

  it("renders the berkas picker and preview for image settings", async () => {
    vi.mocked(adminRequest).mockResolvedValue({
      general: [
        {
          group: "general",
          key: "hero_image",
          value: "https://api.pn.example/storage/hero/old.jpg",
          is_public: true,
        },
      ],
    });

    render(<SettingsPage />);

    expect(await screen.findByLabelText("Gambar Hero")).toHaveValue(
      "https://api.pn.example/storage/hero/old.jpg",
    );
    expect(screen.getByRole("button", { name: "Pilih dari Berkas" })).toBeInTheDocument();
    expect(screen.getByAltText("Pratinjau Gambar Hero").getAttribute("src")).toContain(
      "/storage/hero/old.jpg",
    );
  });

  it("fills the setting from a berkas selection and saves it", async () => {
    vi.mocked(adminRequest).mockResolvedValue({
      general: [
        { group: "general", key: "hero_image", value: "", is_public: true },
      ],
    });
    render(<SettingsPage />);

    await screen.findByLabelText("Gambar Hero");
    fireEvent.click(screen.getByRole("button", { name: "Pilih dari Berkas" }));
    await screen.findByTestId("picker-stub");
    fireEvent.click(screen.getByRole("button", { name: "mock-pilih-berkas" }));
    await waitFor(() =>
      expect(screen.getByLabelText("Gambar Hero")).toHaveValue("/storage/media/hero-uploaded.jpg"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Simpan Semua" }));
    await waitFor(() =>
      expect(adminUpdateSettings).toHaveBeenCalledWith(
        expect.objectContaining({ hero_image: "/storage/media/hero-uploaded.jpg" }),
      ),
    );
  });

  it("keeps plain settings without a berkas picker", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);

    render(<SettingsPage />);

    await screen.findByLabelText("Site Name");
    expect(screen.queryByRole("button", { name: "Pilih dari Berkas" })).not.toBeInTheDocument();
  });

  it("renders the SIPP sync toggles as switches", async () => {
    vi.mocked(adminRequest).mockResolvedValue({
      integrations: [
        { group: "integrations", key: "sipp_schedule_sync_enabled", value: "true", is_public: false },
        { group: "integrations", key: "sipp_statistics_sync_enabled", value: "true", is_public: false },
      ],
    });

    render(<SettingsPage />);

    expect(
      await screen.findByRole("switch", { name: /Sinkronisasi Jadwal SIPP/i }),
    ).toBeChecked();
    expect(
      screen.getByRole("switch", { name: /Sinkronisasi Statistik Perkara/i }),
    ).toBeChecked();
  });

  it("saves a toggled-off switch as the string false", async () => {
    vi.mocked(adminRequest).mockResolvedValue({
      integrations: [
        { group: "integrations", key: "sipp_schedule_sync_enabled", value: "true", is_public: false },
      ],
    });
    const user = userEvent.setup();

    render(<SettingsPage />);

    const scheduleSwitch = await screen.findByRole("switch", { name: /Sinkronisasi Jadwal SIPP/i });
    await user.click(scheduleSwitch);

    expect(scheduleSwitch).not.toBeChecked();

    await user.click(screen.getByRole("button", { name: "Simpan Semua" }));
    await waitFor(() =>
      expect(adminUpdateSettings).toHaveBeenCalledWith(
        expect.objectContaining({ sipp_schedule_sync_enabled: "false" }),
      ),
    );
  });

  it("saves the full loaded values map from Simpan Semua", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const user = userEvent.setup();

    render(<SettingsPage />);

    await screen.findByLabelText("Site Name");
    await user.click(screen.getByRole("button", { name: "Simpan Semua" }));

    await waitFor(() =>
      expect(adminUpdateSettings).toHaveBeenCalledWith(LOADED_VALUES),
    );
  });

  it("saves edited input values", async () => {
    vi.mocked(adminRequest).mockResolvedValue(WIRE);
    const user = userEvent.setup();

    render(<SettingsPage />);

    const siteName = await screen.findByLabelText("Site Name");
    await user.clear(siteName);
    await user.type(siteName, "PN Baru");
    await user.click(screen.getByRole("button", { name: "Simpan Semua" }));

    await waitFor(() =>
      expect(adminUpdateSettings).toHaveBeenCalledWith({
        ...LOADED_VALUES,
        site_name: "PN Baru",
      }),
    );
  });

  it("shows the load-failure message and disables saving when the load fails", async () => {
    vi.mocked(adminRequest).mockRejectedValue(new Error("HTTP 500"));

    render(<SettingsPage />);

    expect(await screen.findByText("Gagal memuat pengaturan.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Simpan Semua" })).toBeDisabled();
  });
});
