/**
 * Browser-safe public CMS client.
 *
 * Fetches only narrow, allowlisted same-origin Next route handlers that
 * perform signed server-side reads. This module has NO Node builtins, NO
 * HMAC signing, and NO server-secret lookups — it is safe to import from
 * Client Components.
 *
 * Do not add a generic arbitrary-path proxy here. Every new interactive
 * widget needs its own allowlisted handler.
 */

import type { ApiRssFeedResponse, ApiScheduleResponse } from "@/lib/cms-types";

function buildUrl(
  path: string,
  query?: Record<string, string | number | undefined | null>,
): string {
  const url = new URL(path, typeof window !== "undefined" ? window.location.origin : "http://localhost");
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(key, String(value));
  }
  // Same-origin relative path for the browser.
  return `${url.pathname}${url.search}`;
}

async function getJson<T>(
  path: string,
  query?: Record<string, string | number | undefined | null>,
): Promise<T> {
  const response = await fetch(buildUrl(path, query), {
    method: "GET",
    headers: { Accept: "application/json" },
    credentials: "same-origin",
  });

  if (!response.ok) {
    throw new Error(`Public CMS browser request failed: ${response.status}`);
  }

  return (await response.json()) as T;
}

/**
 * Fetch RSS feed items via the allowlisted same-origin route handler.
 * Server-side signing happens inside `/api/public/rss`.
 */
export async function getRssFeed(params?: {
  source?: string;
  page?: number;
  per_page?: number;
}): Promise<ApiRssFeedResponse> {
  return getJson<ApiRssFeedResponse>("/api/public/rss", params);
}

/**
 * Fetch court schedule items via the allowlisted same-origin route handler.
 * Server-side signing happens inside `/api/public/jadwal-sidang`.
 */
export async function getJadwalSidang(params?: {
  date?: string;
  keyword?: string;
  page?: number;
  per_page?: number;
}): Promise<ApiScheduleResponse> {
  return getJson<ApiScheduleResponse>("/api/public/jadwal-sidang", params);
}

export type { ApiRssFeedResponse, ApiScheduleResponse };
