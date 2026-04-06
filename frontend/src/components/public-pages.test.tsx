import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  HomeScreen,
  SearchScreen,
  StaticPageScreen,
} from "@/components/public-pages";

describe("public page screens", () => {
  it("renders home screen with API-backed hero and quick links", () => {
    render(
      <HomeScreen
        data={{
          heroTitle: "Melayani Transparan",
          heroTagline: "Portal publik aktif",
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
              id: "pengumuman",
              label: "Pengumuman",
              items: [{ title: "Pengumuman utama", meta: "Pengumuman" }],
            },
          ],
          caseStatisticsHighlights: [{ label: "Perkara Masuk", value: "148", helper: "2026-03" }],
          caseStatisticsChart: [{ label: "Perkara Masuk", value: 148, helper: "2026-03" }],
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
          scheduleItems: [{ title: "12/Pdt.G/2026/PN.Tgt", meta: "13 Maret 2026" }],
          achievementItems: [{ title: "Aplikasi Unggulan" }],
          pengumumanItems: [{ title: "Pengumuman PTKA" }],
          surveyItems: [{ title: "SKM 2026", meta: "Indeks Kepuasan" }],
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Melayani Transparan" })).toBeInTheDocument();
    expect(screen.getByText("PTSP Online")).toBeInTheDocument();
    expect(screen.getByText("Berita utama")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Pengumuman" })).toBeInTheDocument();
    expect(screen.getByTitle("Video")).toBeInTheDocument();
  });

  it("renders static page HTML and metadata", () => {
    render(
      <StaticPageScreen
        data={{
          breadcrumb: "Beranda / Halaman",
          title: "Profil Layanan",
          description: "Ringkasan layanan publik",
          metaItems: [{ label: "Slug", value: "profil-layanan" }],
          bodyHtml: "<p>Konten halaman layanan</p>",
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Profil Layanan" })).toBeInTheDocument();
    expect(screen.getByText("Konten halaman layanan")).toBeInTheDocument();
    expect(screen.getByText("profil-layanan")).toBeInTheDocument();
  });

  it("renders search empty state without query", () => {
    render(
      <SearchScreen
        data={{
          breadcrumb: "Beranda / Pencarian",
          title: "Pencarian lintas konten publik",
          description: "Masukkan kata kunci",
          query: "",
          hasQuery: false,
          results: [],
        }}
      />,
    );

    expect(screen.getByText(/Ketik kata kunci pada URL/i)).toBeInTheDocument();
  });
});
