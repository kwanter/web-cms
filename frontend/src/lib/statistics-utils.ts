import type { AdminPaginatedResponse } from "@/lib/cms-admin-types";

export const STATISTIC_MONTH_OPTIONS = [
  { value: "01", label: "Januari" },
  { value: "02", label: "Februari" },
  { value: "03", label: "Maret" },
  { value: "04", label: "April" },
  { value: "05", label: "Mei" },
  { value: "06", label: "Juni" },
  { value: "07", label: "Juli" },
  { value: "08", label: "Agustus" },
  { value: "09", label: "September" },
  { value: "10", label: "Oktober" },
  { value: "11", label: "November" },
  { value: "12", label: "Desember" },
] as const;

export const STATISTIC_MIN_YEAR = 2011;

export function formatStatisticDate(value: string): string {
  return new Date(value).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatStatisticNumber(value: number | undefined | null): string {
  return (value ?? 0).toLocaleString("id-ID");
}

export function calcPaginationRange(
  meta: AdminPaginatedResponse<unknown>["meta"],
): { start: number; end: number } {
  const start = (meta.current_page - 1) * meta.per_page + 1;
  const end = Math.min(meta.current_page * meta.per_page, meta.total);
  return { start, end };
}

export function currentStatisticMonth(): string {
  return new Date().toLocaleDateString("id-ID", { month: "2-digit" }).replace(/\D/g, "").padStart(2, "0");
}

export function currentStatisticYear(): string {
  return new Date().getFullYear().toString();
}

export function statisticYearOptions(): number[] {
  const currentYear = new Date().getFullYear();
  return Array.from({ length: currentYear - STATISTIC_MIN_YEAR }, (_, i) => currentYear - i);
}
