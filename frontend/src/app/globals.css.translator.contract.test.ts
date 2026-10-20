import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Public translation CSS contract.
 *
 * The feature ships its own rules at the end of `globals.css` (kept in a
 * separate file from the editor contract test so both can evolve without
 * touching the same list). The class list is derived from the sources
 * themselves — the visible control *and* the shared runtime in the shell — so
 * renaming a class without shipping a rule fails here instead of silently
 * rendering an unstyled control.
 *
 * What the rules must guarantee:
 *  - every rendered class has a rule;
 *  - the provider host stays rendered but invisible — `display: none` would
 *    rip the provider's `<select>` out of the layout the provider measured, so
 *    the class must use clip-based hiding instead;
 *  - the visible control keeps a 44px touch target, the site focus ring and a
 *    readable state in the dark and high-contrast schemes.
 */

const SOURCE_PATHS = [
  path.join(__dirname, "../components/public/language-translator.tsx"),
  path.join(__dirname, "../components/public/translation/public-translation.tsx"),
];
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

const sources = SOURCE_PATHS.map((sourcePath) => readFileSync(sourcePath, "utf8")).join("\n");
const css = readFileSync(GLOBALS_PATH, "utf8");
const rules = parseRules(css);

const classes = Array.from(
  new Set(Array.from(sources.matchAll(/\bpn-translator(?:__[a-z-]+)?\b/g), (match) => match[0])),
).sort();

const rulesFor = (cls: string): CssRule[] =>
  rules.filter((rule) => new RegExp(`\\.${cls}\\b`).test(rule.selector));

/** classList tokens are written as a string literal; keep only ours. */
describe("public translation CSS contract", () => {
  it("derives the feature classes from the component sources", () => {
    expect(classes).toEqual(["pn-translator", "pn-translator__provider", "pn-translator__select"]);
  });

  it("gives every feature class at least one rule", () => {
    for (const cls of classes) {
      expect(rulesFor(cls), `class ${cls} has no rule in globals.css`).not.toHaveLength(0);
    }
  });

  it("hides the provider host without removing it from the layout", () => {
    const provider = rulesFor("pn-translator__provider");
    expect(provider, "no .pn-translator__provider rule").not.toHaveLength(0);
    const body = provider.map((rule) => rule.body).join("\n");

    expect(body, "provider host must be off-layout but still rendered").toContain(
      "position: absolute",
    );
    expect(body).toContain("clip-path: inset(50%)");
    expect(
      /display:\s*none/.test(body),
      "display: none would remove the provider's control from the document",
    ).toBe(false);
    expect(
      /visibility:\s*hidden/.test(body),
      "visibility: hidden can stop the provider from driving its own control",
    ).toBe(false);
  });

  it("gives the language control a 44px touch target and the site focus ring", () => {
    const control = rulesFor("pn-translator__select");
    expect(
      control.some((rule) => /min-height:\s*44px/.test(rule.body)),
      "the language control needs a 44px minimum height",
    ).toBe(true);
    expect(
      control.some((rule) => /font:\s*inherit/.test(rule.body)),
      "the control must follow the card's typography instead of the browser default",
    ).toBe(true);
    expect(
      control.some((rule) => /width:\s*100%/.test(rule.body)),
      "the control must fill the card column",
    ).toBe(true);

    const focus = rules.filter(
      (rule) =>
        /\.pn-translator__select\b/.test(rule.selector) && rule.selector.includes(":focus-visible"),
    );
    expect(focus, "the language control needs a focus-visible rule").not.toHaveLength(0);
    expect(
      focus.every((rule) => rule.body.includes("var(--focus-ring)")),
      "focus ring must reuse the shared --focus-ring token",
    ).toBe(true);
  });

  it("keeps the control readable in the dark and high-contrast schemes", () => {
    for (const scheme of ["dark", "high"]) {
      const scoped = rules.filter(
        (rule) =>
          rule.selector.includes(`body[data-contrast="${scheme}"]`) &&
          rule.selector.includes(".pn-translator__select"),
      );
      expect(scoped, `no ${scheme} override for the language control`).not.toHaveLength(0);
    }
  });
});
