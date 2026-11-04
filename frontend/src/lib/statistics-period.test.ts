import { describe, expect, it } from "vitest";

import {
  STATISTICS_MONTHS_ID,
  currentStatisticsPeriod,
  currentStatisticsYear,
  isAllowedStatisticsPeriod,
  isValidStatisticsPeriod,
  statisticsYearRange,
} from "./statistics-period";

describe("STATISTICS_MONTHS_ID", () => {
  it("holds the twelve Indonesian month names, index 0 = month 1", () => {
    expect(STATISTICS_MONTHS_ID).toHaveLength(12);
    expect(STATISTICS_MONTHS_ID[0]).toBe("Januari");
    expect(STATISTICS_MONTHS_ID[9]).toBe("Oktober");
    expect(STATISTICS_MONTHS_ID[11]).toBe("Desember");
  });
});

describe("currentStatisticsYear", () => {
  it("uses Asia/Makassar, not the server timezone", () => {
    // 2026-01-01T00:30+08:00 is 2025-12-31T16:30Z: UTC says 2025, the
    // court's WITA clock says 2026.
    expect(currentStatisticsYear(new Date("2026-01-01T00:30:00+08:00"))).toBe(2026);
    expect(currentStatisticsYear(new Date("2025-12-31T15:59:00Z"))).toBe(2025);
  });
});

describe("currentStatisticsPeriod", () => {
  it("returns YYYY-MM for the Makassar calendar month", () => {
    expect(currentStatisticsPeriod(new Date("2026-10-31T03:00:00Z"))).toBe("2026-10");
    expect(currentStatisticsPeriod(new Date("2025-12-31T16:30:00Z"))).toBe("2026-01");
  });
});

describe("statisticsYearRange", () => {
  it("returns six newest-first years, currentYear-5..currentYear inclusive", () => {
    expect(statisticsYearRange(2026)).toEqual([2026, 2025, 2024, 2023, 2022, 2021]);
  });
});

describe("isValidStatisticsPeriod", () => {
  it("accepts strict YYYY-MM", () => {
    expect(isValidStatisticsPeriod("2026-10")).toBe(true);
    expect(isValidStatisticsPeriod("2021-01")).toBe(true);
  });

  it("rejects malformed month and year strings", () => {
    expect(isValidStatisticsPeriod("2026-13")).toBe(false);
    expect(isValidStatisticsPeriod("2026-00")).toBe(false);
    expect(isValidStatisticsPeriod("2026-1")).toBe(false);
    expect(isValidStatisticsPeriod("10-2026")).toBe(false);
    expect(isValidStatisticsPeriod("2026/10")).toBe(false);
    expect(isValidStatisticsPeriod("2026-10T10:00")).toBe(false);
    expect(isValidStatisticsPeriod("")).toBe(false);
  });
});

describe("isAllowedStatisticsPeriod", () => {
  const now = new Date("2026-10-31T03:00:00Z"); // Makassar: 2026-10-31

  it("accepts the current year and the six-year lower bound", () => {
    expect(isAllowedStatisticsPeriod("2026-10", now)).toBe(true);
    expect(isAllowedStatisticsPeriod("2026-12", now)).toBe(true);
    expect(isAllowedStatisticsPeriod("2021-01", now)).toBe(true);
  });

  it("rejects years outside currentYear-5..currentYear", () => {
    expect(isAllowedStatisticsPeriod("2020-12", now)).toBe(false);
    expect(isAllowedStatisticsPeriod("2027-01", now)).toBe(false);
  });

  it("rejects malformed periods regardless of range", () => {
    expect(isAllowedStatisticsPeriod("2026-13", now)).toBe(false);
  });
});
