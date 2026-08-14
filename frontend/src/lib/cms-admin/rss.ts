import { adminRequest } from "./core";

import type { AdminIntegrationRun, AdminPaginatedResponse, AdminRssItem } from "@/lib/cms-admin-types";

// ── RSS Feed sync ────────────────────────────────────────────

export interface AdminRssStatusResponse {
  data: AdminIntegrationRun | null;
  stats: {
    total: number;
  };
}

export async function getRssStatus(): Promise<AdminRssStatusResponse> {
  return adminRequest<AdminRssStatusResponse>("admin/rss-feeds/status");
}

export async function syncRssFeeds(): Promise<{ data: AdminIntegrationRun | null; synced_count: number }> {
  return adminRequest<{ data: AdminIntegrationRun | null; synced_count: number }>("admin/rss-feeds/sync", {
    method: "POST",
    timeoutMs: 120_000,
  });
}

export async function listRssItems(
  params?: Record<string, string | number | undefined>,
  signal?: AbortSignal,
): Promise<AdminPaginatedResponse<AdminRssItem>> {
  return adminRequest<AdminPaginatedResponse<AdminRssItem>>("admin/rss-feeds", {
    searchParams: params,
    signal,
  });
}
