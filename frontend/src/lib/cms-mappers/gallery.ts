import { galleryFallbackImages, resolvePublicMedia, safeRemoteUrl } from "./shared";

import type { ApiGalleryItem, GalleryItemCard, GalleryScreenData } from "@/lib/cms-types";

export function mapGalleryScreenData(
  items: ApiGalleryItem[],
  pagination?: { currentPage: number; lastPage: number },
): GalleryScreenData {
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
    current_page: pagination?.currentPage ?? 1,
    last_page: pagination?.lastPage ?? 1,
  };
}
