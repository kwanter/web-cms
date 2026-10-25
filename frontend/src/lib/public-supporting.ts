import { safeRemoteUrl } from "@/lib/cms-mappers/shared";

/**
 * Pure supporting-data helpers and view types for the SK-127 public sidebar
 * (home + detail parity). NEUTRAL module: no "use client" directive — server
 * components (home page, detail page factory) call these during render, and
 * the client widgets in `components/public/supporting.tsx` import the types.
 *
 * Data rules: everything comes from data the page already fetched (homepage
 * settings + visitor_stats). Nothing is invented — a missing record yields
 * no links, a missing metric yields null, and a real configured zero is
 * preserved.
 */

export type SidebarLinkItem = { label: string; href: string };

export type PublicVisitorStats = {
  total: number | null;
  today: number | null;
  week: number | null;
  month: number | null;
  year: number | null;
};

export type PublicSupporting = {
  officialLinks?: SidebarLinkItem[];
  socialLinks?: SidebarLinkItem[];
  visitorStats?: PublicVisitorStats | null;
};

export type DetailSupporting = PublicSupporting & {
  settings?: Record<string, unknown>;
};

/**
 * Label→URL settings records (sidebar_links / social_links). Only safe
 * schemes survive (safeRemoteUrl blocks javascript: and friends); blank and
 * non-string entries are dropped. Nothing is invented for missing records.
 */
export function extractRecordLinks(
  settings: Record<string, unknown> | undefined,
  key: string,
): SidebarLinkItem[] {
  const record = settings?.[key];
  if (!record || typeof record !== "object" || Array.isArray(record)) return [];

  return Object.entries(record as Record<string, unknown>).flatMap(([label, value]) => {
    if (typeof value !== "string" || value.trim() === "") return [];
    const href = safeRemoteUrl(value, { allowRelative: true });
    return href ? [{ label, href }] : [];
  });
}

/** Validates the raw homepage.visitor_stats payload. Numeric strings are not
 * coerced; any-shape garbage yields null (never a default number). */
export function extractVisitorStats(raw: unknown): PublicVisitorStats | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;

  const source = raw as Record<string, unknown>;
  const pick = (key: string): number | null =>
    typeof source[key] === "number" && Number.isFinite(source[key])
      ? (source[key] as number)
      : null;

  const stats: PublicVisitorStats = {
    total: pick("total"),
    today: pick("today"),
    week: pick("week"),
    month: pick("month"),
    year: pick("year"),
  };

  const allMissing = Object.values(stats).every((value) => value === null);
  return allMissing ? null : stats;
}
