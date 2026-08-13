import { describe, expect, it } from "vitest";

import {
  SIPP_RUN_STATUS_LABEL,
  buildScheduleQuery,
  formatDate,
  formatDateTime,
  toTodayIso,
} from "@/lib/sipp-utils";

describe("formatDateTime", () => {
  it("returns dash for null", () => {
    expect(formatDateTime(null)).toBe("-");
  });

  it("formats a valid ISO timestamp with id-ID components", () => {
    const out = formatDateTime("2026-08-13T10:30:00Z");
    expect(out).toContain("13");
    expect(out).toContain("Agu");
    expect(out).toContain("2026");
  });

  it("returns Invalid Date marker for unparseable input", () => {
    expect(formatDateTime("not-a-date")).toBe("Invalid Date");
  });
});

describe("formatDate", () => {
  it("formats an ISO date in id-ID short form", () => {
    const out = formatDate("2026-08-13");
    expect(out).toContain("13");
    expect(out).toContain("Agu");
    expect(out).toContain("2026");
  });

  it("returns Invalid Date marker for unparseable input", () => {
    expect(formatDate("garbage")).toBe("Invalid Date");
  });
});

describe("buildScheduleQuery", () => {
  it("serializes all non-empty params", () => {
    expect(buildScheduleQuery({ page: 1, per_page: 10 })).toBe("page=1&per_page=10");
  });

  it("drops params whose value is an empty string", () => {
    expect(buildScheduleQuery({ search: "", page: 2 })).toBe("page=2");
  });

  it("keeps zero-valued numeric params (0 is not empty)", () => {
    expect(buildScheduleQuery({ page: 0 })).toBe("page=0");
  });

  it("returns empty string for no params", () => {
    expect(buildScheduleQuery({})).toBe("");
  });
});

describe("toTodayIso", () => {
  it("returns today's date as YYYY-MM-DD", () => {
    const now = new Date();
    const expected = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate(),
    ).padStart(2, "0")}`;
    expect(toTodayIso()).toBe(expected);
  });

  it("matches the YYYY-MM-DD shape", () => {
    expect(toTodayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("SIPP_RUN_STATUS_LABEL", () => {
  it("has a label for every known run status", () => {
    expect(Object.keys(SIPP_RUN_STATUS_LABEL).sort()).toEqual(
      ["failed", "partial", "running", "success"],
    );
  });

  it("maps status codes to Indonesian labels", () => {
    expect(SIPP_RUN_STATUS_LABEL.running).toBe("Berjalan");
    expect(SIPP_RUN_STATUS_LABEL.success).toBe("Berhasil");
    expect(SIPP_RUN_STATUS_LABEL.partial).toBe("Sebagian");
    expect(SIPP_RUN_STATUS_LABEL.failed).toBe("Gagal");
  });
});
