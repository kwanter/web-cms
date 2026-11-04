/**
 * Shared period math for the case-statistics widgets and their same-origin
 * proxy. The court operates in Asia/Makassar (WITA, UTC+8), so "current
 * month/year" is derived there, never from the server or browser timezone.
 */

export const STATISTICS_MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

/** Strict `YYYY-MM` with a real calendar month (01-12). */
export const STATISTICS_PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** How far back the statistics selectors may reach: currentYear-5..currentYear. */
export const STATISTICS_YEARS_BACK = 5;

const MAKASSAR_YEAR_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Makassar",
  year: "numeric",
});

const MAKASSAR_MONTH_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Makassar",
  month: "2-digit",
});

export function currentStatisticsYear(now: Date = new Date()): number {
  return Number(MAKASSAR_YEAR_FORMATTER.format(now));
}

export function currentStatisticsPeriod(now: Date = new Date()): string {
  return `${currentStatisticsYear(now)}-${MAKASSAR_MONTH_FORMATTER.format(now)}`;
}

/** Newest-first selector years: [currentYear .. currentYear-5]. */
export function statisticsYearRange(currentYear: number): number[] {
  return Array.from({ length: STATISTICS_YEARS_BACK + 1 }, (_, i) => currentYear - i);
}

export function isValidStatisticsPeriod(value: string): boolean {
  return STATISTICS_PERIOD_PATTERN.test(value);
}

/** Format-valid AND within the reachable year window in Makassar time. */
export function isAllowedStatisticsPeriod(value: string, now: Date = new Date()): boolean {
  if (!isValidStatisticsPeriod(value)) return false;

  const year = Number(value.slice(0, 4));
  const currentYear = currentStatisticsYear(now);
  return year >= currentYear - STATISTICS_YEARS_BACK && year <= currentYear;
}
