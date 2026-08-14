
import { getFrontendOrigin } from "@/lib/api-config";

import type { ApiPost } from "@/lib/cms-types";
import type { Metadata } from "next";

export const SITE_NAME = "Pengadilan Negeri Tanah Grogot";

const SITE_DESCRIPTION =
  "Portal resmi Pengadilan Negeri Tanah Grogot — berita, pengumuman, layanan, dan informasi persidangan.";

function firstText(...values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed) return trimmed;
  }
  return null;
}

function toMetadata(
  title: string,
  description: string | null,
  url: string | undefined,
  type: "article" | "website",
): Metadata {
  const desc = description ?? undefined;
  return {
    title,
    description: desc,
    alternates: url ? { canonical: url } : undefined,
    openGraph: { title, description: desc, ...(url ? { url } : {}), siteName: SITE_NAME, type },
    twitter: { card: "summary_large_image", title, description: desc },
  };
}

/**
 * Per-post metadata for detail pages. Prefers admin-managed seo_title /
 * seo_description, falls back to title + excerpt. Reads FRONTEND_URL (the
 * canonical frontend origin) for og:url/canonical; omitted when unset.
 * `path` is the public route (e.g. `/berita/slug`), not the API slug alone.
 */
export function buildPostMetadata(
  post: Pick<ApiPost, "title" | "slug" | "excerpt" | "seo_title" | "seo_description"> | null | undefined,
  options?: { path?: string },
): Metadata {
  const title = firstText(post?.seo_title, post?.title) ?? SITE_NAME;
  const description = firstText(post?.seo_description, post?.excerpt);
  const origin = getFrontendOrigin();
  const url = origin ? `${origin}${options?.path ?? `/${post?.slug ?? ""}`}` : undefined;
  return toMetadata(title, description, url, "article");
}

/** Static metadata for category listing pages and other fixed screens. */
export function buildListingMetadata(label: string, description?: string): Metadata {
  return toMetadata(`${label} — ${SITE_NAME}`, firstText(description) ?? SITE_DESCRIPTION, undefined, "website");
}
