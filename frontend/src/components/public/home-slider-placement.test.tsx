import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HomeScreen } from "@/components/public/home-screen";
import { PublicTranslationProvider } from "@/components/public/translation/public-translation";

import type { HomeScreenData } from "@/lib/cms-types";

const nav = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
}));

const placementData: HomeScreenData = {
  heroTitle: "Melayani Transparan",
  heroTagline: "Portal publik aktif",
  heroImage: "/assets/hero-cleaner.jpg",
  applicationSlides: [
    { title: "PTSP Online", href: "/ptsp-online", image: "/assets/quick-ptsp.jpg" },
    { title: "Siakap", href: "https://sipp.example.test", image: "/assets/quick-siakap.jpg" },
  ],
  innovationBanners: [],
  sidebarSlides: [],
  latestTopicTabs: [],
  caseStatisticsHighlights: [],
  caseStatisticsChart: [],
  caseStatisticGroups: { keys: [], stats: {} },
  galleryItems: [],
  rssItems: [],
  youtubeItems: [],
  scheduleItems: [],
  achievementItems: [],
  pengumumanItems: [],
  surveyItems: [],
  surveyFormUrl: "",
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
  homepageSlider: {
    autoplay: true,
    intervalMs: 6000,
    items: [
      {
        id: 1,
        imageUrl: "/storage/slides/panggilan.jpg",
        imageAlt: "Foto gedung sidang",
        title: "Pemanggilan Para Pihak",
        description: "Sidang paripurna dibuka untuk umum.",
        buttonLabel: "Baca selengkapnya",
        buttonUrl: "/pengumuman/panggilan",
      },
      {
        id: 2,
        imageUrl: "/storage/slides/kedua.jpg",
        imageAlt: "Foto kedua",
        title: "Slide kedua tidak dirender statis",
        description: "Belum aktif pada paket ini.",
        buttonLabel: null,
        buttonUrl: null,
      },
    ],
  },
};

describe("home screen slider placement (Packet 1E)", () => {
  beforeEach(() => {
    nav.pathname = "/";
  });
  afterEach(cleanup);

  function renderHome() {
    return render(
      <PublicTranslationProvider>
        <HomeScreen data={placementData} />
      </PublicTranslationProvider>,
    );
  }

  it("orders banner before slider before services in DOM", () => {
    const { container } = renderHome();

    const banner = container.querySelector(".public-banner");
    if (!banner) throw new Error("the shared banner must render on the home screen");
    const slider = screen.getByRole("region", { name: "Informasi beranda" });
    const services = container.querySelector(".public-services");
    if (!services) throw new Error("the services grid must render on the home screen");
    expect(banner.nextElementSibling).toBe(slider);
    expect(slider.nextElementSibling).toBe(services);

    expect(
      banner.compareDocumentPosition(slider) & Node.DOCUMENT_POSITION_FOLLOWING,
      "the slider must appear immediately after the banner",
    ).toBeTruthy();
    expect(
      slider.compareDocumentPosition(services) & Node.DOCUMENT_POSITION_FOLLOWING,
      "the services grid must appear after the slider",
    ).toBeTruthy();
  });

  it("keeps exactly one h1 and one banner while the slider renders the first slide only", () => {
    const { container } = renderHome();

    const headings = container.querySelectorAll("h1");
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Pengadilan Negeri Tanah Grogot");
    expect(container.querySelectorAll(".public-banner")).toHaveLength(1);

    expect(screen.getByRole("heading", { level: 2, name: "Pemanggilan Para Pihak" })).toBeInTheDocument();
    expect(screen.queryByText("Slide kedua tidak dirender statis")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Baca selengkapnya" })).toHaveAttribute(
      "href",
      "/pengumuman/panggilan",
    );
  });

  it("leaves the existing services grid unchanged", () => {
    renderHome();

    const tiles = document.querySelectorAll(".public-services__grid a");
    expect(tiles).toHaveLength(2);
    expect(screen.getByText("PTSP Online")).toBeInTheDocument();
    expect(screen.getByText("Siakap")).toBeInTheDocument();
  });
});
