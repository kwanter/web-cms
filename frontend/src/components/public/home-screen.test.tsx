import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HomeScreen } from "@/components/public/home-screen";
import { PublicTranslationProvider } from "@/components/public/translation/public-translation";

import type { HomeScreenData } from "@/lib/cms-types";

const nav = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
}));

const homeData: HomeScreenData = {
  heroTitle: "Melayani Transparan",
  heroTagline: "Portal publik aktif",
  heroImage: "/assets/hero-cleaner.jpg",
  applicationSlides: [],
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
};

function sidebarCardTitles(container: HTMLElement): string[] {
  const sidebar = container.querySelector("aside.sidebar-column");
  if (!sidebar) throw new Error("home sidebar column is missing");
  return Array.from(sidebar.querySelectorAll(".surface__title")).map((title) => title.textContent ?? "");
}

describe("home screen sidebar translation widget", () => {
  beforeEach(() => {
    nav.pathname = "/";
  });

  afterEach(cleanup);

  function renderHome() {
    return render(
      <PublicTranslationProvider>
        <HomeScreen data={homeData} />
      </PublicTranslationProvider>,
    );
  }

  it("places the translation widget directly above the service hours card", () => {
    const { container } = renderHome();

    const titles = sidebarCardTitles(container);
    const translatorIndex = titles.indexOf("Terjemahan Halaman");
    const serviceHoursIndex = titles.indexOf("Jam Layanan");

    expect(translatorIndex, "the translation card must exist in the sidebar").toBeGreaterThanOrEqual(0);
    expect(serviceHoursIndex).toBeGreaterThan(0);
    expect(translatorIndex).toBe(serviceHoursIndex - 1);
  });

  it("offers the language control on the original language and fetches nothing", () => {
    const { container } = renderHome();

    expect(screen.getByRole("combobox", { name: /bahasa halaman/i })).toHaveValue("id");
    expect(container.querySelector('script[src*="gtranslate"]')).toBeNull();
  });

  it("omits the widget entirely on a draft preview route", () => {
    nav.pathname = "/preview/posts/12";

    const { container } = renderHome();

    expect(screen.queryByText("Terjemahan Halaman")).not.toBeInTheDocument();
    expect(sidebarCardTitles(container)).toEqual(["Jam Layanan", "Pengumuman MA & Badilum"]);
  });
});
