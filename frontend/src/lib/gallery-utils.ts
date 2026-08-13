import { resolveAdminAssetUrl } from "@/lib/cms-admin-client";

import type { AdminGalleryItem } from "@/lib/cms-admin-types";

export const MEDIA_TYPE_LABELS: Record<AdminGalleryItem["media_type"], string> = {
  image: "Gambar",
  video_upload: "Video",
  youtube_embed: "YouTube",
};

export function extractYouTubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
    /youtube\.com\/shorts\/([^&\n?#]+)/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match && match[1]) {
      return match[1];
    }
  }

  return null;
}

export function getGalleryThumbnailUrl(item: AdminGalleryItem): string | null {
  // Prefer url from MediaFile-backed item
  if (item.url) return item.url;
  const imagePath = item.thumbnail_path || item.file_path;
  if (imagePath) {
    return resolveAdminAssetUrl(imagePath);
  }
  if (item.media_type === "youtube_embed" && item.embed_url) {
    // Extract YouTube video ID and create thumbnail URL
    const videoId = extractYouTubeId(item.embed_url);
    if (videoId) {
      return `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
    }
  }
  return null;
}
