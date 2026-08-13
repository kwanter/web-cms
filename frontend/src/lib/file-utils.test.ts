import { describe, expect, it } from "vitest";

import { formatBytes, formatDate, truncateText } from "@/lib/file-utils";

describe("truncateText", () => {
  it("returns text unchanged when under max length", () => {
    expect(truncateText("short", 10)).toBe("short");
  });

  it("truncates with ellipsis when over max length", () => {
    expect(truncateText("hello world", 8)).toBe("hello...");
  });
});

describe("formatDate", () => {
  it("formats ISO date in Indonesian locale", () => {
    const formatted = formatDate("2026-08-13T00:00:00.000Z");
    expect(formatted).toContain("Agustus");
    expect(formatted).toContain("2026");
  });
});

describe("formatBytes", () => {
  it("formats bytes", () => {
    expect(formatBytes(512)).toBe("512.0 B");
  });

  it("formats kilobytes", () => {
    expect(formatBytes(1024)).toBe("1.0 KB");
  });

  it("formats megabytes", () => {
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });

  it("formats gigabytes", () => {
    expect(formatBytes(2 * 1024 * 1024 * 1024)).toBe("2.0 GB");
  });
});
