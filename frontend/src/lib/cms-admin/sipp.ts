import { adminRequest } from "./core";

import type { AdminSippStatusResponse, AdminSippSyncResponse } from "@/lib/cms-admin-types";

// ── SIPP Schedule sync ──────────────────────────────────────

export async function syncSippSchedules(date?: string): Promise<AdminSippSyncResponse> {
  return adminRequest<AdminSippSyncResponse>("admin/sipp-schedules/sync", {
    method: "POST",
    body: date ? { date } : undefined,
  });
}

export async function getSippScheduleStatus(): Promise<AdminSippStatusResponse> {
  return adminRequest<AdminSippStatusResponse>("admin/sipp-schedules/status");
}
