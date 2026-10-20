import { adminRequest } from "./core";

import type {
  AdminPaginatedResponse,
  AdminSippPingResponse,
  AdminSippPushTokenResponse,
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

/** Probe SIPP web reachability + API key acceptance from this server. */
export async function pingSippServer(): Promise<AdminSippPingResponse> {
  return adminRequest<AdminSippPingResponse>("admin/sipp-schedules/ping", {
    method: "POST",
    timeoutMs: 30_000,
  });
}

/** Issue the office-LAN push token (plaintext returned exactly once). */
export async function issueSippPushToken(): Promise<AdminSippPushTokenResponse> {
  return adminRequest<AdminSippPushTokenResponse>("admin/sipp-schedules/push-token", {
    method: "POST",
    timeoutMs: 30_000,
  });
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
