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
  position: number;
}

/** Selector/body pairs; nested at-rule bodies surface as individual rules. */
function parseRules(css: string): CssRule[] {
  return Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g)).map((match) => ({
    selector: match[1],
    body: match[2],
    position: match.index ?? -1,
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

describe("homepage topic CSS contract", () => {
  it("wraps unbroken text in topic cards without clipping it", () => {
    const card = rules.find((rule) => rule.selector.trim() === ".tabbed-module .list-card > div");
    expect(card?.body ?? "").toMatch(/overflow-wrap:\s*anywhere/);
  });

  it("gives the page count its own row and lets both buttons wrap on narrow phones", () => {
    const mobile = css.match(/@media \(max-width: 480px\) \{[\s\S]*?\n\}/g) ?? [];
    const phoneRules = mobile.flatMap(parseRules);
    const rule = (selector: string) =>
      phoneRules.find((r) => r.selector.trim() === selector)?.body ?? "";

    expect(rule(".home-topic-pagination")).toContain("flex-wrap: wrap");
    expect(rule(".home-topic-pagination__status")).toContain("flex-basis: 100%");
    expect(rule(".home-topic-pagination__status")).toContain("order: -1");
    expect(rule(".home-topic-pagination__button")).toContain("min-height: 44px");
  });
});

describe("phone overflow CSS contract", () => {
  // A selector can own several rules; every declaration must live in one of them.
  const bodies = (source: CssRule[], selector: string) =>
    source
      .filter((rule) => rule.selector.replace(/\/\*[\s\S]*?\*\//g, "").trim() === selector)
      .map((rule) => rule.body)
      .join("\n");
  const mediaBody = (query: string, selector: string) => {
    const blocks = css.match(new RegExp("@media \\(" + query + "\\) \\{[\\s\\S]*?\\n\\}", "g")) ?? [];
    return bodies(blocks.flatMap(parseRules), selector);
  };

  it("lets pasted text, code blocks and embeds wrap or scroll inside the reading column", () => {
    expect(bodies(rules, ".article-body")).toContain("overflow-wrap: anywhere");
    expect(bodies(rules, ".article-body pre")).toContain("overflow-x: auto");
    const embed = bodies(rules, ".article-body iframe");
    expect(embed).toContain("max-width: 100%");
    expect(embed).not.toContain("aspect-ratio: 16 / 9");
    expect(mediaBody("max-width: 768px", ".article-body .wp-attachment-card")).toContain("flex-direction: column");
    expect(bodies(rules, ".article-body .article-table-scroll")).toContain("overflow-x: auto");
    expect(mediaBody("max-width: 768px", ".article-body table")).not.toContain("display: block");
  });

  it("keeps screen titles breakable", () => {
    expect(bodies(rules, ".screen-intro")).toContain("overflow-wrap: anywhere");
  });

  it("wraps breadcrumb items instead of squeezing links beside long titles", () => {
    expect(bodies(rules, ".screen-intro__breadcrumb ol")).toContain("flex-wrap: wrap");
  });

  it("stacks the lelang listing columns on phones", () => {
    expect(mediaBody("max-width: 768px", ".listing-columns")).toContain("flex-direction: column");
    expect(mediaBody("max-width: 768px", ".listing-columns :is(.row-card, .list-card)")).toContain("flex-direction: column");
  });

  it("stretches stacked page columns so wide tables scroll inside their wrapper", () => {
    expect(mediaBody("max-width: 1024px", ".two-column-grid")).toContain("align-items: stretch");
    expect(bodies(rules, ".stats-table-wrapper")).toContain("overflow-x: auto");
  });

  it("wraps archive pagination on narrow phones", () => {
    expect(mediaBody("max-width: 480px", ".listing-pagination")).toContain("flex-wrap: wrap");
    expect(mediaBody("max-width: 480px", ".listing-pagination__info")).toContain("flex-basis: 100%");
    expect(mediaBody("max-width: 480px", ".listing-pagination__info")).toContain("order: -1");
    expect(mediaBody("max-width: 480px", ".listing-pagination__btn")).toContain("min-height: 44px");
  });
});

describe("homepage schedule party summary CSS contract", () => {
  const normalizeSelector = (selector: string): string =>
    selector.replace(/\/\*[\s\S]*?\*\//g, "").trim().replace(/\s*([+>~])\s*/g, " $1 ");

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
  const normalizeSelector = (selector: string): string =>
    selector.replace(/\/\*[\s\S]*?\*\//g, "").trim().replace(/\s*([+>~])\s*/g, " $1 ");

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
  const normalizeSelector = (selector: string): string =>
    selector.replace(/\/\*[\s\S]*?\*\//g, "").trim().replace(/\s*([+>~])\s*/g, " $1 ");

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

describe("submenu parent CSS contract", () => {
  const normalizeSelector = (selector: string): string =>
    selector.replace(/\/\*[\s\S]*?\*\//g, "").trim().replace(/\s+/g, " ")
      .replace(/\s*([+>~])\s*/g, " $1 ");
  const cssValue = (rule: CssRule | undefined, property: string): string | undefined =>
    rule?.body.match(new RegExp(`(?:^|\\n)\\s*${property}:\\s*([^;]+);`))?.[1];
  const toggleRule = rules.find(
    (rule) => normalizeSelector(rule.selector) === ".nav-subgroup__toggle",
  );
  const desktopLinkRule = rules.find(
    (rule) => normalizeSelector(rule.selector) === ".nav-dropdown .nav-link",
  );
  const baseLinkRule = rules.find(
    (rule) => normalizeSelector(rule.selector) === ".nav-link",
  );
  const drawerToggleRules = rules.filter(
    (rule) => normalizeSelector(rule.selector) === ".site-header__mobile-menu .nav-dropdown .nav-subgroup__toggle",
  );
  const drawerParentRules = rules.filter(
    (rule) => normalizeSelector(rule.selector) === ".site-header__mobile-menu .nav-toggle-full",
  );
  const drawerLinkRules = rules.filter(
    (rule) => normalizeSelector(rule.selector) === ".site-header__mobile-menu .nav-link",
  );
  const drawerBaseLinkRule = rules.find(
    (rule) => normalizeSelector(rule.selector) === ".site-header__mobile-menu .nav-link",
  );
  const drawerTopLevelWrappingRule = rules.find(
    (rule) => normalizeSelector(rule.selector)
      === ".site-header__mobile-menu .nav-link, .site-header__mobile-menu .nav-toggle-full",
  );
  const mobileLinkRule = rules.find(
    (rule) => normalizeSelector(rule.selector) === ".site-header__mobile-menu .nav-dropdown .nav-link",
  );
  const submenuWrappingRule = rules.find(
    (rule) => normalizeSelector(rule.selector)
      === ".nav-dropdown .nav-link, .nav-dropdown .nav-subgroup__toggle",
  );
  const narrowDrawerLinkRule = rules.find(
    (rule) => normalizeSelector(rule.selector) === ".site-header__mobile-menu .nav-link"
      && cssValue(rule, "color") !== undefined,
  );
  const accentRule = rules.find((rule) => {
    const selector = normalizeSelector(rule.selector);
    return selector.includes(".nav-subgroup__toggle:hover")
      && selector.includes(".nav-subgroup__toggle:focus-visible")
      && selector.includes(".nav-subgroup__toggle--active");
  });
  const narrowAccentRule = rules.find((rule) => {
    const selector = normalizeSelector(rule.selector);
    return selector.includes(".site-header__mobile-menu .nav-dropdown .nav-subgroup__toggle:hover")
      && selector.includes(".site-header__mobile-menu .nav-dropdown .nav-subgroup__toggle:focus-visible")
      && selector.includes(".site-header__mobile-menu .nav-dropdown .nav-subgroup__toggle--active");
  });

  function enclosingAtRulesAt(source: string, position: number): string[] {
    const stack: (string | null)[] = [];
    let segmentStart = 0;
    let quote: string | null = null;

    for (let index = 0; index < position; index += 1) {
      const character = source[index];
      if (quote !== null) {
        if (character === "\\") {
          index += 1;
        } else if (character === quote) {
          quote = null;
        }
        continue;
      }
      if (source.startsWith("/*", index)) {
        const commentEnd = source.indexOf("*/", index + 2);
        index = commentEnd === -1 ? position : commentEnd + 1;
        continue;
      }
      if (character === "\"" || character === "'") {
        quote = character;
      } else if (character === "{") {
        const prelude = source
          .slice(segmentStart, index)
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .trim();
        stack.push(prelude.startsWith("@") ? prelude : null);
        segmentStart = index + 1;
      } else if (character === "}") {
        stack.pop();
        segmentStart = index + 1;
      }
    }

    return stack.filter((atRule): atRule is string => atRule !== null);
  }

  it("keeps parent labels in normal case with the regular menu typography", () => {
    expect(toggleRule, "submenu parent needs a base rule").toBeDefined();
    expect(desktopLinkRule, "submenu leaf needs a desktop rule").toBeDefined();
    expect(baseLinkRule, "ordinary links need a base rule").toBeDefined();
    expect(rules.filter((rule) => normalizeSelector(rule.selector) === ".nav-subgroup__toggle")).toHaveLength(1);
    expect(cssValue(toggleRule, "font-size")).toBe(cssValue(desktopLinkRule, "font-size"));
    expect(cssValue(toggleRule, "font-weight")).toBe(cssValue(baseLinkRule, "font-weight"));
    expect(cssValue(toggleRule, "color")).toBe(cssValue(baseLinkRule, "color"));
    expect(toggleRule?.body).toContain("letter-spacing: normal");
    expect(toggleRule?.body).toContain("text-transform: none");
    expect(cssValue(toggleRule, "background")).toBe("transparent");
  });

  it("matches nested menu item size in both drawer breakpoint ranges", () => {
    expect(drawerToggleRules, "drawer submenu parent needs base and narrow-screen rules").toHaveLength(2);
    expect(drawerBaseLinkRule, "drawer links need a base rule").toBeDefined();
    expect(mobileLinkRule, "narrow-screen nested links need a rule").toBeDefined();
    expect(enclosingAtRulesAt(css, drawerToggleRules[0].position)).toEqual([]);
    expect(enclosingAtRulesAt(css, drawerToggleRules[1].position)).toContain("@media (max-width: 768px)");
    expect(cssValue(drawerToggleRules[0], "font-size")).toBe(cssValue(drawerBaseLinkRule, "font-size"));
    expect(cssValue(drawerToggleRules[1], "font-size")).toBe(cssValue(mobileLinkRule, "font-size"));
    expect(cssValue(drawerToggleRules[1], "color")).toBe(cssValue(narrowDrawerLinkRule, "color"));
  });

  it("keeps top-level parent and leaf row geometry in sync across drawer breakpoints", () => {
    expect(drawerParentRules, "drawer parent toggle needs base and narrow-screen rules").toHaveLength(2);
    expect(drawerLinkRules, "drawer leaf link needs base and narrow-screen rules").toHaveLength(2);
    expect(enclosingAtRulesAt(css, drawerParentRules[0].position)).toEqual([]);
    expect(enclosingAtRulesAt(css, drawerParentRules[1].position)).toContain("@media (max-width: 768px)");

    for (const index of [0, 1]) {
      expect(cssValue(drawerParentRules[index], "min-height")).toBe(cssValue(drawerLinkRules[index], "min-height"));
      expect(cssValue(drawerParentRules[index], "padding")).toBe(cssValue(drawerLinkRules[index], "padding"));
      expect(cssValue(drawerParentRules[index], "font-size")).toBe(cssValue(drawerLinkRules[index], "font-size"));
    }
  });

  it("uses the accent treatment only for hover, focus, and active states", () => {
    expect(accentRule, "submenu parent accent states need a rule").toBeDefined();
    expect(accentRule?.body).toContain("background: rgba(252, 163, 17, 0.12)");
    expect(accentRule?.body).toContain("color: #fca311");
    expect(narrowAccentRule, "narrow drawer accent states need to override its default color").toBeDefined();
    expect(narrowAccentRule?.body).toContain("background: rgba(252, 163, 17, 0.12)");
    expect(narrowAccentRule?.body).toContain("color: #fca311");
    expect(rules.some((rule) =>
      normalizeSelector(rule.selector) === ".nav-subgroup__toggle:focus-visible"
      && rule.body.includes("outline: 2px solid #fca311"),
    )).toBe(true);
  });

  it("wraps long labels inside submenu links and nested disclosure controls", () => {
    if (!submenuWrappingRule) throw new Error("submenu links and nested controls need a wrapping rule");
    expect(submenuWrappingRule.body).toContain("white-space: normal");
    expect(submenuWrappingRule.body).toContain("overflow-wrap: anywhere");

    const ruleIndex = rules.indexOf(submenuWrappingRule);
    const rulePosition = submenuWrappingRule.position;
    const laterNoWrapRules = rules.slice(ruleIndex + 1).filter(
      (rule) => (
        normalizeSelector(rule.selector).includes(".nav-dropdown .nav-link")
        || normalizeSelector(rule.selector).includes(".nav-dropdown .nav-subgroup__toggle")
      ) && rule.body.includes("white-space: nowrap"),
    );

    expect(rulePosition).toBeGreaterThan(-1);
    expect(enclosingAtRulesAt(css, rulePosition)).toEqual([]);
    expect(laterNoWrapRules, "later submenu rules must not restore nowrap").toHaveLength(0);
  });

  it("wraps long top-level labels in the mobile drawer", () => {
    if (!drawerTopLevelWrappingRule) throw new Error("mobile drawer links and toggles need wrapping");
    expect(drawerTopLevelWrappingRule.body).toContain("white-space: normal");
    expect(drawerTopLevelWrappingRule.body).toContain("overflow-wrap: anywhere");
    expect(drawerParentRules[0]?.body).toContain("text-align: left");

    const ruleIndex = rules.indexOf(drawerTopLevelWrappingRule);
    const rulePosition = drawerTopLevelWrappingRule.position;
    const laterNoWrapRules = rules.slice(ruleIndex + 1).filter(
      (rule) => normalizeSelector(rule.selector).includes(".site-header__mobile-menu")
        && (normalizeSelector(rule.selector).includes(".nav-link")
          || normalizeSelector(rule.selector).includes(".nav-toggle-full"))
        && rule.body.includes("white-space: nowrap"),
    );

    expect(rulePosition).toBeGreaterThan(-1);
    expect(enclosingAtRulesAt(css, rulePosition)).toEqual([]);
    expect(laterNoWrapRules, "later drawer rules must not restore nowrap").toHaveLength(0);
  });

  it("keeps the drawer scrollable when wrapped items exceed the viewport", () => {
    const baseDrawerRule = rules.find((rule) =>
      normalizeSelector(rule.selector) === ".site-header__mobile-menu"
      && enclosingAtRulesAt(css, rule.position).length === 0,
    );

    if (!baseDrawerRule) throw new Error("mobile drawer needs a base rule");
    expect(baseDrawerRule.body).toContain("max-height: min(70dvh, 620px)");
    expect(baseDrawerRule.body).toContain("overflow-y: auto");
    expect(baseDrawerRule.body).toContain("overflow-x: hidden");
    expect(baseDrawerRule.body).toContain("overscroll-behavior: contain");

    const baseRuleIndex = rules.indexOf(baseDrawerRule);
    const laterScrollOverrides = rules.slice(baseRuleIndex + 1).filter(
      (rule) => normalizeSelector(rule.selector).includes(".site-header__mobile-menu")
        && /(?:max-height|overflow(?:-[xy])?|overscroll-behavior)\s*:/.test(rule.body),
    );
    expect(laterScrollOverrides, "later drawer rules must not undo scroll containment").toHaveLength(0);
  });
});

describe("WP gallery CSS contract", () => {
  const normalizeSelector = (selector: string): string =>
    selector.replace(/\/\*[\s\S]*?\*\//g, "").trim().replace(/\s+/g, " ")
      .replace(/\s*([+>~])\s*/g, " $1 ");
  const galleryBaseRule = rules.find(
    (rule) => normalizeSelector(rule.selector)
      === ".article-body figure.wp-block-gallery, .wp-editor-canvas figure.wp-block-gallery",
  );
  const galleryImageRule = rules.find(
    (rule) => normalizeSelector(rule.selector)
      === ".article-body figure.wp-block-gallery > img, .wp-editor-canvas figure.wp-block-gallery > img",
  );
  const galleryItemRule = rules.find(
    (rule) => normalizeSelector(rule.selector)
      === ".article-body figure.wp-block-gallery > figure.wp-block-image, .wp-editor-canvas figure.wp-block-gallery > figure.wp-block-image",
  );
  const wrappedGalleryImageRule = rules.find(
    (rule) => normalizeSelector(rule.selector)
      === ".article-body figure.wp-block-gallery > figure.wp-block-image > img, .wp-editor-canvas figure.wp-block-gallery > figure.wp-block-image > img",
  );
  const galleryCaptionRule = rules.find(
    (rule) => normalizeSelector(rule.selector)
      === ".article-body figure.wp-block-gallery > figcaption, .wp-editor-canvas figure.wp-block-gallery > figcaption",
  );
  const columnRules = [1, 2, 3, 4, 5, 6, 7, 8].map((columns) =>
    rules.find(
      (rule) => normalizeSelector(rule.selector)
        === `.article-body figure.wp-block-gallery.columns-${columns}, .wp-editor-canvas figure.wp-block-gallery.columns-${columns}`,
    ),
  );

  it("lays out galleries as grids in the editor and published content", () => {
    expect(galleryBaseRule, "gallery wrapper needs a shared editor/article rule").toBeDefined();
    expect(galleryBaseRule?.body).toContain("display: grid");
    expect(galleryBaseRule?.body).toContain("gap:");
    expect(galleryImageRule, "gallery images need a shared layout rule").toBeDefined();
    expect(galleryImageRule?.body).toContain("width: 100%");
    expect(galleryItemRule, "legacy WordPress image wrappers need to fill gallery tracks").toBeDefined();
    expect(galleryItemRule?.body).toContain("margin: 0");
    expect(galleryItemRule?.body).toContain("max-width: none");
    expect(wrappedGalleryImageRule, "images inside legacy wrappers need to fill their tracks").toBeDefined();
    expect(wrappedGalleryImageRule?.body).toContain("width: 100%");
    expect(galleryCaptionRule, "gallery captions need to span the grid").toBeDefined();
    expect(galleryCaptionRule?.body).toContain("grid-column: 1 / -1");
    for (const rule of columnRules) {
      expect(rule, "gallery columns 1 through 8 need explicit grid tracks").toBeDefined();
      expect(rule?.body).toContain("grid-template-columns:");
    }
  });
});

describe("homepage chairman greeting CSS contract", () => {
  const normalizeSelector = (selector: string): string =>
    selector.replace(/\/\*[\s\S]*?\*\//g, "").trim().replace(/\s+/g, " ")
      .replace(/\s*([+>~])\s*/g, " $1 ");

  // The homepage greeting excerpt is a short teaser inside the card's own text
  // column, not long-form prose, so it must fill that column edge to edge. The
  // card footer row (CTA + signature block) already spans the column, so a
  // `ch` measure cap on the paragraph left a visible gap between the last line
  // of text and the card edge. Long-form ketua prose keeps its cap.
  const greetingCardRules = rules.filter((rule) =>
    normalizeSelector(rule.selector).includes(".ketua-greeting-card"),
  );
  const excerptRules = greetingCardRules.filter((rule) =>
    normalizeSelector(rule.selector).includes(".ketua-greeting-card__content p"),
  );

  it("lets the greeting excerpt span the full text column", () => {
    const baseRule = excerptRules.find(
      (rule) => normalizeSelector(rule.selector) === ".ketua-greeting-card__content p",
    );
    expect(baseRule, "no .ketua-greeting-card__content p rule in globals.css").toBeDefined();
    expect(
      baseRule?.body,
      "the homepage greeting excerpt must declare max-width: none so it fills the text column",
    ).toContain("max-width: none");
  });

  it("never caps the greeting excerpt with a length measure", () => {
    for (const rule of excerptRules) {
      expect(
        rule.body,
        `rule ${normalizeSelector(rule.selector)} reintroduces a measure cap`,
      ).not.toMatch(/max-width:\s*[\d.]+(?:ch|rem|em|px|vw)\b/);
    }
  });

  it("keeps the reading measure on the ketua prose page", () => {
    const proseRule = rules.find(
      (rule) =>
        normalizeSelector(rule.selector)
        === ".ketua-page__profile-copy p:not(.ketua-page__eyebrow)",
    );
    expect(proseRule, "the ketua page prose rule must stay").toBeDefined();
    expect(
      proseRule?.body,
      "long-form ketua prose keeps its 62ch reading measure (DESIGN.md)",
    ).toMatch(/max-width:\s*62ch/);
  });

  it("keeps the portrait and text columns of the greeting card", () => {
    const cardRule = greetingCardRules.find(
      (rule) => normalizeSelector(rule.selector) === ".ketua-greeting-card",
    );
    expect(cardRule?.body, "greeting card needs a portrait + text grid").toContain(
      "grid-template-columns:",
    );
    const contentRule = greetingCardRules.find(
      (rule) => normalizeSelector(rule.selector) === ".ketua-greeting-card__content",
    );
    expect(
      contentRule?.body,
      "the text column must stay shrinkable (min-width: 0) so it cannot overflow",
    ).toContain("min-width: 0");
  });
});

describe("desktop nav disclosure CSS contract", () => {
  const normalizeSelector = (selector: string): string =>
    selector.replace(/\/\*[\s\S]*?\*\//g, "").trim().replace(/\s+/g, " ")
      .replace(/\s*([+>~])\s*/g, " $1 ");

  it("reveals the dropdown only through the state class, never through :hover", () => {
    const revealRules = rules.filter((rule) =>
      normalizeSelector(rule.selector)
        .split(",")
        .some((selector) => selector.trim().endsWith(".nav-dropdown")),
    );

    // Visibility has one owner: `.nav-item--open`, the same state
    // aria-expanded reports. A `:hover` reveal made the panel visible while
    // aria-expanded said collapsed and kept it visible after Escape.
    expect(revealRules.length).toBeGreaterThan(0);
    for (const rule of revealRules) {
      expect(normalizeSelector(rule.selector)).not.toContain(":hover");
      expect(normalizeSelector(rule.selector)).not.toContain(":focus-within");
    }
  });
});
