import { describe, expect, it } from "vitest";

import { decodeBasicHtmlEntities, stripHtml, toBreakableText, toPlainText } from "@/lib/cms-mappers/text-utils";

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

describe("toPlainText", () => {
  it("strips HTML tags and decodes entities", () => {
    expect(toPlainText("<p>Halo&nbsp;&amp;&nbsp;dunia</p>")).toBe("Halo & dunia");
  });

  it("collapses extra whitespace", () => {
    expect(toPlainText("<p>Baris   pertama</p>\n\n<p>  kedua </p>")).toBe("Baris pertama kedua");
  });

  it("returns empty string for null, undefined, empty, or whitespace-only HTML", () => {
    expect(toPlainText(null)).toBe("");
    expect(toPlainText(undefined)).toBe("");
    expect(toPlainText("")).toBe("");
    expect(toPlainText("<p>&nbsp;</p>")).toBe("");
  });
});

describe("toBreakableText", () => {
  it("turns non-breaking spaces into ordinary spaces without touching markup", () => {
    expect(toBreakableText("Konstruksi\u00a0Hukum")).toBe("Konstruksi Hukum");
    expect(toBreakableText("<p>Pasal\u00a0184</p>")).toBe("<p>Pasal 184</p>");
    expect(toBreakableText("")).toBe("");
  });
});
