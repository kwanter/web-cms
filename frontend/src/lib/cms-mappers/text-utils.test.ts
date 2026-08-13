import { describe, expect, it } from "vitest";

import { decodeBasicHtmlEntities, stripHtml } from "@/lib/cms-mappers/text-utils";

describe("stripHtml", () => {
  it("removes tags and normalizes whitespace", () => {
    expect(stripHtml("<p>Hello</p>   <strong>world</strong>")).toBe("Hello world");
  });

  it("removes script and style blocks entirely", () => {
    expect(stripHtml("<script>alert(1)</script><p>safe</p><style>.x{}</style>")).toBe("safe");
  });

  it("returns empty string for null/undefined/empty", () => {
    expect(stripHtml(null)).toBe("");
    expect(stripHtml(undefined)).toBe("");
    expect(stripHtml("")).toBe("");
  });
});

describe("decodeBasicHtmlEntities", () => {
  it("decodes named and numeric entities", () => {
    expect(decodeBasicHtmlEntities("a &amp; b &lt;tag&gt; &#65; &#x42;")).toBe(
      "a & b <tag> A B",
    );
  });

  it("decodes apostrophes and quotes", () => {
    expect(decodeBasicHtmlEntities("it&#039;s &quot;quoted&quot;")).toBe('it\'s "quoted"');
  });
});
