import type { AdminIntegrationRunStatus } from "@/lib/cms-admin-types";

export type SyncAction = "rolling" | "date";

/** id-ID short date+time for integration-run timestamps. */
export function formatDateTime(dt: string | null): string {
  if (!dt) return "-";
  return new Date(dt).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** id-ID short date for failed-date lists and schedule table cells. */
export function formatDate(d: string): string {
  return new Date(d).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Query string for the paginated `/admin/sipp-schedules` list. */
export function buildScheduleQuery(
  params: Record<string, string | number>,
): string {
  return new URLSearchParams(
    Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== ""),
    ) as Record<string, string>,
  ).toString();
}

/** Today's date as `YYYY-MM-DD`, the default value of the sync-date input. */
export function toTodayIso(): string {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}

/** Indonesian display label per integration-run status. */
export const SIPP_RUN_STATUS_LABEL: Record<AdminIntegrationRunStatus, string> = {
  running: "Berjalan",
  success: "Berhasil",
  partial: "Sebagian",
  failed: "Gagal",
};
