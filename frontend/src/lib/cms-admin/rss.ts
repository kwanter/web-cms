import { adminRequest } from "./core";

import type { AdminIntegrationRun } from "@/lib/cms-admin-types";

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
  });
}
