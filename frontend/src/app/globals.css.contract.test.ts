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
