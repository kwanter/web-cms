import type { AdminMediaFile } from "@/lib/cms-admin-types";

export function getMediaIcon(file: AdminMediaFile): string {
  if (file.mime_type.startsWith("video/")) return "🎬";
  if (file.mime_type === "application/pdf") return "📄";
  return "📎";
}
