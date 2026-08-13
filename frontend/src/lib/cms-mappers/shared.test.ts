import { describe, expect, it } from "vitest";

import {
  getBooleanSetting,
  getNumberSetting,
  getRecordSetting,
  getStringSetting,
  safeRemoteUrl,
} from "@/lib/cms-mappers/shared";

describe("safeRemoteUrl", () => {
  it("returns null for empty/relative/unsafe schemes", () => {
    expect(safeRemoteUrl(null)).toBeNull();
    expect(safeRemoteUrl("/relative/path")).toBeNull();
    expect(safeRemoteUrl("javascript:alert(1)")).toBeNull();
    expect(safeRemoteUrl("data:text/html,x")).toBeNull();
  });

  it("allows http and https absolute URLs", () => {
    expect(safeRemoteUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(safeRemoteUrl("http://example.com/a")).toBe("http://example.com/a");
  });

  it("restricts embed mode to known media hosts", () => {
    expect(safeRemoteUrl("https://www.youtube.com/watch?v=abc", { embed: true }))
      .toBe("https://www.youtube.com/watch?v=abc");
    expect(safeRemoteUrl("https://player.vimeo.com/video/1", { embed: true }))
      .toBe("https://player.vimeo.com/video/1");
    expect(safeRemoteUrl("https://evil.com/embed", { embed: true })).toBeNull();
  });
});

describe("setting getters", () => {
  const settings = {
    str: "value",
    boolTrue: true,
    boolString: "1",
    number: 42,
    numberString: "3.5",
    record: { a: "x", b: 2, c: "y" },
  };

  it("getStringSetting returns string or fallback", () => {
    expect(getStringSetting(settings, "str", "fb")).toBe("value");
    expect(getStringSetting(settings, "missing", "fb")).toBe("fb");
    expect(getStringSetting(undefined, "str", "fb")).toBe("fb");
  });

  it("getBooleanSetting coerces bool and 'true'/'1'", () => {
    expect(getBooleanSetting(settings, "boolTrue", false)).toBe(true);
    expect(getBooleanSetting(settings, "boolString", false)).toBe(true);
    expect(getBooleanSetting(settings, "missing", true)).toBe(true);
  });

  it("getNumberSetting coerces number and numeric string", () => {
    expect(getNumberSetting(settings, "number", 0)).toBe(42);
    expect(getNumberSetting(settings, "numberString", 0)).toBe(3.5);
    expect(getNumberSetting(settings, "missing", 9)).toBe(9);
  });

  it("getRecordSetting keeps only string values", () => {
    expect(getRecordSetting(settings, "record")).toEqual({ a: "x", c: "y" });
    expect(getRecordSetting(settings, "missing")).toEqual({});
  });
});
