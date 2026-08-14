import { adminRequest } from "./core";

import type {
  AdminPaginatedResponse,
  AdminSippSchedule,
  AdminSippStatusResponse,
  AdminSippSyncResponse,
} from "@/lib/cms-admin-types";

// ── SIPP Schedule sync ──────────────────────────────────────

export async function syncSippSchedules(date?: string): Promise<AdminSippSyncResponse> {
  return adminRequest<AdminSippSyncResponse>("admin/sipp-schedules/sync", {
    method: "POST",
    body: date ? { date } : undefined,
    timeoutMs: 120_000,
  });
}

export async function getSippScheduleStatus(): Promise<AdminSippStatusResponse> {
  return adminRequest<AdminSippStatusResponse>("admin/sipp-schedules/status");
}

export async function listSippSchedules(
  params?: Record<string, string | number | undefined>,
  signal?: AbortSignal,
): Promise<AdminPaginatedResponse<AdminSippSchedule>> {
  return adminRequest<AdminPaginatedResponse<AdminSippSchedule>>(
    "admin/sipp-schedules",
    { searchParams: params, signal },
  );
}
