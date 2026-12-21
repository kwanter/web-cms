import { resolveBrowserMediaUrl } from "@/lib/api-config";

import {
  categoryLabel,
  categoryRoute,
  formatDate,
  mapPostListItem,
  safeRemoteUrl,
  toPlainExcerpt,
} from "./shared";
import { toBreakableText } from "./text-utils";

import type {
  ApiPost,
  ApiPostDetailResponse,
  ListingScreenData,
  ListItem,
  MediaGalleryItem,
  PostDetailScreenData,
} from "@/lib/cms-types";

export function mapListingScreenData(
  posts: ApiPost[],
  config: {
    breadcrumb: string;
    title: string;
    description?: string;
    prefix?: string;
    featuredLabel?: string;
    pagination?: { currentPage: number; lastPage: number };
  },
): ListingScreenData {
  // Featured leads, never repeats: the first post is surfaced once by the
  // screen's chosen presentation (hero card or list lead-in) and excluded
  // from items. Beyond page 1 no featured exists at all — later pages show
  // only their own slice. This also removes the old single-post fallback
  // that re-included the featured item as the entire list.
  const currentPage = config.pagination?.currentPage ?? 1;
  const items = posts.map((post) => mapPostListItem(post, config.prefix));

  if (currentPage > 1) {
    return {
      breadcrumb: config.breadcrumb,
      title: config.title,
      description: config.description,
      featured: undefined,
      items,
      current_page: currentPage,
      last_page: config.pagination?.lastPage ?? 1,
      basePath: config.prefix,
    };
  }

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
    items: rest,
    current_page: currentPage,
    last_page: config.pagination?.lastPage ?? 1,
    basePath: config.prefix,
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
  options: {
    introDescription?: boolean;
    /** Sidebar extras (desktop-only column). Omitted → empty sidebar lists. */
    sidebar?: {
      latestPosts?: ApiPost[];
      surveyItems?: ListItem[];
      surveyFormUrl?: string;
    };
  } = {},
): PostDetailScreenData {
  if (!payload) {
    return {
      breadcrumb: "Berita",
      categoryLabel: "Berita",
      crumbs: [{ label: "Berita", href: "/berita" }],
      title: "Postingan tidak ditemukan",
      description: "",
      metaItems: [],
      bodyHtml:
        "<p>Postingan tidak ditemukan atau telah dihapus.</p>" +
        '<p><a href="/berita">← Kembali ke Berita</a> atau <a href="/">kembali ke Beranda</a>.</p>',
      heroImage: null,
      mediaItems: [],
      relatedItems: [],
      sidebarLatestItems: [],
      sidebarSurveyItems: [],
      sidebarSurveyFormUrl: "",
      pdfViewerEnabled: true,
    };
  }

  const { post, related } = payload;

  const title = toBreakableText(post.title);
  const media = post.media ?? [];

  return {
    breadcrumb: categoryLabel(post.type_category),
    categoryLabel: categoryLabel(post.type_category),
    crumbs: [
      { label: categoryLabel(post.type_category), href: categoryRoute(post.type_category) },
      { label: title },
    ],
    title,
    // Preview surfaces pass introDescription: false — the excerpt line under
    // the title would duplicate the full body rendered right below it.
    description:
      options.introDescription === false
        ? ""
        : toPlainExcerpt(post.excerpt, post.content, 160),
    metaItems: [
      { label: "Tanggal", value: formatDate(post.published_at) },
      { label: "Penulis", value: post.author?.name ?? "Admin PN Tanah Grogot" },
      { label: "Kategori", value: categoryLabel(post.type_category) },
    ],
    bodyHtml: post.content ?? "<p>Konten belum tersedia.</p>",
    pdfViewerEnabled: post.pdf_viewer_enabled ?? true,
    mediaItems: media
      .filter((item) => {
        const hasValidContent = item.file_path !== null || item.embed_url !== null;
        // Keep in sync with the branch map below: video_embed (embed_url),
        // attachment-PDF (file_path), video_upload, image.
        const isGalleryType = [
          "image",
          "video_upload",
          "video_embed",
          "attachment",
        ].includes(item.media_type);
        return hasValidContent && isGalleryType;
      })
      .map((item) => {
        if (item.media_type === "video_embed") {
          // S7: embed_url is remote-derived and feeds a lightbox iframe —
          // restrict it to known media hosts; null drops the item.
          const embedUrl = safeRemoteUrl(item.embed_url, { embed: true });
          if (!embedUrl) return null;
          return { type: "video_embed" as const, embedUrl, alt: item.title ?? item.caption ?? "Video" };
        }
        const src = resolveBrowserMediaUrl(item.file_path) ?? "";
        if (!src) return null;
        if (item.media_type === "attachment" && item.mime_type === "application/pdf") {
          return { type: "pdf_viewer" as const, src, alt: item.title ?? item.caption ?? "Dokumen PDF", title: item.title ?? undefined };
        }
        if (item.media_type === "attachment") {
          // Non-PDF attachments have no gallery rendering; PDFs returned above.
          return null;
        }
        if (item.media_type === "video_upload") {
          return { type: "video_upload" as const, src, alt: item.title ?? item.caption ?? "Video" };
        }
        return { type: "image" as const, src, alt: item.title ?? item.caption ?? "Gambar" };
      })
      .filter((item): item is MediaGalleryItem => item !== null),
    relatedItems: related
      .filter((item) => item.type_category === post.type_category)
      .map((item) => mapPostListItem(item, categoryRoute(item.type_category))),
    heroImage: (() => {
      const firstImage = media.find((m) => m.media_type === "image" && m.file_path);
      return firstImage ? resolveBrowserMediaUrl(firstImage.file_path) ?? null : null;
    })(),
    sidebarLatestItems: (options.sidebar?.latestPosts ?? [])
      .filter((item) => item.slug !== post.slug && item.type_category === post.type_category)
      .slice(0, 6)
      .map((item) => mapPostListItem(item, categoryRoute(item.type_category))),
    sidebarSurveyItems: options.sidebar?.surveyItems ?? [],
    sidebarSurveyFormUrl: options.sidebar?.surveyFormUrl ?? "",
  };
}
