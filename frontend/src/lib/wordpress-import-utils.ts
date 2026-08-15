import type { WordPressImportRun } from "@/lib/cms-admin-types";

export type WordPressImportActionName = "analyze" | "dry-run" | "import" | "import-media" | "refresh";

/**
 * Round-8 freeze mirror of the backend WORDPRESS_IMPORT_ENABLED gate.
 * Default OFF: the backend 404s wordpress-import routes unless enabled, so
 * the admin UI must hide the nav entry and the page itself unless this is
 * explicitly "true" at build time.
 */
export function isWordPressImportEnabled(): boolean {
  return process.env.NEXT_PUBLIC_WORDPRESS_IMPORT_ENABLED === "true";
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function statusLabel(status: string | undefined) {
  if (!status) return "Belum ada";
  return ({ running: "Berjalan", success: "Sukses", partial: "Sebagian", failed: "Gagal" } as Record<string, string>)[status] ?? status;
}

export function statusTone(status: string | undefined): "green" | "amber" | "red" | "blue" | "neutral" {
  if (status === "success") return "green";
  if (status === "partial" || status === "running") return "amber";
  if (status === "failed") return "red";
  return "neutral";
}

export function runMeta(run: WordPressImportRun | null): Record<string, unknown> {
  const meta = run?.meta_json;
  return meta && typeof meta === "object" && !Array.isArray(meta) ? meta : {};
}

export function metaNumber(meta: Record<string, unknown>, key: string): number | null {
  const value = meta[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function metaText(meta: Record<string, unknown>, key: string): string | null {
  const value = meta[key];
  return typeof value === "string" && value !== "" ? value : null;
}

export function metaBool(meta: Record<string, unknown>, key: string): boolean | null {
  const value = meta[key];
  return typeof value === "boolean" ? value : null;
}

export function formatMaybeNumber(value: number | null) {
  return value ?? "-";
}
