import type { WpStatus } from "@/components/cms/wp-editor/wp-editor-types";

export interface WpPublication {
  status: WpStatus;
  publishedAt: string | null;
}

/**
 * Why this status/date pair cannot be saved, or `null` when it can.
 *
 * Only one pair is illegal: `scheduled` without a date. The publishing command
 * promotes rows whose date has passed and ignores the rest, so such a row would
 * sit in "scheduled" forever and never reach the public site. The API rejects
 * the same pair, so this check is the editor's early warning, not the gate.
 */
export function publicationProblem({ status, publishedAt }: WpPublication): string | null {
  if (status === "scheduled" && !publishedAt) {
    return "Status Scheduled memerlukan tanggal jadwal publish.";
  }
  return null;
}

/**
 * Status the primary topbar action writes. A draft publishes; a scheduled or
 * published record keeps its status, so picking "Scheduled" in the sidebar is
 * no longer overwritten by every save.
 */
export function primarySaveStatus(status: WpStatus): WpStatus {
  return status === "draft" ? "published" : status;
}

const PRIMARY_LABELS: Record<WpStatus, string> = {
  draft: "Publish",
  scheduled: "Jadwalkan",
  published: "Update",
};

export function primarySaveLabel(status: WpStatus): string {
  return PRIMARY_LABELS[status];
}
