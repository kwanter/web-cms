import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  AchievementScreen,
  HomeScreen,
  NotFoundScreen,
  SearchScreen,
  StaticPageScreen,
} from "@/components/public-pages";

describe("public page screens", () => {
  afterEach(cleanup);

  it("renders home screen with API-backed hero and quick links", () => {
    render(
      <HomeScreen
        data={{
          heroTitle: "Melayani Transparan",
          heroTagline: "Portal publik aktif",
          heroImage: "/assets/hero-cleaner.jpg",
          applicationSlides: [
            {
              title: "PTSP Online",
              href: "/ptsp-online",
              image: "/assets/quick-survei.jpg",
              description: "Layanan publik utama",
            },
          ],
          innovationBanners: [
            {
              title: "Inovasi Sidebar",
              href: "/jadwal-sidang",
              image: "/assets/quick-galeri.jpg",
              description: "Banner resmi",
            },
          ],
          sidebarSlides: [
            {
              id: "jam-kerja",
              title: "Jam Kerja",
              description: "08.00 - 16.00 WITA",
              items: [{ title: "Pelayanan PTSP aktif" }],
            },
          ],
          latestTopicTabs: [
            {
              id: "berita",
              label: "Berita",
              items: [{ title: "Berita utama", meta: "Berita" }],
            },
            {
              id: "kegiatan",
              label: "Kegiatan",
              items: [{ title: "Kegiatan utama", meta: "Kegiatan" }],
            },
            {
              id: "pengumuman",
              label: "Pengumuman",
              items: [{ title: "Pengumuman utama", meta: "Pengumuman" }],
            },
          ],
          caseStatisticsHighlights: [{ label: "Perkara Masuk", value: "148", helper: "2026-03" }],
          caseStatisticsChart: [{ label: "Perkara Masuk", value: 148, helper: "2026-03" }],
          caseStatisticGroups: { keys: [], stats: {} },
          galleryItems: [{ title: "Galeri", image: "/assets/quick-galeri.jpg" }],
          rssItems: [{ title: "RSS Placeholder" }],
          youtubeItems: [
            {
              title: "Video",
              image: "/assets/quick-galeri.jpg",
              href: "https://youtube.test/watch?v=1",
              embedUrl: "https://youtube.test/embed/1",
            },
          ],
          scheduleItems: [{ case_number: "12/Pdt.G/2026/PN.Tgt", agenda: "Persidangan", hearing_date: "2026-03-13", hearing_time: null, courtroom: "Ruang 1", parties_summary: null }],
          achievementItems: [{ title: "Aplikasi Unggulan" }],
          pengumumanItems: [{ title: "Pengumuman PTKA" }],
          surveyItems: [{ title: "SKM 2026", meta: "Indeks Kepuasan" }],
          surveyFormUrl: "/survei",
          settings: {},
          maklumatCards: [],
          ketuaGreeting: {
            enabled: false,
            title: "Pengantar Ketua",
            subtitle: "Pengadilan Negeri Tanah Grogot",
            excerpt: "",
            name: "Ketua Pengadilan Negeri Tanah Grogot",
            role: "Ketua Pengadilan Negeri Tanah Grogot",
            image: "",
            href: "/halaman/pengantar-ketua",
          },
        }}
      />,
    );

    expect(screen.getByRole("img", { name: "Banner utama Pengadilan Negeri Tanah Grogot" })).toBeInTheDocument();
    expect(screen.getByText("PTSP Online")).toBeInTheDocument();
    expect(screen.getByText("Berita utama")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Pengumuman" })).toBeInTheDocument();
    expect(screen.getByTitle("Video")).toBeInTheDocument();

    // AC-004: the Kegiatan tab sits right after Berita and, once selected,
    // lists its own items inside the shared panel.
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Berita", "Kegiatan", "Pengumuman"]);
    fireEvent.click(screen.getByRole("tab", { name: "Kegiatan" }));
    expect(screen.getByRole("tab", { name: "Kegiatan", selected: true })).toBeInTheDocument();
    expect(screen.getByText("Kegiatan utama")).toBeInTheDocument();
  });

  it("renders schedule cards with correct data", () => {
    render(
      <HomeScreen
        data={{
          heroTitle: "PN Tanah Grogot",
          heroTagline: "Portal Resmi",
          heroImage: "/assets/hero-cleaner.jpg",
          applicationSlides: [
            {
              title: "PTSP Online",
              href: "/ptsp-online",
              image: "/assets/quick-survei.jpg",
              description: "Layanan publik utama",
            },
          ],
          innovationBanners: [
            {
              title: "Inovasi Banner",
              href: "/jadwal-sidang",
              image: "/assets/quick-galeri.jpg",
              description: "Banner resmi",
            },
          ],
          sidebarSlides: [
            {
              id: "jam-kerja",
              title: "Jam Kerja",
              description: "08.00 - 16.00 WITA",
              items: [{ title: "Pelayanan PTSP aktif" }],
            },
          ],
          latestTopicTabs: [],
          caseStatisticsHighlights: [],
          caseStatisticsChart: [],
          caseStatisticGroups: { keys: [], stats: {} },
          galleryItems: [],
          rssItems: [],
          youtubeItems: [],
          scheduleItems: [
            {
              case_number: "12/Pdt.G/2026/PN.Tgt",
              agenda: "Mediasi",
              hearing_date: "2026-05-19",
              hearing_time: "09:00",
              courtroom: "Ruang Sidang 1",
              parties_summary: null,
            },
          ],
          achievementItems: [],
          pengumumanItems: [],
          surveyItems: [],
          surveyFormUrl: "/survei",
          settings: {},
          maklumatCards: [],
          ketuaGreeting: {
            enabled: false,
            title: "Pengantar Ketua",
            subtitle: "Pengadilan Negeri Tanah Grogot",
            excerpt: "",
            name: "Ketua Pengadilan Negeri Tanah Grogot",
            role: "Ketua Pengadilan Negeri Tanah Grogot",
            image: "",
            href: "/halaman/pengantar-ketua",
          },
        }}
      />
    );
    // Schedule content is loaded by the client-side JadwalSidangWidget.
    // HomeScreen should render the widget shell, not pre-render fixture items.
    expect(screen.getByText("Jadwal Sidang Terkini")).toBeInTheDocument();
    expect(screen.getByLabelText("Tanggal Sidang")).toBeInTheDocument();
  });

  it("renders static page HTML and metadata", () => {
    render(
      <StaticPageScreen
        data={{
          breadcrumb: "Halaman",
          title: "Profil Layanan",
          description: "Ringkasan layanan publik",
          metaItems: [{ label: "Slug", value: "profil-layanan" }],
          bodyHtml: "<p>Konten halaman layanan</p>",
          pdfViewerEnabled: true,
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Profil Layanan" })).toBeInTheDocument();
    expect(screen.getByText("Konten halaman layanan")).toBeInTheDocument();
    expect(screen.getByText("profil-layanan")).toBeInTheDocument();
  });

  it("upgrades a wp-tabs block into an interactive tablist (spec-feature-editor-tabs-block REQ-004)", async () => {
    render(
      <StaticPageScreen
        data={{
          breadcrumb: "Halaman",
          title: "Panduan",
          description: "",
          metaItems: [],
          bodyHtml:
            '<div class="wp-tabs" data-tabs><section class="wp-tabs__panel" data-title="Satu"><p>Isi satu</p></section><section class="wp-tabs__panel" data-title="Dua"><p>Isi dua</p></section></div>',
          pdfViewerEnabled: true,
        }}
      />,
    );

    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Satu", "Dua"]);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("Isi satu")).toBeVisible();
    expect(screen.getByText("Isi dua")).not.toBeVisible();
  });

  it("renders a dedicated pengantar ketua page variant", () => {
    render(
      <StaticPageScreen
        data={{
          variant: "ketua",
          breadcrumb: "Pengantar Ketua",
          title: "Pengantar Ketua Pengadilan Negeri Tanah Grogot",
          description: "Sambutan resmi Ketua Pengadilan Negeri Tanah Grogot.",
          metaItems: [{ label: "Halaman", value: "Resmi" }],
          bodyHtml: "<p>Selamat datang di situs resmi.</p>",
          pdfViewerEnabled: true,
        }}
      />,
    );

    expect(screen.getByText("Sambutan Pimpinan")).toBeInTheDocument();
    expect(screen.getByText("PN")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Kembali ke Beranda" })).toBeInTheDocument();
  });

  it("renders the configured chair portrait instead of the placeholder on the ketua page", () => {
    render(
      <StaticPageScreen
        data={{
          variant: "ketua",
          breadcrumb: "Pengantar Ketua",
          title: "Pengantar Ketua Pengadilan Negeri Tanah Grogot",
          description: "",
          metaItems: [],
          bodyHtml: "<p>Selamat datang di situs resmi.</p>",
          pdfViewerEnabled: true,
          ketuaProfile: {
            image: "https://api.example/storage/ketua/p.jpg",
            name: "Andi Hardiansyah",
          },
        }}
      />,
    );

    expect(screen.getByRole("img", { name: "Andi Hardiansyah" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Andi Hardiansyah" })).toBeInTheDocument();
    // The placeholder monogram only renders when no portrait is configured.
    expect(screen.queryByText("PN")).not.toBeInTheDocument();
  });

  it("renders 404 screen without embedded chrome", () => {
    render(<NotFoundScreen />);

    expect(screen.getByRole("heading", { name: "Halaman Tidak Ditemukan" })).toBeInTheDocument();
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
  });

  it("renders the configured tagline after the court name in the prestasi footer", () => {
    render(
      <AchievementScreen
        data={{
          breadcrumb: "Prestasi",
          title: "Prestasi",
          items: [],
          footerTagline: "Melayani Sepenuh Hati",
        }}
      />,
    );

    expect(
      screen.getByText("Pengadilan Negeri Tanah Grogot — Melayani Sepenuh Hati"),
    ).toBeInTheDocument();
  });

  it("renders only the court name in the prestasi footer when the tagline is blank or missing", () => {
    const { rerender } = render(
      <AchievementScreen data={{ breadcrumb: "Prestasi", title: "Prestasi", items: [] }} />,
    );

    expect(screen.getByText("Pengadilan Negeri Tanah Grogot")).toBeInTheDocument();

    rerender(
      <AchievementScreen
        data={{ breadcrumb: "Prestasi", title: "Prestasi", items: [], footerTagline: "   " }}
      />,
    );

    expect(screen.getByText("Pengadilan Negeri Tanah Grogot")).toBeInTheDocument();
    expect(screen.queryByText(/—/)).not.toBeInTheDocument();
  });

  it("renders search empty state without query", () => {
    render(
      <SearchScreen
        data={{
          breadcrumb: "Pencarian",
          title: "Pencarian lintas konten publik",
          description: "Masukkan kata kunci",
          query: "",
          hasQuery: false,
          results: [],
        }}
      />,
    );

    expect(screen.getByPlaceholderText(/cari berita/i)).toBeInTheDocument();
  });
});
