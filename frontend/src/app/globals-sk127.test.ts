import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

/**
 * SK-127 appended CSS block contract (globals.css). The redesign styles are
 * appended in one clearly marked block; these assertions keep its scoping
 * and contrast-token guarantees from regressing without needing a browser.
 */
function sk127Block(): string {
  const css = readFileSync("src/app/globals.css", "utf8");
  const marker = "SK-127 PUBLIC TEMPLATE";
  const start = css.indexOf(marker);
  expect(start, "the SK-127 block marker must exist in globals.css").toBeGreaterThan(-1);
  return css.slice(start);
}

describe("SK-127 CSS contrast tokens", () => {
  it("allows the loaded schedule search action to wrap on narrow screens", () => {
    const rule = sk127Block().match(/\.public-shell \.home-schedule-section \.button\s*\{[^}]*\}/)?.[0] ?? "";

    expect(rule).toContain("white-space: normal");
    expect(rule).toContain("max-width: 100%");
  });

  it("keeps public reading cards on the selected contrast-mode surface", () => {
    const rule = sk127Block().match(/\.public-shell \.surface\s*\{[^}]*\}/)?.[0] ?? "";

    expect(rule).toMatch(/background(?:-color)?:\s*var\(--surface/);
  });

  it("re-tokens hover backgrounds to the elevated surface (no bare cream hex)", () => {
    const block = sk127Block();
    const tileHover = block.match(/\.public-services__tile:hover\s*\{[^}]*\}/)?.[0] ?? "";

    expect(tileHover, "service tile hover rule").toContain("var(--surface-strong");
    expect(tileHover, "bare #fffaf5 background breaks dark/high contrast").not.toMatch(
      /background:\s*#fffaf5/,
    );
  });

  it("re-tokens title hovers to --display (never --brand-deep) on all three sections", () => {
    const block = sk127Block();

    const hoverSelectors = [
      "home-news-card:hover h3",
      "home-announcements__row:hover \\.home-announcements__title",
      "home-rss-group__row:hover \\.home-rss-group__title",
    ];

    for (const selector of hoverSelectors) {
      const rule = block.match(new RegExp(`\\.${selector}\\s*\\{[^}]*\\}`))?.[0] ?? "";
      expect(rule, `hover rule for ${selector} must exist`).not.toBe("");
      expect(rule, `${selector} must use var(--display)`).toContain("var(--display");
      expect(rule, `${selector} must not use --brand-deep`).not.toContain("--brand-deep");
    }
  });
});

describe("SK-127 header scoping", () => {
  it("keeps icon-only header actions at least 44 pixels in both dimensions", () => {
    const rule = sk127Block().match(/\.public-shell \.site-header__btn\s*\{[^}]*\}/)?.[0] ?? "";

    expect(rule).toContain("min-width: 44px");
    expect(rule).toContain("min-height: 44px");
  });

  it("prefixes the unified header selectors with .public-shell (base and media)", () => {
    const block = sk127Block();

    const selectors = [
      ".site-header__inner {",
      ".site-header__brand {",
      ".site-header__logo {",
      ".site-header__text {",
    ];

    for (const selector of selectors) {
      let searchFrom = 0;
      let found = 0;
      for (;;) {
        const at = block.indexOf(selector, searchFrom);
        if (at === -1) break;
        found += 1;
        const prefix = block.slice(Math.max(0, at - ".public-shell ".length), at);
        expect(
          prefix,
          `occurrence ${found} of "${selector}" must be prefixed with .public-shell`,
        ).toContain(".public-shell");
        searchFrom = at + 1;
      }
      expect(found, `selector "${selector}" must exist in the SK-127 block`).toBeGreaterThan(0);
    }
  });
});

describe("judicial feed layout", () => {
  it("uses two source columns on wide screens and a single column on phones", () => {
    const rules = [...sk127Block().matchAll(/\.home-rss-groups\s*\{([^}]*)\}/g)];
    expect(rules.some((rule) => rule[1].includes("grid-template-columns: minmax(0, 1fr)"))).toBe(true);
    expect(rules.some((rule) => rule[1].includes("grid-template-columns: repeat(2, minmax(0, 1fr))"))).toBe(true);
  });
});

describe("service tile contrast themes", () => {
  it("removes photo backgrounds in high and yellow-black contrast modes", () => {
    const block = sk127Block();
    expect(block).toContain('body[data-contrast="high"] .public-shell .public-services__tile--image');
    expect(block).toContain('body[data-contrast="yellow_black"] .public-shell .public-services__tile--image');
    expect(block).toContain("background-image: none");
  });
});

describe("homepage maklumat and greeting rows", () => {
  it("keeps the maklumat group above the greeting at every breakpoint", () => {
    const rules = [...sk127Block().matchAll(/\.home-pair\s*\{([^}]*)\}/g)];

    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) {
      expect(rule[1]).toContain("grid-template-columns: minmax(0, 1fr)");
      expect(rule[1]).not.toContain("grid-template-columns: 1fr 1fr");
    }
  });
});
