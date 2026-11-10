import { describe, expect, it } from "vitest";

import {
  clampPage,
  isPastLastPage,
  lastUsablePage,
  pageHref,
  parseGalleryType,
  parsePageParam,
} from "@/lib/public-page";

describe("parsePageParam", () => {
  it("accepts a positive integer", () => {
    expect(parsePageParam("3")).toBe(3);
  });

  it("falls back to page 1 for missing, empty, or non-numeric values", () => {
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam("")).toBe(1);
    expect(parsePageParam("abc")).toBe(1);
  });

  it("rejects zero, negatives, and fractions", () => {
    expect(parsePageParam("0")).toBe(1);
    expect(parsePageParam("-4")).toBe(1);
    expect(parsePageParam("2.5")).toBe(1);
  });

  it("uses the first value when the param is repeated", () => {
    expect(parsePageParam(["4", "9"])).toBe(4);
  });
});

describe("lastUsablePage", () => {
  it("never reports a page below 1", () => {
    expect(lastUsablePage(0)).toBe(1);
    expect(lastUsablePage(-3)).toBe(1);
    expect(lastUsablePage(Number.NaN)).toBe(1);
  });

  it("keeps a real last page", () => {
    expect(lastUsablePage(7)).toBe(7);
  });
});

describe("isPastLastPage", () => {
  it("is false inside the range and true beyond it", () => {
    expect(isPastLastPage(2, 3)).toBe(false);
    expect(isPastLastPage(3, 3)).toBe(false);
    expect(isPastLastPage(4, 3)).toBe(true);
  });

  it("treats an empty collection as page 1 only", () => {
    expect(isPastLastPage(1, 0)).toBe(false);
    expect(isPastLastPage(2, 0)).toBe(true);
  });
});

describe("clampPage", () => {
  it("clamps to the last page", () => {
    expect(clampPage(999, 2)).toBe(2);
  });

  it("leaves an in-range page alone", () => {
    expect(clampPage(2, 5)).toBe(2);
  });

  it("clamps an empty collection to page 1", () => {
    expect(clampPage(5, 0)).toBe(1);
  });
});

describe("pageHref", () => {
  it("omits page 1", () => {
    expect(pageHref("/berita", 1)).toBe("/berita");
  });

  it("adds the page for later pages", () => {
    expect(pageHref("/berita", 3)).toBe("/berita?page=3");
  });

  it("preserves filters and drops empty ones", () => {
    expect(
      pageHref("/jadwal-sidang", 2, { date: "2026-11-10", keyword: "", page: "9" }),
    ).toBe("/jadwal-sidang?date=2026-11-10&page=2");
  });

  it("keeps a filter-only URL when the page is 1", () => {
    expect(pageHref("/jadwal-sidang", 1, { keyword: "pidana" })).toBe(
      "/jadwal-sidang?keyword=pidana",
    );
  });
});

describe("parseGalleryType", () => {
  it("accepts the two real tabs", () => {
    expect(parseGalleryType("photo")).toBe("photo");
    expect(parseGalleryType("video")).toBe("video");
    expect(parseGalleryType("all")).toBe("all");
  });

  it("falls back to the whole collection for anything else", () => {
    expect(parseGalleryType(undefined)).toBe("all");
    expect(parseGalleryType("")).toBe("all");
    expect(parseGalleryType("audio")).toBe("all");
    expect(parseGalleryType(["photo", "video"])).toBe("photo");
  });
});
