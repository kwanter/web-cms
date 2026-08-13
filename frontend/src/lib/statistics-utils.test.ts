import { describe, expect, it } from "vitest";

import {
  STATISTIC_MIN_YEAR,
  STATISTIC_MONTH_OPTIONS,
  calcPaginationRange,
  currentStatisticMonth,
  currentStatisticYear,
  formatStatisticDate,
  formatStatisticNumber,
  statisticYearOptions,
} from "@/lib/statistics-utils";

import type { AdminPaginatedResponse } from "@/lib/cms-admin-types";

function meta(overrides: Partial<AdminPaginatedResponse<unknown>["meta"]>): AdminPaginatedResponse<unknown>["meta"] {
  return {
    current_page: overrides.current_page ?? 1,
    last_page: overrides.last_page ?? 1,
    per_page: overrides.per_page ?? 10,
    total: overrides.total ?? 0,
  };
}

describe("formatStatisticDate", () => {
  it("formats an ISO date in id-ID short form", () => {
    const out = formatStatisticDate("2026-08-13");
    expect(out).toContain("13");
    expect(out).toContain("Agu");
    expect(out).toContain("2026");
  });
});

describe("formatStatisticNumber", () => {
  it("formats thousands with id-ID grouping", () => {
    expect(formatStatisticNumber(1000)).toBe("1.000");
  });

  it("preserves decimal fraction with id-ID separator", () => {
    expect(formatStatisticNumber(1234.5)).toBe("1.234,5");
  });

  it("returns 0 for undefined/null", () => {
    expect(formatStatisticNumber(undefined)).toBe("0");
    expect(formatStatisticNumber(null)).toBe("0");
  });

  it("renders zero explicitly", () => {
    expect(formatStatisticNumber(0)).toBe("0");
  });
});

describe("calcPaginationRange", () => {
  it("computes start/end for the first full page", () => {
    expect(calcPaginationRange(meta({ current_page: 1, per_page: 10, total: 25 }))).toEqual({
      start: 1,
      end: 10,
    });
  });

  it("clamps end to total on the last partial page", () => {
    expect(calcPaginationRange(meta({ current_page: 3, per_page: 10, total: 25 }))).toEqual({
      start: 21,
      end: 25,
    });
  });

  it("hits the boundary cleanly when total is an exact multiple", () => {
    expect(calcPaginationRange(meta({ current_page: 2, per_page: 10, total: 20 }))).toEqual({
      start: 11,
      end: 20,
    });
  });
});

describe("currentStatisticMonth / currentStatisticYear", () => {
  it("returns the current 2-digit month", () => {
    const expected = String(new Date().getMonth() + 1).padStart(2, "0");
    expect(currentStatisticMonth()).toBe(expected);
    expect(currentStatisticMonth()).toMatch(/^\d{2}$/);
  });

  it("returns the current year as a string", () => {
    expect(currentStatisticYear()).toBe(String(new Date().getFullYear()));
  });
});

describe("statisticYearOptions", () => {
  it("spans from current year down to MIN_YEAR + 1, descending", () => {
    const currentYear = new Date().getFullYear();
    const options = statisticYearOptions();
    expect(options[0]).toBe(currentYear);
    expect(options[options.length - 1]).toBe(STATISTIC_MIN_YEAR + 1);
    expect(options).toHaveLength(currentYear - STATISTIC_MIN_YEAR);
  });

  it("is strictly descending with no duplicates", () => {
    const options = statisticYearOptions();
    for (let i = 1; i < options.length; i += 1) {
      expect(options[i]).toBeLessThan(options[i - 1]);
    }
    expect(new Set(options).size).toBe(options.length);
  });
});

describe("constants", () => {
  it("STATISTIC_MONTH_OPTIONS has 12 entries from 01 to 12", () => {
    expect(STATISTIC_MONTH_OPTIONS).toHaveLength(12);
    expect(STATISTIC_MONTH_OPTIONS.map((m) => m.value)).toEqual([
      "01", "02", "03", "04", "05", "06",
      "07", "08", "09", "10", "11", "12",
    ]);
  });

  it("STATISTIC_MIN_YEAR is a reasonable past year", () => {
    expect(STATISTIC_MIN_YEAR).toBeGreaterThan(2000);
    expect(STATISTIC_MIN_YEAR).toBeLessThanOrEqual(new Date().getFullYear());
  });
});
