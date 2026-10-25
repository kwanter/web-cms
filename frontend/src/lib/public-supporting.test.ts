import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  extractRecordLinks,
  extractVisitorStats,
} from "@/lib/public-supporting";

// The pure helpers live in a NEUTRAL module (no "use client") so server
// components can call them during render. Importing them from the client
// widget barrel throws at runtime: "Attempted to call … from the server
// but … is on the client". These assertions pin the boundary.

function readSource(path: string): string {
  return readFileSync(path, "utf8");
}

describe("public supporting neutral module", () => {
  it("extracts configured record links, dropping unsafe or blank values", () => {
    const links = extractRecordLinks(
      {
        sidebar_links: {
          "Mahkamah Agung RI": "https://mahkamahagung.go.id",
          "Halaman internal": "/halaman/profil",
          Berbahaya: "javascript:alert(1)",
          Kosong: "",
          Rusak: 42,
        },
      },
      "sidebar_links",
    );

    expect(links).toEqual([
      { label: "Mahkamah Agung RI", href: "https://mahkamahagung.go.id/" },
      { label: "Halaman internal", href: "/halaman/profil" },
    ]);
  });

  it("returns nothing for missing or malformed records — no invented links", () => {
    expect(extractRecordLinks(undefined, "sidebar_links")).toEqual([]);
    expect(extractRecordLinks({}, "sidebar_links")).toEqual([]);
    expect(extractRecordLinks({ sidebar_links: "bukan-record" }, "sidebar_links")).toEqual([]);
    expect(extractRecordLinks({ sidebar_links: ["a", "b"] }, "sidebar_links")).toEqual([]);
  });

  it("extracts social links from their own settings record", () => {
    const links = extractRecordLinks(
      { social_links: { YouTube: "https://youtube.test/@pn", Facebook: "javascript:x" } },
      "social_links",
    );

    expect(links).toEqual([{ label: "YouTube", href: "https://youtube.test/@pn" }]);
  });

  it("passes visitor payload numbers through unchanged, including real zeros", () => {
    const stats = extractVisitorStats({ total: 150234, today: 0, week: 512, month: 4210, year: 38120 });

    expect(stats).toEqual({ total: 150234, today: 0, week: 512, month: 4210, year: 38120 });
  });

  it("marks individual missing metrics as null without inventing defaults", () => {
    expect(extractVisitorStats({ total: 10, today: "bukan-angka", month: null })).toEqual({
      total: 10,
      today: null,
      week: null,
      month: null,
      year: null,
    });
  });

  it("returns null for absent, malformed, or fully-empty payloads", () => {
    expect(extractVisitorStats(undefined)).toBeNull();
    expect(extractVisitorStats("10")).toBeNull();
    expect(extractVisitorStats({})).toBeNull();
    expect(extractVisitorStats({ total: null, today: null, week: null, month: null, year: null })).toBeNull();
  });
});

describe("server/client boundary for supporting helpers", () => {
  it("keeps the neutral helper module free of the use client directive", () => {
    const source = readSource("src/lib/public-supporting.ts");

    // No directive at the top and no directive statement anywhere (the doc
    // comment may mention it, a directive line is what makes it client-only).
    expect(source.trimStart().startsWith('"use client"'), "neutral module must not open with the directive").toBe(false);
    expect(
      /^\s*["']use client["'];?\s*$/m.test(source),
      "neutral module must not contain a directive line",
    ).toBe(false);
  });

  it("has server routes importing the helpers from the neutral module only", () => {
    const serverFiles = [
      "src/app/(public)/page.tsx",
      "src/app/(public)/_shared/create-post-detail-page.tsx",
    ];

    for (const path of serverFiles) {
      const source = readSource(path);
      expect(
        source.includes('from "@/lib/public-supporting"'),
        `${path} must import supporting helpers from the neutral module`,
      ).toBe(true);
      expect(
        source.includes('extractRecordLinks } from "@/components/public/supporting'),
        `${path} must not import helper functions from the client widget barrel`,
      ).toBe(false);
    }
  });

  it("does not re-export helper functions from the client widget barrel", () => {
    const source = readFileSync("src/components/public/supporting.tsx", "utf8");

    expect(source).not.toMatch(/export\s*\{[^}]*extractRecordLinks/);
    expect(source).not.toContain('export * from "@/lib/public-supporting"');
    expect(source).not.toContain('export { extractVisitorStats }');
  });
});
