import { adminRequest } from "./core";

// ── Case Statistics sync ────────────────────────────────────

export interface SyncStatisticsResponse {
  synced: number;
  period: string;
}

export async function syncCaseStatistics(
  month: string,
  year: string,
): Promise<SyncStatisticsResponse> {
  return adminRequest<SyncStatisticsResponse>("admin/case-statistics/sync", {
    method: "POST",
    body: { month, year },
    timeoutMs: 120_000,
  });
}
