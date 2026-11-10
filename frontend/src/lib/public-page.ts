import type { GalleryType } from "@/lib/cms-types";

/**
 * Page-number contract shared by the public server routes.
 *
 * Public listings are server-rendered from the `page` search param, so the URL
 * is the only state: it must be parsed defensively and it must not describe a
 * page the backend does not have. Before this module each route applied its own
 * rule — listing and gallery only `Math.max(1, Number(page) || 1)`, schedule
 * passed `Number(page)` straight through — so `?page=abc` reached the API as
 * `NaN` and `?page=999` rendered an empty slice with pagination that could not
 * be used to get back.
 */

/** Parse a `page` search param into a positive integer; anything else is page 1. */
export function parsePageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === undefined || raw === "") return 1;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

/** The last page the backend reported, never below 1. */
export function lastUsablePage(lastPage: number): number {
  return Number.isFinite(lastPage) && lastPage >= 1 ? Math.floor(lastPage) : 1;
}

/** True when the requested page is past the end of the collection. */
export function isPastLastPage(requested: number, lastPage: number): boolean {
  return requested > lastUsablePage(lastPage);
}

/** Clamp a requested page into `1..lastPage`. */
export function clampPage(requested: number, lastPage: number): number {
  return Math.min(requested, lastUsablePage(lastPage));
}

/**
 * Canonical href for a page, preserving the filters that belong in the URL.
 * Page 1 is omitted, matching the pagination links.
 */
export function pageHref(
  basePath: string,
  page: number,
  filters: Record<string, string | undefined> = {},
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

/**
 * Gallery tab from the URL. Unrecognised values mean the whole collection:
 * the tab is a public, bookmarkable filter, so a stale or hand-edited
 * `?type=` must degrade to "Semua" rather than 404 or an empty grid.
 */
export function parseGalleryType(value: string | string[] | undefined): GalleryType {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "photo" || raw === "video" ? raw : "all";
}
