import { toPrivacyEnhancedYoutubeEmbed } from "@/lib/embed-hosts";

import { galleryFallbackImages, resolvePublicMedia, safeRemoteUrl } from "./shared";

import type {
  ApiGalleryItem,
  GalleryCounts,
  GalleryItemCard,
  GalleryScreenData,
  GalleryType,
} from "@/lib/cms-types";

/** Video media types, mirroring the server's `type=video` filter. */
const VIDEO_MEDIA_TYPES = new Set<GalleryItemCard["mediaType"]>(["video_upload", "youtube_embed"]);

function countByType(items: ApiGalleryItem[]): GalleryCounts {
  const photo = items.filter((item) => !VIDEO_MEDIA_TYPES.has(item.media_type as GalleryItemCard["mediaType"]))
    .length;

  return { all: items.length, photo, video: items.length - photo };
}

export function mapGalleryScreenData(
  items: ApiGalleryItem[],
  meta: {
    currentPage: number;
    lastPage: number;
    activeType: GalleryType;
    counts?: GalleryCounts;
  },
): GalleryScreenData {
  return {
    breadcrumb: "Galeri",
    title: "Galeri",
    items: items.map((item, index) => {
      const mediaType = (item.media_type as GalleryItemCard["mediaType"]) ?? "image";
      const posterPath =
        mediaType === "video_upload" ? item.thumbnail_path : item.thumbnail_path ?? item.file_path;
      const videoPath = item.file_url?.trim() || item.file_path;
      const safeVideoPath = videoPath ? safeRemoteUrl(videoPath, { allowRelative: true }) : null;

      return {
        title: item.title,
        image: resolvePublicMedia(
          posterPath,
          galleryFallbackImages[index % galleryFallbackImages.length],
        ),
        mediaType,
        videoSrc:
          mediaType === "video_upload"
            ? (safeVideoPath ? resolvePublicMedia(safeVideoPath, "") || undefined : undefined)
            : undefined,
        embedUrl: toPrivacyEnhancedYoutubeEmbed(safeRemoteUrl(item.embed_url, { embed: true }) ?? undefined),
        href: safeRemoteUrl(item.embed_url) ?? undefined,
      };
    }),
    current_page: meta.currentPage,
    last_page: meta.lastPage,
    activeType: meta.activeType,
    // A cached response from the previous wire shape carries no counts; the
    // badge then describes this page until that cache entry expires (one
    // TTL), which is still better than inventing a collection-wide number.
    counts: meta.counts ?? countByType(items),
  };
}
