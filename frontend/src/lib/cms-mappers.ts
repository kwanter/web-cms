import { resolveBrowserMediaUrl } from "@/lib/api-config";

/**
 * AUD-36: remote data feeds (YouTube sync, gallery, settings) can carry
 * attacker-influenced URLs. React does not block `javascript:` in href and
 * iframes are not covered by CSP navigation rules, so validate every
 * remote-derived URL before it reaches a component.
 *
 * - Non-http(s) schemes (javascript:, data:, vbscript:) are dropped.
 * - `embed` mode additionally restricts the host to known media providers.
 */
const EMBED_HOSTS = new Set([
  "www.youtube.com",
  "youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "player.vimeo.com",
]);

function safeRemoteUrl(
  value: string | null | undefined,
  { embed = false }: { embed?: boolean } = {},
): string | null {
  if (!value) return null;

  try {
    const url = new URL(value, "https://aud.invalid");
    if (url.origin === "https://aud.invalid") return null; // relative URL
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (embed && !EMBED_HOSTS.has(url.hostname.toLowerCase())) return null;

    return url.toString();
  } catch {
    return null;
  }
}

import type {
  ApiApplication,
  ApiCaseStatistic,
  ApiGalleryItem,
  ApiHomepageResponse,
  ApiMenu,
  ApiNavigationResponse,
  ApiPageDetailResponse,
  ApiPost,
  ApiPostDetailResponse,
  ApiSippSchedule,
  ApiSearchResponse,
  ApiSurvey,
  ApplicationsScreenData,
  ChartDatum,
  ChromeViewModel,
  ContactScreenData,
  GalleryItemCard,
  GalleryScreenData,
  GroupedStats,
  HomeScreenData,
  ListingScreenData,
  ListItem,
  MaklumatCard,
  KetuaGreeting,
  MaklumatScreenData,
  MediaCard,
  MediaGalleryItem,
  MenuItem,
  ScheduleScreenData,
  PostDetailScreenData,
  QuickLink,
  SearchScreenData,
  SidebarSlide,
  SippScheduleItem,
  SiteSettingsView,
  StaticPageScreenData,
  StatItem,
  StatisticsScreenData,
  SurveyScreenData,
  TopicTab,
  VideoCard,
} from "@/lib/cms-types";

/**
 * Maps CMS API responses to view models for the frontend.
 *
 * This module transforms raw API data from the Laravel backend into
 * structured view models consumed by React components. It handles:
 * - Site settings extraction and normalization
 * - Navigation tree transformation
 * - Post/page content mapping
 * - Media asset URL resolution
 * - Statistics data formatting for charts
 *
 * @module cms-mappers
 */

/** Fallback images for quick link cards when no icon is provided. */
const quickLinkFallbackImages = [
  "/assets/quick-informasi-perkara.jpg",
  "/assets/quick-maklumat.jpg",
  "/assets/quick-galeri.jpg",
  "/assets/quick-survei.jpg",
];

const galleryFallbackImages = [
  "/assets/quick-galeri.jpg",
  "/assets/quick-maklumat.jpg",
  "/assets/quick-informasi-perkara.jpg",
  "/assets/hero-cleaner.jpg",
];

function getStringSetting(
  settings: Record<string, unknown> | undefined,
  key: string,
  fallback = "",
) {
  const value = settings?.[key];

  return typeof value === "string" ? value : fallback;
}

function getRecordSetting(
  settings: Record<string, unknown> | undefined,
  key: string,
): Record<string, string> {
  const value = settings?.[key];

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).flatMap(([entryKey, entryValue]) =>
      typeof entryValue === "string" ? [[entryKey, entryValue]] : [],
    ),
  );
}

function getBooleanSetting(settings: Record<string, unknown> | undefined, key: string, fallback: boolean) {
  const value = settings?.[key];
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value === "true" || value === "1";
  return fallback;
}

function getNumberSetting(settings: Record<string, unknown> | undefined, key: string, fallback: number) {
  const value = settings?.[key];
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function getStringArraySetting(settings: Record<string, unknown> | undefined, key: string, fallback: string[]) {
  const value = settings?.[key];
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  return fallback;
}

export function stripHtml(html: string | null | undefined) {
  return (html ?? "")
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function decodeBasicHtmlEntities(text: string) {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_match, code: string) => String.fromCodePoint(Number.parseInt(code, 16)));
}

function toPlainExcerpt(primary: string | null | undefined, fallback?: string | null, maxLength = 160) {
  const source = primary?.trim() ? primary : fallback;
  const text = decodeBasicHtmlEntities(stripHtml(source))
    .replace(/\s+/g, " ")
    .trim();

  if (text.length <= maxLength) return text;

  const clipped = text.slice(0, maxLength).replace(/\s+\S*$/, "").trim();
  return `${clipped || text.slice(0, maxLength).trim()}…`;
}

function formatDate(value: string | null | undefined) {
  if (!value) {
    return "Belum dipublikasikan";
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

function categoryLabel(category: string | null | undefined) {
  switch (category) {
    case "berita":
      return "Berita";
    case "pengumuman":
      return "Pengumuman";
    case "prestasi":
      return "Prestasi";
    case "ucapan":
      return "Ucapan";
    case "maklumat":
      return "Maklumat";
    case "lelang":
      return "Lelang";
    case "relaas":
      return "Relaas";
    case "page":
      return "Halaman";
    case "application":
      return "Aplikasi";
    case "pidana":
      return "Pidana";
    case "perdata":
      return "Perdata";
    case "mahkamah_agung":
      return "Mahkamah Agung";
    case "pn":
      return "Pengadilan Negeri";
    case "layanan":
      return "Layanan";
    case "inovasi_internal":
      return "Inovasi Internal";
    case "artikel":
      return "Artikel";
    case "liputan":
      return "Liputan";
    case "kegiatan":
      return "Kegiatan";
    default:
      return "Konten";
  }
}

function resolvePublicMedia(path: string | null | undefined, fallback: string) {
  return resolveBrowserMediaUrl(path) ?? fallback;
}

function mapMenu(menu: ApiMenu): MenuItem {
  return {
    label: menu.label,
    href: menu.url || "/",
    target: menu.target ?? "_self",
    children: (menu.children ?? []).map(mapMenu),
  };
}

function mapPostMeta(post: ApiPost) {
  return [formatDate(post.published_at ?? post.created_at), post.author?.name, categoryLabel(post.type_category)]
    .filter(Boolean)
    .join(" • ");
}

function categoryRoute(category: string | null | undefined) {
  switch (category) {
    case "pengumuman":
      return "/pengumuman";
    case "prestasi":
      return "/prestasi";
    case "ucapan":
      return "/ucapan";
    case "lelang":
      return "/lelang";
    case "relaas":
      return "/relaas";
    case "maklumat":
      return "/maklumat-pelayanan";
    case "artikel":
      return "/artikel";
    case "liputan":
      return "/liputan";
    case "kegiatan":
      return "/kegiatan";
    default:
      return "/berita";
  }
}

function mapHomepageKetuaGreeting(settings: Record<string, unknown> | undefined): KetuaGreeting {
  return {
    enabled: getBooleanSetting(settings, "ketua_greeting_enabled", true),
    title: getStringSetting(settings, "ketua_greeting_title", "Pengantar Ketua"),
    subtitle: getStringSetting(settings, "ketua_greeting_subtitle", "Pengadilan Negeri Tanah Grogot"),
    excerpt: getStringSetting(
      settings,
      "ketua_greeting_excerpt",
      "Selamat datang di situs resmi Pengadilan Negeri Tanah Grogot. Melalui kanal ini kami berkomitmen menghadirkan informasi layanan peradilan yang terbuka, akuntabel, dan mudah diakses masyarakat.",
    ),
    name: getStringSetting(settings, "ketua_greeting_name", "Ketua Pengadilan Negeri Tanah Grogot"),
    role: getStringSetting(settings, "ketua_greeting_role", "Ketua Pengadilan Negeri Tanah Grogot"),
    image: getStringSetting(settings, "ketua_greeting_image", "")
      ? resolvePublicMedia(getStringSetting(settings, "ketua_greeting_image", ""), "")
      : "",
    href: getStringSetting(settings, "ketua_greeting_href", "/halaman/pengantar-ketua"),
  };
}

function mapPostListItem(post: ApiPost, prefix = "/berita"): ListItem {
  const href =
    post.post_type === "page"
      ? `/halaman/${post.slug}`
      : `${(prefix || categoryRoute(post.type_category))}/${post.slug}`.replace("//", "/");

  return {
    title: post.title,
    description: toPlainExcerpt(post.excerpt, post.content, 160),
    meta: mapPostMeta(post),
    href,
    image: post.featured_image_path ?? undefined,
  };
}

function mapApplicationListItem(application: ApiApplication): ListItem {
  return {
    title: application.name,
    description: application.description ?? "Layanan digital resmi.",
    badge: application.location === "homepage" ? "Unggulan" : categoryLabel(application.category),
    href: application.url_link,
  };
}

function mapCaseStatItem(item: ApiCaseStatistic): StatItem {
  return {
    label: item.classification,
    value: String(item.sisa),
    helper: `${item.period} • ${categoryLabel(item.case_type)}`,
  };
}

function mapCaseChartDatum(item: ApiCaseStatistic): ChartDatum {
  return {
    label: item.classification,
    value: item.perkara_masuk,
    helper: `${item.period} • ${categoryLabel(item.case_type)}`,
  };
}

function groupHighlightsByCaseType(highlights: ApiCaseStatistic[]): GroupedStats {
  const stats: Record<string, ApiCaseStatistic[]> = {};
  for (const item of highlights) {
    const key = item.case_type;
    if (!stats[key]) stats[key] = [];
    stats[key].push(item);
  }
  const keys = Object.keys(stats).filter((k) => stats[k].length > 0);
  return { keys, stats };
}

function mapApplicationSlide(application: ApiApplication, index: number): QuickLink {
  return {
    title: application.name,
    href: application.url_link,
    image: resolvePublicMedia(
      application.banner_path ?? application.icon_path,
      quickLinkFallbackImages[index % quickLinkFallbackImages.length],
    ),
    description: application.description ?? "Layanan digital resmi dari PN Tanah Grogot.",
    badge: categoryLabel(application.category),
    target: application.url_link.startsWith("http") ? "_blank" : "_self",
  };
}

function mapTopicTab(id: string, label: string, posts: ApiPost[] | undefined): TopicTab | null {
  const items = (posts ?? []).map((post) => mapPostListItem(post, categoryRoute(post.type_category)));

  if (items.length === 0) {
    return null;
  }

  return {
    id,
    label,
    items,
  };
}

function mapSidebarSlide(
  id: string,
  title: string,
  items: ListItem[],
  description?: string,
): SidebarSlide | null {
  if (!description && items.length === 0) {
    return null;
  }

  return {
    id,
    title,
    description,
    items,
  };
}

const maklumatFallbackImage = "/assets/quick-maklumat.jpg";

function mapMaklumatCard(post: ApiPost): MaklumatCard {
  const href = `${categoryRoute(post.type_category)}/${post.slug}`.replace("//", "/");

  return {
    id: post.id,
    title: post.title,
    image: resolveBrowserMediaUrl(post.featured_image_path) ?? maklumatFallbackImage,
    href,
    description: post.excerpt ?? undefined,
    cta: "Baca maklumat",
  };
}

function mapHomepageMaklumatCards(
  settings: Record<string, unknown> | undefined,
  maklumatPosts?: ApiPost[],
): MaklumatCard[] {
  const officialCards: MaklumatCard[] = [
    {
      id: "pelayanan",
      title: "Maklumat Pelayanan",
      badge: "Standar Layanan",
      description: "Komitmen memberikan layanan peradilan yang cepat, sederhana, transparan, dan akuntabel bagi masyarakat.",
      image: resolvePublicMedia(getStringSetting(settings, "maklumat_publik_image", ""), maklumatFallbackImage),
      href: "/maklumat-pelayanan",
      cta: "Lihat maklumat",
    },
    {
      id: "informasi",
      title: "Maklumat Pelayanan Informasi",
      badge: "Layanan Informasi",
      description: "Komitmen keterbukaan informasi publik melalui layanan yang mudah diakses dan bertanggung jawab.",
      image: resolvePublicMedia(getStringSetting(settings, "maklumat_informasi_image", ""), "/assets/quick-informasi-perkara.jpg"),
      href: "/maklumat-pelayanan",
      cta: "Lihat informasi",
    },
  ];

  if (officialCards.length > 0) {
    return officialCards;
  }

  return (maklumatPosts ?? []).slice(0, 2).map(mapMaklumatCard);
}

/**
 * Maps homepage and navigation API data to the Chrome view model.
 *
 * The Chrome view model contains site-wide UI elements including header/footer
 * navigation, site settings, and visitor statistics displayed in the footer.
 *
 * @param homepage - Homepage API response containing settings and visitor stats
 * @param navigation - Navigation API response with header and footer menus
 * @returns Chrome view model for site-wide UI components
 */
export function mapChromeViewModel(
  homepage: ApiHomepageResponse | null,
  navigation: ApiNavigationResponse,
): ChromeViewModel {
  const settings = homepage?.settings;
  const visitorStats = homepage?.visitor_stats ?? {
    total: 0,
    today: 0,
    week: 0,
    month: 0,
    year: 0,
  };

  const settingsView: SiteSettingsView = {
    title: getStringSetting(settings, "site_title", "Pengadilan Negeri Tanah Grogot"),
    formalTitle: getStringSetting(
      settings,
      "formal_title",
      "Mahkamah Agung Republik Indonesia",
    ),
    tagline: getStringSetting(
      settings,
      "tagline",
      "Transparan, akuntabel, dan responsif untuk layanan peradilan publik.",
    ),
    phone: getStringSetting(settings, "phone", "Telp. (0543) 21012"),
    email: getStringSetting(settings, "email", "pn.tanahgrogot@gmail.com"),
    address: getStringSetting(
      settings,
      "address",
      "Jl. Jenderal Sudirman No. 19, Tanah Grogot, Paser, Kalimantan Timur",
    ),
    serviceHours: getStringSetting(settings, "service_hours", "08.00 - 16.00 WITA"),
    officeHoursText: getStringSetting(settings, "office_hours_text", ""),
    sidebarNotes: getStringSetting(settings, "sidebar_notes", ""),
    waNumber: getStringSetting(settings, "wa_number", ""),
    socialLinks: getRecordSetting(settings, "social_links"),
    footerLinks: getRecordSetting(settings, "footer_links"),
    footerAphLinks: getRecordSetting(settings, "footer_aph_links"),
    footerContactItems: getRecordSetting(settings, "footer_contact_items"),
    footerLayananLinks: getRecordSetting(settings, "footer_layanan_links"),
    footerMapEmbed: getStringSetting(settings, "footer_map_embed", ""),
    sidebarLinks: getRecordSetting(settings, "sidebar_links"),
    surveyFormUrl: getStringSetting(settings, "survey_form_url", ""),
    maklumatAssets: Object.fromEntries(
      Object.entries({
        publik: getStringSetting(settings, "maklumat_publik_image", ""),
        informasi: getStringSetting(settings, "maklumat_informasi_image", ""),
      }).filter(([, value]) => value !== ""),
    ),
    accessibilityDefaults: getRecordSetting(settings, "accessibility_defaults"),
    accessibility: {
      enabled: getBooleanSetting(settings, "accessibility_enabled", true),
      defaultFontScale: getNumberSetting(settings, "accessibility_default_font_scale", 1),
      defaultContrast: getStringSetting(settings, "accessibility_default_contrast", "normal") as "normal" | "high" | "dark" | "yellow_black",
      defaultMotion: getStringSetting(settings, "accessibility_default_motion", "system") as "system" | "reduce",
      features: {
        skipLinks: getBooleanSetting(settings, "accessibility_show_skip_links", true),
        readingGuide: getBooleanSetting(settings, "accessibility_show_reading_guide", true),
        focusMode: getBooleanSetting(settings, "accessibility_show_focus_mode", true),
        dyslexiaFont: getBooleanSetting(settings, "accessibility_show_dyslexia_font", true),
      },
    },
    textToSpeech: {
      enabled: getBooleanSetting(settings, "tts_enabled", false),
      provider: getStringSetting(settings, "tts_provider", "browser") as "browser" | "ninerouter",
      voice: getStringSetting(settings, "tts_default_voice", ""),
      rate: getNumberSetting(settings, "tts_default_rate", 1),
      pitch: getNumberSetting(settings, "tts_default_pitch", 1),
      hoverEnabled: getBooleanSetting(settings, "tts_hover_enabled", false),
      hoverDelayMs: getNumberSetting(settings, "tts_hover_delay_ms", 700),
      selectionEnabled: getBooleanSetting(settings, "tts_selection_enabled", true),
      maxChars: getNumberSetting(settings, "tts_max_chars", 300),
      ignoreSelectors: getStringArraySetting(settings, "tts_ignore_selectors", [".accessibility-widget", "input", "textarea", "select", "button", "[data-no-tts]"]),
    },
    visitorStats,
    serviceHoursMonThu: getStringSetting(settings, "service_hours_mon_thu", "08:30 - 16:00 WITA"),
    breakHoursMonThu: getStringSetting(settings, "break_hours_mon_thu", "12:00 - 13:00 WITA"),
    serviceHoursFri: getStringSetting(settings, "service_hours_fri", "08:00 - 16:00 WITA"),
    breakHoursFri: getStringSetting(settings, "break_hours_fri", "12:00 - 13:30 WITA"),
    maintenanceEnabled: Boolean(settings?.["maintenance_enabled"] ?? false),
    maintenanceMessage: (settings?.["maintenance_message"] as string | null) ?? null,
  };

  return {
    settings: settingsView,
    headerMenu: navigation.header.map(mapMenu),
    footerMenu: navigation.footer.map(mapMenu),
  };
}

/**
 * Maps homepage API response to the Home screen view model.
 *
 * Transforms the raw homepage payload into a structured format for the
 * landing page, including hero section, topic tabs, sidebar slides,
 * case statistics, and integration widgets (RSS, YouTube, SIPP).
 *
 * @param homepage - Homepage API response
 * @returns Home screen data structured for the landing page components
 */
export function mapHomeScreenData(
  homepage: ApiHomepageResponse | null,
  maklumatPosts?: ApiPost[],
): HomeScreenData {
  const settings = homepage?.settings;
  const applicationSlides = (homepage?.hero?.quick_links ?? [])
    .slice(0, 6)
    .map(mapApplicationSlide);

  const latestTopicTabs = [
    mapTopicTab("berita", "Berita", homepage?.latest_topics?.berita),
    mapTopicTab("pengumuman", "Pengumuman", homepage?.latest_topics?.pengumuman),
    mapTopicTab("relaas", "Relaas", homepage?.latest_topics?.relaas),
  ].filter((tab): tab is TopicTab => tab !== null);

  const allHighlights = homepage?.statistics?.highlights ?? [];
  const caseStatisticsHighlights = allHighlights
    .slice(0, 3)
    .map(mapCaseStatItem);
  const caseStatisticsChart = allHighlights
    .slice(0, 6)
    .map(mapCaseChartDatum);
  const caseStatisticGroups = groupHighlightsByCaseType(allHighlights);

  const galleryItems: MediaCard[] = (homepage?.gallery ?? []).slice(0, 4).map((item, index) => ({
    title: item.title,
    image: resolvePublicMedia(
      item.thumbnail_path ?? item.file_path,
      galleryFallbackImages[index % galleryFallbackImages.length],
    ),
    href: "/galeri",
  }));

  const rssItems =
    homepage?.integrations?.rss_items.map((item) => ({
      title: item.title,
      description: item.summary ?? undefined,
      meta: [item.source_name, formatDate(item.published_at)].filter(Boolean).join(" • "),
      href: item.link_url,
    })) ?? [];

  const officeSlides =
    homepage?.sidebar?.office_panels.map((panel, index) =>
      mapSidebarSlide(
        `office-${index}`,
        panel.title,
        panel.meta ? [{ title: panel.meta }] : [],
        panel.description ?? undefined,
      ),
    ) ?? [];

  const surveySlide = mapSidebarSlide(
    "survei",
    "Ringkasan Survei",
    (homepage?.sidebar?.survey_links ?? []).map((survey) => ({
      title: `${survey.survey_type.toUpperCase()} ${survey.score ?? "-"}`,
      description: survey.summary ?? undefined,
      meta: survey.period,
      href: survey.link_detail ?? "/survei",
    })),
    "Indikator mutu layanan dan integritas terbaru dari CMS.",
  );

  const ucapanSlide = mapSidebarSlide(
    "ucapan",
    "Ucapan",
    (homepage?.sidebar?.ucapan ?? []).map((post) =>
      mapPostListItem(post, categoryRoute(post.type_category)),
    ),
    "Ucapan dan perayaan dari Pengadilan Negeri.",
  );

  const achievementSlide = mapSidebarSlide(
    "prestasi",
    "Prestasi & Sertifikat",
    (homepage?.sidebar?.achievements ?? []).map((post) =>
      mapPostListItem(post, categoryRoute(post.type_category)),
    ),
    "Sorotan pencapaian dan dokumentasi kelembagaan.",
  );

  const sidebarSlides = [
    ...officeSlides.filter((slide): slide is SidebarSlide => slide !== null),
    surveySlide,
    ucapanSlide,
    achievementSlide,
  ].filter((slide): slide is SidebarSlide => slide !== null);

  return {
    heroTitle: homepage?.hero?.title ?? "Melayani Transparan, Akuntabel, dan Responsif",
    heroTagline:
      homepage?.hero?.tagline ??
      "Portal publik dan dashboard CMS kini merangkum berita, pengumuman, statistik perkara, dan kontak bantuan.",
    heroImage: resolvePublicMedia(homepage?.hero?.image, "/assets/hero-cleaner.jpg"),
    applicationSlides,
    innovationBanners: (homepage?.sidebar?.innovation_banners ?? []).map(mapApplicationSlide),
    sidebarSlides:
      sidebarSlides.length > 0
        ? sidebarSlides
        : [
            {
              id: "fallback-office",
              title: "Jam Pelayanan",
              description:
                getStringSetting(settings, "office_hours_text") ||
                getStringSetting(settings, "service_hours", "08.00 - 16.00 WITA"),
              items: [],
            },
          ],
    latestTopicTabs,
    caseStatisticsHighlights,
    caseStatisticsChart,
    caseStatisticGroups,
    galleryItems,
    rssItems,
    youtubeItems: (homepage?.integrations?.youtube_items ?? []).map((item, index): VideoCard => ({
      title: item.title,
      image: resolvePublicMedia(item.thumbnail_url, galleryFallbackImages[index % galleryFallbackImages.length]),
      // AUD-36: never fall back to the raw value — a dropped URL becomes an
      // inert href / empty iframe instead of a javascript: sink.
      href: safeRemoteUrl(item.watch_url) ?? "",
      embedUrl: safeRemoteUrl(item.embed_url, { embed: true }) ?? "about:blank",
      description: item.summary ?? undefined,
      meta: formatDate(item.published_at),
    })),
    scheduleItems: (homepage?.integrations?.sipp_items ?? [])
      .slice()
      .sort((a, b) => (a.hearing_date ?? "") < (b.hearing_date ?? "") ? 1 : -1)
      .map((item: ApiSippSchedule): SippScheduleItem => ({
      case_number: item.case_number,
      agenda: item.agenda ?? "-",
      hearing_date: item.hearing_date ?? "",
      hearing_time: item.hearing_time ?? null,
      courtroom: item.courtroom ?? null,
      parties_summary: item.parties_summary ?? null,
    })),
    achievementItems: (homepage?.sidebar?.achievements ?? []).map((post) =>
      mapPostListItem(post, categoryRoute(post.type_category)),
    ),
    pengumumanItems: ucapanSlide?.items ?? [],
    surveyItems: surveySlide?.items ?? [],
    surveyFormUrl: getStringSetting(settings, "survey_form_url", ""),
    settings: settings ?? {},
    maklumatCards: mapHomepageMaklumatCards(settings, maklumatPosts),
    ketuaGreeting: mapHomepageKetuaGreeting(settings),
  };
}

export function mapListingScreenData(
  posts: ApiPost[],
  config: {
    breadcrumb: string;
    title: string;
    description?: string;
    prefix?: string;
    featuredLabel?: string;
  },
): ListingScreenData {
  const items = posts.map((post) => mapPostListItem(post, config.prefix));
  const [featured, ...rest] = items;

  return {
    breadcrumb: config.breadcrumb,
    title: config.title,
    description: config.description,
    featured: featured
      ? {
          ...featured,
          badge: config.featuredLabel,
        }
      : undefined,
    items: rest.length > 0 ? rest : items,
  };
}

/**
 * Maps post detail API response to the Post Detail screen view model.
 *
 * @param payload - Post detail API response containing post and related content
 * @returns Post detail screen data with article content and related posts
 */
export function mapPostDetailScreenData(
  payload: ApiPostDetailResponse | null,
): PostDetailScreenData {
  if (!payload) {
    return {
      breadcrumb: "Beranda / Berita / Detail",
      title: "Postingan tidak ditemukan",
      description: "",
      metaItems: [],
      bodyHtml: "<p>Postingan tidak ditemukan atau telah dihapus.</p>",
      heroImage: null,
      mediaItems: [],
      relatedItems: [],
    };
  }

  const { post, related } = payload;

  const media = post.media ?? [];

  return {
    breadcrumb: `Beranda / ${categoryLabel(post.type_category)} / Detail`,
    title: post.title,
    description: toPlainExcerpt(post.excerpt, post.content, 160),
    metaItems: [
      { label: "Tanggal", value: formatDate(post.published_at) },
      { label: "Penulis", value: post.author?.name ?? "Admin PN Tanah Grogot" },
      { label: "Kategori", value: categoryLabel(post.type_category) },
    ],
    bodyHtml: post.content ?? "<p>Konten belum tersedia.</p>",
    mediaItems: media
      .filter((item) => {
        const hasValidContent = item.file_path !== null || item.embed_url !== null;
        const isGalleryType = ['image', 'video_upload', 'youtube_embed'].includes(item.media_type);
        return hasValidContent && isGalleryType;
      })
      .map((item) => {
        if (item.media_type === "video_embed" && item.embed_url) {
          return { type: "video_embed" as const, embedUrl: item.embed_url, alt: item.title ?? item.caption ?? "Video" };
        }
        const src = resolveBrowserMediaUrl(item.file_path) ?? "";
        if (!src) return null;
        if (item.media_type === "attachment" && item.mime_type === "application/pdf") {
          return { type: "pdf_viewer" as const, src, alt: item.title ?? item.caption ?? "Dokumen PDF", title: item.title ?? undefined };
        }
        if (item.media_type === "video_upload") {
          return { type: "video_upload" as const, src, alt: item.title ?? item.caption ?? "Video" };
        }
        return { type: "image" as const, src, alt: item.title ?? item.caption ?? "Gambar" };
      })
      .filter((item): item is MediaGalleryItem => item !== null),
    relatedItems: related.map((item) => mapPostListItem(item, categoryRoute(item.type_category))),
    heroImage: (() => {
      const firstImage = media.find((m) => m.media_type === "image" && m.file_path);
      return firstImage ? resolveBrowserMediaUrl(firstImage.file_path) ?? null : null;
    })(),
  };
}

export function mapStaticPageScreenData(
  payload: ApiPageDetailResponse,
): StaticPageScreenData {
  const { page } = payload;

  const isKetuaPage = page.slug === "pengantar-ketua";

  return {
    variant: isKetuaPage ? "ketua" : "default",
    breadcrumb: isKetuaPage ? "Beranda / Pengantar Ketua" : "Beranda / Halaman",
    title: page.title,
    description: toPlainExcerpt(page.excerpt, page.content, 160),
    metaItems: isKetuaPage
      ? [
          { label: "Diperbarui", value: formatDate(page.published_at) },
          { label: "Halaman", value: "Resmi" },
        ]
      : [
          { label: "Tanggal", value: formatDate(page.published_at) },
          { label: "Penulis", value: page.author?.name ?? "Admin PN Tanah Grogot" },
        ],
    bodyHtml: page.content ?? "<p>Konten halaman belum tersedia.</p>",
  };
}

export function mapApplicationsScreenData(
  applications: ApiApplication[],
): ApplicationsScreenData {
  return {
    breadcrumb: "Beranda / Aplikasi",
    title: "Banner inovasi unggulan",
    description: "Kumpulan aplikasi dan inovasi layanan digital yang ditarik langsung dari CMS.",
    items: applications.map(mapApplicationListItem),
  };
}

export function mapStatisticsScreenData(
  statistics: ApiCaseStatistic[],
): StatisticsScreenData {
  const groups = groupHighlightsByCaseType(statistics);
  const kpis: StatItem[] = [];
  for (const key of groups.keys) {
    const items = groups.stats[key] ?? [];
    const t = items.reduce(
      (acc, s) => ({
        masuk: acc.masuk + s.perkara_masuk,
        putus: acc.putus + s.putus,
        sisa: acc.sisa + s.sisa,
      }),
      { masuk: 0, putus: 0, sisa: 0 },
    );
    kpis.push(
      {
        label: `${categoryLabel(key)} — Masuk`,
        value: String(t.masuk),
        helper: "",
      },
      {
        label: `${categoryLabel(key)} — Putus`,
        value: String(t.putus),
        helper: "",
      },
    );
  }
  const chartPoints = statistics.map(mapCaseChartDatum);
  const details = statistics.map((item) => ({
    label: `${item.classification} (${categoryLabel(item.case_type)})`,
    value: `M:${item.perkara_masuk} P:${item.putus} Sisa:${item.sisa}`,
  }));

  return {
    breadcrumb: "Beranda / Statistik Perkara",
    title: "Statistik Perkara PN Tanah Grogot",
    description: "Data statistik perkara yang disinkronkan dari SIPP PN Tanah Grogot.",
    kpis,
    chartPoints,
    details,
    rawStats: statistics,
  };
}

export function mapGalleryScreenData(items: ApiGalleryItem[]): GalleryScreenData {
  return {
    breadcrumb: "Beranda / Galeri",
    title: "Galeri",
    description: "Dokumentasi kegiatan dan media pengadilan.",
    items: items.map((item, index) => ({
      title: item.title,
      image: resolvePublicMedia(
        item.thumbnail_path ?? item.file_path,
        galleryFallbackImages[index % galleryFallbackImages.length],
      ),
      mediaType: (item.media_type as GalleryItemCard["mediaType"]) ?? "image",
      embedUrl: safeRemoteUrl(item.embed_url, { embed: true }) ?? undefined,
      href: safeRemoteUrl(item.embed_url) ?? undefined,
    })),
  };
}

/**
 * Maps search API response to the Search screen view model.
 *
 * @param response - Search API response with query and results
 * @returns Search screen data with formatted result items
 */
export function mapSearchScreenData(response: ApiSearchResponse): SearchScreenData {
  const hasQuery = response.query.trim().length > 0;

  return {
    breadcrumb: "Beranda / Pencarian",
    title: hasQuery
      ? `Ringkasan hasil: ${response.results.length} item ditemukan`
      : "Pencarian lintas konten publik",
    description: hasQuery
      ? `Hasil untuk kata kunci “${response.query}”.`
      : "Masukkan kata kunci untuk mencari berita, pengumuman, halaman, dan aplikasi.",
    query: response.query,
    hasQuery,
    results: response.results.map((item) => ({
      title: item.title,
      description: item.excerpt ?? undefined,
      meta: categoryLabel(item.type),
      href:
        item.type === "page"
          ? `/halaman/${item.slug}`
          : item.type === "application"
            ? "/aplikasi"
            : `${categoryRoute(item.type)}/${item.slug}`,
    })),
  };
}

export function mapScheduleScreenData(
  schedules: ApiSippSchedule[],
  filters: { date?: string; keyword?: string },
  pagination: { currentPage: number; lastPage: number; perPage: number; total: number } | null,
): ScheduleScreenData {
  const date = filters.date ?? "";
  const keyword = filters.keyword ?? "";

  return {
    breadcrumb: "Beranda / Jadwal Sidang",
    title: "Pencarian jadwal sidang",
    description: "Data jadwal sidang terbaru yang disinkronkan dari SIPP PN Tanah Grogot.",
    date,
    keyword,
    hasFilters: date.trim().length > 0 || keyword.trim().length > 0,
    items: schedules.map((item) => ({
      case_number: item.case_number,
      agenda: item.agenda ?? "-",
      hearing_date: item.hearing_date ?? "",
      hearing_time: item.hearing_time ?? null,
      courtroom: item.courtroom ?? null,
      parties_summary: item.parties_summary ?? null,
    })),
    pagination,
  };
}

export function mapSurveyScreenData(
  surveys: Record<string, ApiSurvey>,
): SurveyScreenData {
  const kpis: StatItem[] = Object.values(surveys).map((survey) => ({
    label: survey.survey_type.toUpperCase(),
    value: survey.score === null ? "-" : String(survey.score),
    helper: survey.period,
  }));
  const chartPoints: ChartDatum[] = Object.values(surveys).map((survey) => ({
    label: survey.survey_type.toUpperCase(),
    value: Number(survey.score ?? 0),
    helper: survey.period,
  }));

  return {
    breadcrumb: "Beranda / Survei",
    title: "Hasil survei kepuasan",
    description: "Nilai survei terbaru dari backend publik.",
    kpis,
    chartPoints,
    details: [],
  };
}

export function mapContactScreenData(settings: SiteSettingsView): ContactScreenData {
  return {
    breadcrumb: "Beranda / Hubungi Kami",
    title: "Hubungi Kami",
    description: "Informasi kontak kantor dan kanal sosial resmi.",
    details: [
      { label: "Alamat", value: settings.address },
      { label: "Telepon", value: settings.phone },
      { label: "Email", value: settings.email },
      { label: "Jam Pelayanan", value: settings.officeHoursText || settings.serviceHours },
      ...Object.entries(settings.footerContactItems).map(([label, value]) => ({ label, value })),
    ],
    socialItems: Object.entries(settings.socialLinks).map(([label, href]) => ({
      title: label,
      meta: href,
      href,
    })),
    mapEmbed: settings.footerMapEmbed,
    aphLinks: Object.entries(settings.footerAphLinks).map(([label, href]) => ({
      title: label,
      meta: href,
      href,
    })),
  };
}

export function mapMaklumatScreenData(settings: SiteSettingsView): MaklumatScreenData {
  const documents = [
    {
      id: "publik" as const,
      key: "publik",
      title: "Maklumat Pelayanan",
      badge: "Standar Layanan",
      description: "Pernyataan komitmen pelayanan pengadilan kepada masyarakat pencari keadilan.",
    },
    {
      id: "informasi" as const,
      key: "informasi",
      title: "Maklumat Pelayanan Informasi",
      badge: "Layanan Informasi Publik",
      description: "Komitmen keterbukaan informasi publik dan pelayanan informasi yang bertanggung jawab.",
    },
  ];

  return {
    breadcrumb: "Beranda / Maklumat Pelayanan",
    title: "Maklumat Pelayanan Publik",
    description: "Komitmen Pengadilan Negeri Tanah Grogot dalam memberikan layanan peradilan yang cepat, sederhana, transparan, akuntabel, dan mudah diakses masyarakat.",
    assets: documents.map((document) => {
      const rawValue = settings.maklumatAssets[document.key]?.trim() ?? "";
      const resolved = rawValue ? resolveBrowserMediaUrl(rawValue) : null;

      return {
        id: document.id,
        title: document.title,
        badge: document.badge,
        description: document.description,
        image: resolved,
        href: resolved,
        isConfigured: Boolean(resolved),
      };
    }),
  };
}
