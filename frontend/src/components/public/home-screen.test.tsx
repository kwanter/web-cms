import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HomeScreen } from "@/components/public/home-screen";
import { PublicTranslationProvider } from "@/components/public/translation/public-translation";
import { mapGallerySection } from "@/lib/cms-mappers/home-sections";

import type { ApiHomepageResponse, HomeScreenData } from "@/lib/cms-types";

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

  it("offers the language control on the original language and fetches nothing", () => {
    const { container } = renderHome();

    expect(screen.getByRole("combobox", { name: /bahasa halaman/i })).toHaveValue("id");
    expect(container.querySelector('script[src*="gtranslate"]')).toBeNull();
  });

  it("omits translation on a draft preview while retaining configured schedules", () => {
    nav.pathname = "/preview/posts/12";

    render(
      <PublicTranslationProvider>
        <HomeScreen data={{ ...homeData, settings: {
          court_work_hours_mon_thu: "07.30 - 16.00 WITA",
          service_hours_mon_thu: "08.30 - 15.30 WITA",
        } }} />
      </PublicTranslationProvider>,
    );

    expect(screen.queryByText("Terjemahan Halaman")).not.toBeInTheDocument();
    expect(screen.getByText("07.30 - 16.00 WITA")).toBeInTheDocument();
    expect(screen.getByText("08.30 - 15.30 WITA")).toBeInTheDocument();
  });
});

// ── SK-127 public redesign: Lampiran II information architecture ─────────

const richHomeData: HomeScreenData = {
  ...homeData,
  applicationSlides: [
    { title: "PTSP Online", href: "/ptsp-online", image: "/assets/quick-survei.jpg" },
    { title: "Siakap", href: "https://sipp.example.test", image: "/assets/quick-siakap.jpg" },
    { title: "e-Court", href: "https://ecourt.example.test", image: "/assets/quick-ecourt.jpg" },
    { title: "e-Library", href: "https://elibrary.example.test", image: "/assets/quick-elibrary.jpg" },
    { title: "Televisi Peradilan", href: "https://tv.example.test", image: "/assets/quick-tv.jpg" },
    { title: "Maklumat", href: "/maklumat-pelayanan", image: "/assets/quick-maklumat.jpg" },
    { title: "Layanan Ketujuh", href: "/aplikasi", image: "/assets/quick-galeri.jpg" },
  ],
  maklumatCards: [
    {
      id: "pelayanan",
      title: "Maklumat Pelayanan",
      badge: "Standar Layanan",
      description: "Komitmen layanan resmi.",
      image: "/assets/quick-maklumat.jpg",
      href: "/maklumat-pelayanan",
      cta: "Lihat maklumat",
    },
  ],
  latestTopicTabs: [
    {
      id: "berita",
      label: "Berita",
      items: Array.from({ length: 6 }, (_, i) => ({
        title: `Berita resmi ${i + 1}`,
        meta: `${10 + i} Maret 2026 • Penulis • Berita`,
        href: `/berita/berita-${i + 1}`,
      })),
    },
    {
      id: "pengumuman",
      label: "Pengumuman",
      items: [
        { title: "Pengumuman resmi 1", meta: "01 April 2026 • Sekretaris • Pengumuman", href: "/pengumuman/p1" },
        { title: "Pengumuman resmi 2", meta: "28 Maret 2026 • Sekretaris • Pengumuman", href: "/pengumuman/p2" },
      ],
    },
    { id: "kegiatan", label: "Kegiatan", items: [{ title: "Kegiatan utama", meta: "Kegiatan", href: "/kegiatan/k1" }] },
    { id: "relaas", label: "Relaas", items: [{ title: "Relaas 1", href: "/relaas/r1" }] },
    { id: "artikel", label: "Artikel", items: [{ title: "Artikel 1", href: "/artikel/a1" }] },
  ],
  rssItems: [
    { title: "Kabar MA 1", meta: "Mahkamah Agung RI • 12 Maret 2026", href: "https://mahkamahagung.go.id/a" },
    { title: "Kabar MA 2", meta: "Mahkamah Agung RI • 11 Maret 2026", href: "https://mahkamahagung.go.id/b" },
    { title: "Kabar PT 1", meta: "Pengadilan Tinggi Kalimantan Timur • 10 Maret 2026", href: "https://pt-kaltim.go.id/a" },
  ],
  settings: {
    phone: "(0543) 21012",
    email: "pn.tanahgrogot@example.test",
    address: "Jl. Panglima Batur No. 5, Tanah Grogot",
  },
};

function renderRichHome() {
  return render(
    <PublicTranslationProvider>
      <HomeScreen data={richHomeData} />
    </PublicTranslationProvider>,
  );
}

describe("home screen Lampiran II section order", () => {
  beforeEach(() => {
    nav.pathname = "/";
  });
  afterEach(cleanup);

  it("plays the two categorized gallery videos in their own slots, ignoring photos and unrelated videos", () => {
    const photo = { title: "PTSP", media_type: "image", thumbnail_path: null, file_path: null, embed_url: null };
    const gallery = [
      photo, photo, photo, photo,
      { ...photo, title: "Berita", media_type: "video_upload", file_path: "/other.mp4" },
      { ...photo, title: "Film", video_category: "zona_integritas", media_type: "youtube_embed", embed_url: "https://youtu.be/abcdefghijk" },
      { ...photo, title: "Layanan", video_category: "ptsp", media_type: "video_upload", file_url: "https://example.org/ptsp.mp4", thumbnail_path: "/assets/ptsp.jpg" },
    ];
    const section = mapGallerySection({ gallery } as ApiHomepageResponse);
    render(
      <PublicTranslationProvider>
        <HomeScreen data={{ ...homeData, ...section }} />
      </PublicTranslationProvider>,
    );
    expect(screen.getByRole("heading", { name: "Pelayanan Terpadu Satu Pintu" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pembangunan Zona Integritas" })).toBeInTheDocument();
    const ptsp = screen.getByLabelText("Pelayanan Terpadu Satu Pintu");
    expect(ptsp).toHaveAttribute("controls");
    expect(ptsp).toHaveAttribute("src", "https://example.org/ptsp.mp4");
    expect(ptsp).toHaveAttribute("poster", "/assets/ptsp.jpg");
    expect(ptsp).toHaveAttribute("preload", "none");
    expect(screen.getByTitle("Pembangunan Zona Integritas")).toHaveAttribute(
      "src", "https://www.youtube-nocookie.com/embed/abcdefghijk",
    );
    expect(screen.queryByText("Galeri Foto/Video")).toBeNull();
  });

  it("keeps both headings without broken players when sources are missing", () => {
    renderRichHome();
    expect(screen.getAllByText("Video belum tersedia.")).toHaveLength(2);
  });

  it("orders banner before services, maklumat, news, RSS, schedule and videos", () => {
    const { container } = renderRichHome();

    const order = [
      ["services", ".public-services"],
      ["maklumat", ".maklumat-widget"],
      ["berita", ".home-news-grid"],
      ["rss", ".home-rss-groups"],
      ["jadwal", ".home-schedule-section"],
      ["videos", ".home-videos"],
    ].map(([name, selector]) => {
      const node = container.querySelector(selector);
      if (!node) throw new Error(`home section "${name}" (${selector}) is missing`);
      return node;
    });

    for (let i = 1; i < order.length; i += 1) {
      const previous = order[i - 1];
      const current = order[i];
      expect(
        previous.compareDocumentPosition(current) & Node.DOCUMENT_POSITION_FOLLOWING,
        `section ${i - 1} must appear before section ${i} in DOM order`,
      ).toBeTruthy();
    }

    // The banner is the first section of the page.
    const banner = container.querySelector(".public-banner");
    expect(banner, "the shared banner must render on the home screen").not.toBeNull();
    const firstSection = order[0];
    if (!banner || !firstSection) throw new Error("home frame sections missing");
    expect(banner.compareDocumentPosition(firstSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("places the announcement card directly below Ucapan Terkini in the sidebar", () => {
    const { container } = renderRichHome();

    const sidebar = container.querySelector("aside.sidebar-column");
    if (!sidebar) throw new Error("home sidebar is missing");
    const list = sidebar.querySelector("ul.home-announcements.home-announcements--sidebar");
    const card = list?.closest("section.surface");
    const ucapanCard = sidebar.querySelector(".ucapan-widget")?.closest("section.surface");

    expect(card).not.toBeNull();
    expect(ucapanCard?.nextElementSibling).toBe(card);
    expect(container.querySelector(".content-column .home-announcements")).toBeNull();
    expect(list?.querySelectorAll("li")).toHaveLength(2);
    expect(within(card as HTMLElement).getByRole("heading", { name: "Pengumuman" })).toBeInTheDocument();
    expect(within(card as HTMLElement).getByRole("link", { name: "Lihat semua pengumuman" })).toHaveAttribute("href", "/pengumuman");
    expect(list?.querySelectorAll(".home-announcements__date")).toHaveLength(2);
  });

  it("shows every configured service at once in the services grid", () => {
    const { container } = renderRichHome();

    const tiles = container.querySelectorAll(".public-services__grid a");
    expect(tiles).toHaveLength(7);
    expect(screen.getByText("PTSP Online")).toBeInTheDocument();
    expect(screen.getByText("Siakap")).toBeInTheDocument();
    expect(screen.getByText("e-Court")).toBeInTheDocument();
    expect(screen.getByText("Layanan Ketujuh")).toBeInTheDocument();
  });

  it("renders berita as independent visible cards and keeps only remaining topics tabbed", () => {
    renderRichHome();

    for (let i = 1; i <= 6; i += 1) {
      expect(screen.getByText(`Berita resmi ${i}`)).toBeInTheDocument();
    }
    const firstCard = screen.getByText("Berita resmi 1").closest("a");
    expect(firstCard).toHaveAttribute("href", "/berita/berita-1");

    // Berita and pengumuman are independent sections now; kegiatan stays tabbed.
    const tabs = screen.getAllByRole("tab").map((tab) => tab.textContent);
    expect(tabs).toEqual(["Kegiatan", "Relaas", "Artikel"]);
    expect(screen.getByRole("heading", { name: "Kegiatan, Relaas, dan Artikel" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Kegiatan" })).toHaveAttribute("aria-selected", "true");
  });

  it("opens Artikel next to Relaas and links to the article archive", () => {
    renderRichHome();
    fireEvent.click(screen.getByRole("tab", { name: "Relaas" }));
    fireEvent.click(screen.getByRole("tab", { name: "Artikel" }));
    expect(screen.queryByText("Relaas 1")).not.toBeInTheDocument();
    expect(screen.getByText("Artikel 1").closest("a")).toHaveAttribute("href", "/artikel/a1");
    expect(screen.getByRole("link", { name: "Lihat semua artikel" })).toHaveAttribute("href", "/artikel");
  });

  it("links every topic section to its category listing page", () => {
    renderRichHome();

    expect(screen.getByRole("link", { name: "Lihat semua berita" })).toHaveAttribute("href", "/berita");
    expect(screen.getByRole("link", { name: "Lihat semua pengumuman" })).toHaveAttribute("href", "/pengumuman");
    expect(screen.getByRole("link", { name: "Lihat semua kegiatan" })).toHaveAttribute("href", "/kegiatan");
  });

  it("keeps the category listing links when the topics have no posts", () => {
    render(
      <PublicTranslationProvider>
        <HomeScreen data={homeData} />
      </PublicTranslationProvider>,
    );

    expect(screen.getByRole("link", { name: "Lihat semua berita" })).toHaveAttribute("href", "/berita");
    expect(screen.getByRole("link", { name: "Lihat semua pengumuman" })).toHaveAttribute("href", "/pengumuman");
  });

  it("renders dated announcement entries with day and month-year blocks", () => {
    renderRichHome();

    const list = screen.getByText("Pengumuman resmi 1").closest("a");
    expect(list).toBeInTheDocument();
    expect(list).toHaveAttribute("href", "/pengumuman/p1");
    const dateblock = list?.querySelector(".home-announcements__date");
    expect(dateblock?.textContent).toContain("1");
    expect(dateblock?.textContent).toContain("Apr");
  });

  it("renders six editable source headings in configured row order, including empty feeds", () => {
    const names = ["Berita Mahkamah Agung RI", "Berita Badilum", "Pengumuman Mahkamah Agung RI", "Pengumuman Badilum", "Berita PT Nama Baru", "Pengumuman PT Nama Baru"];
    const sources = Object.fromEntries(names.map((name, index) => [name, `https://court.example/feed/${index}`]));
    const { container } = render(
      <PublicTranslationProvider>
        <HomeScreen data={{ ...homeData, settings: { rss_sources: sources }, rssItems: [{ title: "Old source fixture", meta: "Removed source", href: "https://court.example/old" }] }} />
      </PublicTranslationProvider>,
    );
    expect(Array.from(container.querySelectorAll(".home-rss-group h3"), (heading) => heading.textContent)).toEqual(names);
    expect(container.querySelectorAll(".home-rss-group .home-section-empty")).toHaveLength(6);
    expect(container.querySelector("aside .sidebar-rss-widget")).toBeNull();
    expect(screen.queryByText("Pengumuman MA & Badilum")).not.toBeInTheDocument();
  });

  it("groups the configured RSS items by their real source", () => {
    renderRichHome();

    expect(screen.getByText(/Mahkamah Agung RI/)).toBeInTheDocument();
    expect(screen.getByText(/Pengadilan Tinggi Kalimantan Timur/)).toBeInTheDocument();
    const group = screen.getByText("Kabar MA 1").closest("li");
    expect(group?.closest(".home-rss-groups")).not.toBeNull();
  });

  it("does not render the duplicate contact widget on the homepage", () => {
    const { container } = renderRichHome();
    expect(container.querySelector(".home-contact")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Kontak" })).not.toBeInTheDocument();
  });

  it("keeps missing news and announcements honest instead of fabricating entries", () => {
    render(
      <PublicTranslationProvider>
        <HomeScreen data={{ ...homeData, latestTopicTabs: [] }} />
      </PublicTranslationProvider>,
    );

    expect(screen.getByText(/belum ada berita/i)).toBeInTheDocument();
    expect(screen.getByText(/belum ada pengumuman/i)).toBeInTheDocument();
  });

  it("renders duplicated CMS entries in news, announcements and RSS without key collisions", () => {
    const dupeData: HomeScreenData = {
      ...richHomeData,
      latestTopicTabs: [
        {
          id: "berita",
          label: "Berita",
          items: [
            { title: "Berita kembar", meta: "12 Maret 2026 • Penulis • Berita", href: "/berita/kembar" },
            { title: "Berita kembar", meta: "12 Maret 2026 • Penulis • Berita", href: "/berita/kembar" },
          ],
        },
        {
          id: "pengumuman",
          label: "Pengumuman",
          items: [
            { title: "Pengumuman kembar", meta: "01 April 2026 • Sekretaris • Pengumuman", href: "/pengumuman/kembar" },
            { title: "Pengumuman kembar", meta: "01 April 2026 • Sekretaris • Pengumuman", href: "/pengumuman/kembar" },
          ],
        },
      ],
      rssItems: [
        { title: "Kabar kembar", meta: "Mahkamah Agung RI • 12 Maret 2026", href: "https://mahkamahagung.go.id/x" },
        { title: "Kabar kembar", meta: "Mahkamah Agung RI • 12 Maret 2026", href: "https://mahkamahagung.go.id/x" },
      ],
    };

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      render(
        <PublicTranslationProvider>
          <HomeScreen data={dupeData} />
        </PublicTranslationProvider>,
      );

      const keyWarnings = errorSpy.mock.calls.filter((call) =>
        String(call[0]).includes("same key"),
      );
      expect(keyWarnings, "title+href keys must be disambiguated in all home lists").toHaveLength(0);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("shows the supporting sidebar: search, configured links and visitor statistics", () => {
    const { container } = render(
      <PublicTranslationProvider>
        <HomeScreen
          data={richHomeData}
          supporting={{
            officialLinks: [{ label: "Mahkamah Agung RI", href: "https://mahkamahagung.go.id" }],
            socialLinks: [{ label: "YouTube", href: "https://youtube.test/@pn" }],
            visitorStats: { total: 150234, today: 0, week: 512, month: 4210, year: 38120 },
          }}
        />
      </PublicTranslationProvider>,
    );

    // Search submits a real GET to /pencarian?q=…
    const form = container.querySelector('form[role="search"]');
    expect(form).not.toBeNull();
    expect(form).toHaveAttribute("action", "/pencarian");
    expect(form).toHaveAttribute("method", "get");

    // Search stays before the translation card even with supporting extras.
    const titles = sidebarCardTitles(container);
    const searchIndex = titles.indexOf("Pencarian");
    const translatorIndex = titles.indexOf("Terjemahan Halaman");
    expect(searchIndex).toBeGreaterThanOrEqual(0);
    expect(searchIndex).toBeLessThan(translatorIndex);

    expect(screen.getByRole("link", { name: /Mahkamah Agung RI/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /youtube/i })).toBeInTheDocument();
    expect(screen.getByText("Statistik Pengunjung Website")).toBeInTheDocument();
  });

  it("keeps a real zero visitor statistic visible and missing ones explicit", () => {
    render(
      <PublicTranslationProvider>
        <HomeScreen
          data={richHomeData}
          supporting={{ visitorStats: { total: 150234, today: 0, week: 512, month: 4210, year: 38120 } }}
        />
      </PublicTranslationProvider>,
    );

    const todayRow = screen.getByText("Hari ini").closest("div");
    expect(todayRow?.textContent).toContain("0");
    expect(todayRow?.textContent).not.toContain("–");
  });

  it("omits supporting extras on preview routes", () => {
    nav.pathname = "/preview/posts/12";

    const { container } = render(
      <PublicTranslationProvider>
        <HomeScreen
          data={richHomeData}
          supporting={{
            officialLinks: [{ label: "Mahkamah Agung RI", href: "https://mahkamahagung.go.id" }],
            socialLinks: [{ label: "YouTube", href: "https://youtube.test/@pn" }],
            visitorStats: { total: 150234, today: 0, week: 512, month: 4210, year: 38120 },
          }}
        />
      </PublicTranslationProvider>,
    );

    expect(screen.queryByText("Statistik Pengunjung Website")).not.toBeInTheDocument();
    expect(screen.queryByText("Tautan Resmi")).not.toBeInTheDocument();
    expect(container.querySelector('form[role="search"]')).toBeNull();
    expect(container.querySelector('a[href="https://youtube.test/@pn"]')).toBeNull();
  });
});
