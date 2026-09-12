import { adminRequest } from "./core";

import type { AdminIntegrationRun, AdminPaginatedResponse, AdminYoutubeItem } from "@/lib/cms-admin-types";

// ── YouTube Feed sync ─────────────────────────────────────────

export interface AdminYoutubeStatusResponse {
  feed_url: string;
  data: AdminIntegrationRun | null;
  stats: {
    total: number;
    active: number;
  };
}

export async function getYoutubeFeedStatus(): Promise<AdminYoutubeStatusResponse> {
  return adminRequest<AdminYoutubeStatusResponse>("admin/youtube-feed/status");
}

export async function syncYoutubeFeed(): Promise<{ data: AdminIntegrationRun | null; synced_count: number }> {
  return adminRequest<{ data: AdminIntegrationRun | null; synced_count: number }>("admin/youtube-feed/sync", {
    method: "POST",
    timeoutMs: 120_000,
  });
}

export async function listYoutubeItems(
  params?: Record<string, string | number | undefined>,
  signal?: AbortSignal,
): Promise<AdminPaginatedResponse<AdminYoutubeItem>> {
  return adminRequest<AdminPaginatedResponse<AdminYoutubeItem>>("admin/youtube-feed", {
    searchParams: params,
    signal,
  });
}
