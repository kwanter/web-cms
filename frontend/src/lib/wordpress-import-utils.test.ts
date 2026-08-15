import { describe, expect, it } from "vitest";

import {
  formatDate,
  formatMaybeNumber,
  isWordPressImportEnabled,
  metaBool,
  metaNumber,
  metaText,
  runMeta,
  statusLabel,
  statusTone,
} from "@/lib/wordpress-import-utils";

import type { WordPressImportRun } from "@/lib/cms-admin-types";

function run(overrides: Partial<WordPressImportRun>): WordPressImportRun {
  return {
    id: overrides.id ?? 1,
    source_type: overrides.source_type ?? "wordpress",
    source_path: overrides.source_path ?? "",
    status: overrides.status ?? "success",
    imported_count: overrides.imported_count ?? 0,
    skipped_count: overrides.skipped_count ?? 0,
    failed_count: overrides.failed_count ?? 0,
    started_at: overrides.started_at ?? null,
    finished_at: overrides.finished_at ?? null,
    error_message: overrides.error_message ?? null,
    meta_json: overrides.meta_json,
    created_at: overrides.created_at,
    updated_at: overrides.updated_at,
  };
}

describe("formatDate", () => {
  it("returns dash for null/undefined/empty", () => {
    expect(formatDate(null)).toBe("-");
    expect(formatDate(undefined)).toBe("-");
    expect(formatDate("")).toBe("-");
  });

  it("formats a valid date with id-ID medium style", () => {
    const out = formatDate("2026-08-13T00:00:00Z");
    expect(out).toContain("Agu");
    expect(out).toContain("2026");
  });

  it("throws RangeError for unparseable input (Intl.format rejects invalid dates)", () => {
    expect(() => formatDate("not-a-date")).toThrow(RangeError);
  });
});

describe("statusLabel", () => {
  it("maps every known status to its Indonesian label", () => {
    expect(statusLabel("running")).toBe("Berjalan");
    expect(statusLabel("success")).toBe("Sukses");
    expect(statusLabel("partial")).toBe("Sebagian");
    expect(statusLabel("failed")).toBe("Gagal");
  });

  it("returns the placeholder for missing status", () => {
    expect(statusLabel(undefined)).toBe("Belum ada");
  });

  it("passes through unknown statuses verbatim", () => {
    expect(statusLabel("queued")).toBe("queued");
  });
});

describe("statusTone", () => {
  it("returns green for success", () => {
    expect(statusTone("success")).toBe("green");
  });

  it("returns amber for running and partial", () => {
    expect(statusTone("running")).toBe("amber");
    expect(statusTone("partial")).toBe("amber");
  });

  it("returns red for failed", () => {
    expect(statusTone("failed")).toBe("red");
  });

  it("falls back to neutral for unknown / missing status", () => {
    expect(statusTone(undefined)).toBe("neutral");
    expect(statusTone("queued")).toBe("neutral");
  });
});

describe("runMeta", () => {
  it("returns the meta_json object when present", () => {
    expect(runMeta(run({ meta_json: { a: 1 } }))).toEqual({ a: 1 });
  });

  it("returns empty object for null run", () => {
    expect(runMeta(null)).toEqual({});
  });

  it("returns empty object when meta_json is missing or null", () => {
    expect(runMeta(run({}))).toEqual({});
    expect(runMeta(run({ meta_json: null }))).toEqual({});
  });

  it("rejects arrays (only plain objects pass)", () => {
    expect(runMeta(run({ meta_json: [1, 2, 3] as unknown as Record<string, unknown> }))).toEqual(
      {},
    );
  });
});

describe("metaNumber", () => {
  it("returns a finite number", () => {
    expect(metaNumber({ count: 5 }, "count")).toBe(5);
  });

  it("returns null for Infinity / NaN", () => {
    expect(metaNumber({ count: Infinity }, "count")).toBeNull();
    expect(metaNumber({ count: Number.NaN }, "count")).toBeNull();
  });

  it("returns null for non-number values", () => {
    expect(metaNumber({ count: "5" }, "count")).toBeNull();
    expect(metaNumber({ count: true }, "count")).toBeNull();
  });

  it("returns null for missing keys", () => {
    expect(metaNumber({}, "count")).toBeNull();
  });
});

describe("metaText", () => {
  it("returns a non-empty string", () => {
    expect(metaText({ name: "x" }, "name")).toBe("x");
  });

  it("returns null for empty string", () => {
    expect(metaText({ name: "" }, "name")).toBeNull();
  });

  it("returns null for non-string values", () => {
    expect(metaText({ name: 5 }, "name")).toBeNull();
  });

  it("returns null for missing keys", () => {
    expect(metaText({}, "name")).toBeNull();
  });
});

describe("metaBool", () => {
  it("returns true and false as-is", () => {
    expect(metaBool({ flag: true }, "flag")).toBe(true);
    expect(metaBool({ flag: false }, "flag")).toBe(false);
  });

  it("returns null for truthy/falsy non-booleans", () => {
    expect(metaBool({ flag: "true" }, "flag")).toBeNull();
    expect(metaBool({ flag: 0 }, "flag")).toBeNull();
  });

  it("returns null for missing keys", () => {
    expect(metaBool({}, "flag")).toBeNull();
  });
});

describe("formatMaybeNumber", () => {
  it("renders a number", () => {
    expect(formatMaybeNumber(7)).toBe(7);
  });

  it("renders dash for null", () => {
    expect(formatMaybeNumber(null)).toBe("-");
  });
});

describe("isWordPressImportEnabled", () => {
  it("is false by default (flag unset)", () => {
    delete process.env.NEXT_PUBLIC_WORDPRESS_IMPORT_ENABLED;
    expect(isWordPressImportEnabled()).toBe(false);
  });

  it("is true only for the literal string true", () => {
    process.env.NEXT_PUBLIC_WORDPRESS_IMPORT_ENABLED = "true";
    expect(isWordPressImportEnabled()).toBe(true);
    process.env.NEXT_PUBLIC_WORDPRESS_IMPORT_ENABLED = "1";
    expect(isWordPressImportEnabled()).toBe(false);
    process.env.NEXT_PUBLIC_WORDPRESS_IMPORT_ENABLED = "TRUE";
    expect(isWordPressImportEnabled()).toBe(false);
    delete process.env.NEXT_PUBLIC_WORDPRESS_IMPORT_ENABLED;
  });
});
