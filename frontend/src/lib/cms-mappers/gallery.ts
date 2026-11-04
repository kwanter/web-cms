import { toPrivacyEnhancedYoutubeEmbed } from "@/lib/embed-hosts";

import { galleryFallbackImages, resolvePublicMedia, safeRemoteUrl } from "./shared";

import type { ApiGalleryItem, GalleryItemCard, GalleryScreenData } from "@/lib/cms-types";

export function mapGalleryScreenData(
  items: ApiGalleryItem[],
  pagination?: { currentPage: number; lastPage: number },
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
    current_page: pagination?.currentPage ?? 1,
    last_page: pagination?.lastPage ?? 1,
  };
}
