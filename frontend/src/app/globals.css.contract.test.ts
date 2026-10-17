import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Editor NodeView CSS contract (spec spec-feature-editor-tabs-block,
 * plan-bugfix-tabs-block-not-rendering v1.1 REQ-104): every class the tabs
 * NodeView renders must ship an editor-scoped rule so the panel is visible and
 * operable. The class list is derived from the NodeView source itself, so a
 * class rename without a matching rule fails here.
 */

const NODE_VIEW_PATH = path.join(
  __dirname,
  "../components/cms/wp-editor/wp-tabs-node-view.tsx",
);
const GLOBALS_PATH = path.join(__dirname, "globals.css");

interface CssRule {
  selector: string;
  body: string;
}

/** Selector/body pairs; nested at-rule bodies surface as individual rules. */
function parseRules(css: string): CssRule[] {
  return Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g)).map((match) => ({
    selector: match[1],
    body: match[2],
  }));
}

const nodeView = readFileSync(NODE_VIEW_PATH, "utf8");
const css = readFileSync(GLOBALS_PATH, "utf8");
const rules = parseRules(css);
const classes = Array.from(
  new Set(Array.from(nodeView.matchAll(/wp-tabs__[a-z-]+/g), (match) => match[0])),
).sort();

describe("editor NodeView CSS contract (v1.1 REQ-104)", () => {
  it("derives the five NodeView classes from the NodeView source", () => {
    expect(classes).toEqual([
      "wp-tabs__panel-content",
      "wp-tabs__panel-host",
      "wp-tabs__panel-tools",
      "wp-tabs__title-input",
      "wp-tabs__tool",
    ]);
  });

  it("gives every NodeView class an editor-scoped rule", () => {
    for (const cls of classes) {
      const own = rules.filter((rule) => new RegExp(`\\.${cls}\\b`).test(rule.selector));
      expect(own, `class ${cls} has no rule in globals.css`).not.toHaveLength(0);
      for (const rule of own) {
        expect(
          rule.selector,
          `rule for ${cls} must be scoped under .wp-editor-canvas`,
        ).toContain(".wp-editor-canvas");
      }
    }
  });

  it("gives the panel content a min-height and a placeholder affordance", () => {
    const content = rules.filter((rule) => /\.wp-tabs__panel-content\b/.test(rule.selector));
    expect(
      content.some((rule) => rule.body.includes("min-height")),
      "panel content needs a min-height so a blank panel is clickable",
    ).toBe(true);
    expect(
      content.some((rule) => rule.selector.includes("::before") && rule.body.includes("content:")),
      "panel content needs a ::before placeholder affordance",
    ).toBe(true);
  });
});

describe("profile card table CSS contract", () => {
  // Profile pages build staff cards as a 2-column table whose first cell
  // holds a styled photo. table-layout: auto + the shrink-to-fit
  // wp-table--center variant let every card size itself from its own bio
  // text, so card widths drifted (935-1168px on profil-kepaniteraan).
  // The published rule pins the geometry: fixed layout, full width, and a
  // stable first column.
  //
  // parseRules captures everything after the previous closing brace — a
  // leading comment or newline in a multi-line selector is included — so
  // normalize before matching.
  const normalize = (selector: string): string => selector.replace(/\/\*[\s\S]*?\*\//g, "").trim();
  const cardTableRules = rules.filter(
    (rule) =>
      rule.selector.includes('img[data-aspect-ratio]') &&
      normalize(rule.selector).startsWith(".article-body"),
  );
  const cardCellRules = rules.filter(
    (rule) =>
      rule.selector.includes('img[data-aspect-ratio]') &&
      rule.selector.includes("> *:first-child") &&
      normalize(rule.selector).startsWith(".article-body"),
  );
  const canvasCardTableRules = rules.filter(
    (rule) =>
      rule.selector.includes('img[data-aspect-ratio]') &&
      normalize(rule.selector).startsWith(".wp-editor-canvas"),
  );

  it("pins the profile card table to fixed layout at full width", () => {
    expect(cardTableRules, "no .article-body profile card table rule").not.toHaveLength(0);
    expect(
      cardTableRules.some(
        (rule) => rule.body.includes("table-layout: fixed") && rule.body.includes("width: 100%"),
      ),
      "profile card tables need table-layout: fixed + width: 100%",
    ).toBe(true);
  });

  it("gives the photo column a stable width", () => {
    expect(cardCellRules, "no .article-body profile card cell rule").not.toHaveLength(0);
    expect(
      cardCellRules.some((rule) => /width:\s*\d+px\b/.test(rule.body)),
      "photo column needs a fixed px width (min() is ignored in fixed-layout column sizing)",
    ).toBe(true);
  });

  it("stacks profile cards below 900px so the nested bio table never overflows", () => {
    const stack = css.match(/@media \(max-width: 899px\) \{[\s\S]*?\n\}/)?.[0] ?? "";
    expect(stack, "profile cards need a stacking breakpoint below 900px").toContain("display: block");
    expect(stack, "the stacking rule must target the photo-first card table").toContain(
      "img[data-aspect-ratio]",
    );
  });

  it("lets the nested bio table fill its cell and wrap", () => {
    expect(
      css,
      "nested tables inside profile cards need width: 100% (min-content overflow otherwise)",
    ).toMatch(/img\[data-aspect-ratio\]\)\s*\)\s+table \{\s+width: 100%;/);
  });

  it("keeps the editor canvas in parity with the published geometry", () => {
    expect(
      canvasCardTableRules.some(
        (rule) => rule.body.includes("table-layout: fixed") && rule.body.includes("width: 100%"),
      ),
      "wp-editor-canvas needs the same fixed/full-width rule",
    ).toBe(true);
  });
});

describe("home maklumat widget CSS contract", () => {
  // Home sections stack in a column at <=1024px. With align-items: flex-start
  // the content column sized to its max-content width (4410px at 390px) and
  // the whole page scrolled sideways. The home container must stretch.
  it("stretches the home two-column container in the stacked layout", () => {
    const stacked = css.match(/@media \(max-width: 1024px\) \{[\s\S]*?\n\}/g) ?? [];
    expect(
      stacked.some((block) => /\.two-column-grid--home\s*\{[^}]*align-items:\s*stretch/.test(block)),
      "home two-column container needs align-items: stretch at <=1024px",
    ).toBe(true);
  });

  // Mobile and tablet maklumat cards: horizontal layout with a compact square
  // thumbnail centered against the text block. The source posters are square
  // (1080x1080), so the frame stays 1:1; f01b1a82 left it top-aligned, which
  // read as off-center with a void under it. The desktop 4:3 box is unchanged.
  it("gives maklumat cards a compact thumbnail layout at <=1024px", () => {
    const stacked = css.match(/@media \(max-width: 1024px\) \{[\s\S]*?\n\}/g) ?? [];
    const cardBlocks = stacked.filter((block) => block.includes(".maklumat-card__image"));
    expect(cardBlocks, "no <=1024px maklumat card rule").not.toHaveLength(0);
    expect(
      cardBlocks.some((block) => /\.maklumat-card__image\s*\{[^}]*aspect-ratio:\s*1\s*\/\s*1/.test(block)),
      "maklumat thumbnail must stay square (source posters are 1080x1080)",
    ).toBe(true);
    expect(
      cardBlocks.some((block) => /\.maklumat-card__image\s*\{[^}]*align-self:\s*center/.test(block)),
      "maklumat thumbnail must center vertically against the text block",
    ).toBe(true);
    expect(
      cardBlocks.some((block) => /\.maklumat-card\s*\{[^}]*grid-template-columns:\s*\d+px/.test(block)),
      "maklumat card must lay out thumbnail and text side by side",
    ).toBe(true);
  });
});

describe("homepage schedule party summary CSS contract", () => {
  const normalizeSelector = (selector: string): string => selector.replace(/\/\*[\s\S]*?\*\//g, "").trim();

  it("preserves party line breaks and allows long names to wrap", () => {
    const partyRules = rules.filter((rule) =>
      normalizeSelector(rule.selector).includes(".schedule-card__parties"),
    );
    const partyRule = partyRules.find(
      (rule) => normalizeSelector(rule.selector) === ".schedule-card__parties",
    );

    expect(partyRule, "schedule party summary needs its own CSS rule").toBeDefined();
    expect(partyRule?.body).toContain("white-space: pre-line");
    expect(partyRule?.body).toContain("overflow-wrap: anywhere");
    expect(partyRule?.body).not.toContain("overflow: hidden");
    expect(partyRule?.body).not.toContain("white-space: nowrap");
    expect(partyRule?.body).not.toContain("text-overflow: ellipsis");
  });

  it("right-aligns the date content with the time and courtroom", () => {
    const dateRule = rules.find(
      (rule) => normalizeSelector(rule.selector) === ".schedule-card__date",
    );

    expect(dateRule?.body).toContain("justify-content: flex-end");
  });

  it("left-aligns the date content with mobile metadata", () => {
    const mobile = css.match(/@media \(max-width: 640px\) \{[\s\S]*?\n\}/g) ?? [];

    expect(
      mobile.some((block) =>
        /\.schedule-card__date\s*\{[^}]*justify-content:\s*flex-start/.test(block),
      ),
    ).toBe(true);
  });
});

describe("homepage case statistic tab CSS contract", () => {
  const normalizeSelector = (selector: string): string => selector.replace(/\/\*[\s\S]*?\*\//g, "").trim();

  it("limits the accent hover background to inactive tabs", () => {
    const hoverRules = rules.filter((rule) =>
      normalizeSelector(rule.selector).includes(".stat-section__tab:hover"),
    );

    expect(hoverRules).toHaveLength(1);
    expect(normalizeSelector(hoverRules[0].selector)).toBe(
      ".stat-section__tab:hover:not(.stat-section__tab--active)",
    );
  });
});

describe("schedule detail metadata CSS contract", () => {
  const normalizeSelector = (selector: string): string => selector.replace(/\/\*[\s\S]*?\*\//g, "").trim();

  it("stacks dialog metadata rows and removes inline separators", () => {
    const dialogRule = rules.find(
      (rule) => normalizeSelector(rule.selector) === ".meta-list--dialog",
    );
    const separatorRule = rules.find(
      (rule) => normalizeSelector(rule.selector) === ".meta-list--dialog div + div::before",
    );

    expect(dialogRule?.body).toContain("flex-direction: column");
    expect(dialogRule?.body).toContain("align-items: flex-start");
    expect(separatorRule?.body).toContain("content: none");
  });
});
