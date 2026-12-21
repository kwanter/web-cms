/**
 * Internal shared helpers for the cms-mappers module.
 *
 * Intentionally NOT re-exported by `./index` — keeping these out of the
 * barrel preserves the original `@/lib/cms-mappers` public surface exactly.
 * The URL validators (`safeRemoteUrl`, `isEmbedHost`) are also imported
 * directly by components for render-side validation of remote-derived links.
 */
import { resolveBrowserMediaUrl } from "@/lib/api-config";
import { EMBED_HOSTS } from "@/lib/embed-hosts";

import { decodeBasicHtmlEntities, stripHtml, toBreakableText } from "./text-utils";

import type {
  ApiApplication,
  ApiCaseStatistic,
  ApiMenu,
  ApiPost,
  ChartDatum,
  GroupedStats,
  KetuaGreeting,
  KetuaProfile,
  ListItem,
  MaklumatCard,
  MenuItem,
  QuickLink,
  SidebarSlide,
  StatItem,
  TopicTab,
} from "@/lib/cms-types";

// AUD-36: remote data feeds can carry attacker-influenced URLs — validate
// every remote-derived URL before it reaches a component. Non-http(s)
// schemes are dropped; `embed` mode restricts the host to the shared list
// in lib/embed-hosts.ts (single source for mappers, sanitizer, CSP frame-src).

export function safeRemoteUrl(
  value: string | null | undefined,
  { embed = false, allowRelative = false }: { embed?: boolean; allowRelative?: boolean } = {},
): string | null {
  if (!value) return null;

  try {
    const url = new URL(value, "https://aud.invalid");
    // Relative URLs resolve against the sentinel origin and land here. A
    // schemed input can never reach this branch: `javascript:`/`data:` parse
    // as absolute URLs with a non-http(s) protocol (origin "null"), so the
    // protocol check below rejects them before they could ride the
    // allowRelative pass-through. Protocol-relative URLs ("//evil.com") also
    // skip this branch — they resolve to a real absolute https URL.
    if (url.origin === "https://aud.invalid") {
      return allowRelative ? value : null;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (embed && !EMBED_HOSTS.has(url.hostname.toLowerCase())) return null;

    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Exact-host check for embeddable media. Accepts a full URL string or a bare
 * hostname; anything unparseable or off-list is false. New providers are
 * added to EMBED_HOSTS (kept private — this is the extension point).
 */
export function isEmbedHost(url: string): boolean {
  try {
    return EMBED_HOSTS.has(new URL(url).hostname.toLowerCase());
  } catch {
    // No scheme: treat the input as a bare hostname.
    return EMBED_HOSTS.has(url.toLowerCase());
  }
}

/** Fallback images for quick link cards when no icon is provided. */
export const quickLinkFallbackImages = [
  "/assets/quick-informasi-perkara.jpg",
  "/assets/quick-maklumat.jpg",
  "/assets/quick-galeri.jpg",
  "/assets/quick-survei.jpg",
];

export const galleryFallbackImages = [
  "/assets/quick-galeri.jpg",
  "/assets/quick-maklumat.jpg",
  "/assets/quick-informasi-perkara.jpg",
  "/assets/hero-cleaner.jpg",
];

export function getStringSetting(
  settings: Record<string, unknown> | undefined,
  key: string,
  fallback = "",
) {
  const value = settings?.[key];

  return typeof value === "string" ? value : fallback;
}

export function getRecordSetting(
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

export function getBooleanSetting(settings: Record<string, unknown> | undefined, key: string, fallback: boolean) {
  const value = settings?.[key];
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value === "true" || value === "1";
  return fallback;
}

export function getNumberSetting(settings: Record<string, unknown> | undefined, key: string, fallback: number) {
  const value = settings?.[key];
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function getStringArraySetting(settings: Record<string, unknown> | undefined, key: string, fallback: string[]) {
  const value = settings?.[key];
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  return fallback;
}

export function toPlainExcerpt(primary: string | null | undefined, fallback?: string | null, maxLength = 160) {
  const source = primary?.trim() ? primary : fallback;
  const text = decodeBasicHtmlEntities(stripHtml(source))
    .replace(/\s+/g, " ")
    .trim();

  if (text.length <= maxLength) return text;

  const clipped = text.slice(0, maxLength).replace(/\s+\S*$/, "").trim();
  return `${clipped || text.slice(0, maxLength).trim()}…`;
}

let publicationDate: Intl.DateTimeFormat | undefined;

export function formatDate(value: string | null | undefined) {
  if (!value) {
    return "Belum dipublikasikan";
  }

  publicationDate ??= new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return publicationDate.format(new Date(value));
}

export function categoryLabel(category: string | null | undefined) {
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

export function resolvePublicMedia(path: string | null | undefined, fallback: string) {
  return resolveBrowserMediaUrl(path) ?? fallback;
}

export function mapMenu(menu: ApiMenu): MenuItem {
  return {
    label: menu.label,
    // Menu URLs are usually internal relative paths (allowRelative keeps
    // them); scheme checks still run first, so javascript:/data: fall back
    // to "/". Recursion applies the same validation to children.
    href: safeRemoteUrl(menu.url, { allowRelative: true }) ?? "/",
    target: menu.target ?? "_self",
    children: (menu.children ?? []).map(mapMenu),
  };
}

export function mapPostMeta(post: ApiPost) {
  return [formatDate(post.published_at ?? post.created_at), post.author?.name, categoryLabel(post.type_category)]
    .filter(Boolean)
    .join(" • ");
}

export function categoryRoute(category: string | null | undefined) {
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

export function mapHomepageKetuaGreeting(settings: Record<string, unknown> | undefined): KetuaGreeting {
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
    href:
      safeRemoteUrl(getStringSetting(settings, "ketua_greeting_href", "/halaman/pengantar-ketua"), {
        allowRelative: true,
      }) ?? "/halaman/pengantar-ketua",
  };
}

export function mapKetuaProfile(settings: Record<string, unknown> | undefined): KetuaProfile {
  const rawImage = getStringSetting(settings, "ketua_greeting_image", "");

  return {
    image: rawImage ? resolvePublicMedia(rawImage, "") || null : null,
    name: getStringSetting(settings, "ketua_greeting_name", "Ketua Pengadilan Negeri Tanah Grogot"),
  };
}

export function mapPostListItem(post: ApiPost, prefix = "/berita"): ListItem {
  const href =
    post.post_type === "page"
      ? `/halaman/${post.slug}`
      : `${(prefix || categoryRoute(post.type_category))}/${post.slug}`.replace("//", "/");

  return {
    title: toBreakableText(post.title),
    description: toPlainExcerpt(post.excerpt, post.content, 160),
    meta: mapPostMeta(post),
    href,
    image: post.featured_image_path ?? undefined,
  };
}

export function mapApplicationListItem(application: ApiApplication): ListItem {
  return {
    title: application.name,
    description: application.description ?? "Layanan digital resmi.",
    badge: application.location === "homepage" ? "Unggulan" : categoryLabel(application.category),
    href: safeRemoteUrl(application.url_link, { allowRelative: true }) ?? "/",
  };
}

export function mapCaseStatItem(item: ApiCaseStatistic): StatItem {
  return {
    label: item.classification,
    value: String(item.sisa),
    helper: `${item.period} • ${categoryLabel(item.case_type)}`,
  };
}

export function mapCaseChartDatum(item: ApiCaseStatistic): ChartDatum {
  return {
    label: item.classification,
    value: item.perkara_masuk,
    helper: `${item.period} • ${categoryLabel(item.case_type)}`,
  };
}

export function groupHighlightsByCaseType(highlights: ApiCaseStatistic[]): GroupedStats {
  const stats: Record<string, ApiCaseStatistic[]> = {};
  for (const item of highlights) {
    const key = item.case_type;
    if (!stats[key]) stats[key] = [];
    stats[key].push(item);
  }
  const keys = Object.keys(stats).filter((k) => stats[k].length > 0);
  return { keys, stats };
}

export function mapApplicationSlide(application: ApiApplication, index: number): QuickLink {
  // One validated URL drives both href and the target derivation so a
  // javascript:-style input can never leak through either field.
  const url = safeRemoteUrl(application.url_link, { allowRelative: true });

  return {
    title: application.name,
    href: url ?? "/",
    backgroundImage: resolvePublicMedia(safeRemoteUrl(application.banner_path?.trim(), { allowRelative: true }), ""),
    icon: resolvePublicMedia(safeRemoteUrl(application.icon_path?.trim(), { allowRelative: true }), ""),
    image: resolvePublicMedia(
      application.banner_path ?? application.icon_path,
      quickLinkFallbackImages[index % quickLinkFallbackImages.length],
    ),
    description: application.description ?? "Layanan digital resmi dari PN Tanah Grogot.",
    badge: categoryLabel(application.category),
    target: url?.startsWith("http") ? "_blank" : "_self",
  };
}

export function mapTopicTab(id: string, label: string, posts: ApiPost[] | undefined): TopicTab | null {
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

export function mapSidebarSlide(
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

export const maklumatFallbackImage = "/assets/quick-maklumat.jpg";

export function mapMaklumatCard(post: ApiPost): MaklumatCard {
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

export function mapHomepageMaklumatCards(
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
