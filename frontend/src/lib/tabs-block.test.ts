import { describe, expect, it } from "vitest";

import { upgradeTabsBlocks } from "./tabs-block";

function markup(panels: Array<{ title: string; body?: string }>): string {
  const sections = panels
    .map(
      ({ title, body = "<p>x</p>" }) =>
        `<section class="wp-tabs__panel" data-title="${title}">${body}</section>`,
    )
    .join("");
  return `<div class="wp-tabs" data-tabs>${sections}</div>`;
}

function mount(content: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = content;
  document.body.append(root);
  return root;
}

function tabs(root: ParentNode): HTMLButtonElement[] {
  return Array.from(root.querySelectorAll<HTMLButtonElement>("[role='tab']"));
}

describe("upgradeTabsBlocks (spec-feature-editor-tabs-block REQ-004)", () => {
  it("builds a tablist from data-titles with the first tab active (AC-005)", () => {
    const root = mount(markup([{ title: "Judul A" }, { title: "Judul B" }]));

    upgradeTabsBlocks(root);

    const group = root.querySelector(".wp-tabs")!;
    const tablist = group.querySelector("[role='tablist']")!;
    expect(tablist).not.toBeNull();

    const tabsFound = tabs(root);
    expect(tabsFound.map((tab) => tab.textContent)).toEqual(["Judul A", "Judul B"]);
    expect(tabsFound[0].getAttribute("aria-selected")).toBe("true");
    expect(tabsFound[1].getAttribute("aria-selected")).toBe("false");
    expect(tabsFound[0].tabIndex).toBe(0);
    expect(tabsFound[1].tabIndex).toBe(-1);

    const panels = Array.from(group.querySelectorAll<HTMLElement>(".wp-tabs__panel"));
    expect(panels[0].hidden).toBe(false);
    expect(panels[1].hidden).toBe(true);

    // Panels carry tabpanel semantics and are linked to their tab.
    expect(panels[0].getAttribute("role")).toBe("tabpanel");
    expect(panels[0].getAttribute("aria-labelledby")).toBe(tabsFound[0].id);
    expect(tabsFound[0].getAttribute("aria-controls")).toBe(panels[0].id);
  });

  it("falls back to Tab {n} for empty titles without mutating data-title (DEC-2)", () => {
    const root = mount(markup([{ title: "" }, { title: "Ada" }]));

    upgradeTabsBlocks(root);

    expect(tabs(root).map((tab) => tab.textContent)).toEqual(["Tab 1", "Ada"]);
    const panels = root.querySelectorAll(".wp-tabs__panel");
    expect(panels[0].getAttribute("data-title")).toBe("");
  });

  it("switches panels on click and on ArrowLeft/ArrowRight/Home/End (AC-005)", () => {
    const root = mount(markup([{ title: "A" }, { title: "B" }, { title: "C" }]));
    upgradeTabsBlocks(root);

    const [a, b, c] = tabs(root);
    const panels = Array.from(root.querySelectorAll<HTMLElement>(".wp-tabs__panel"));

    b.click();
    expect(b.getAttribute("aria-selected")).toBe("true");
    expect(panels[1].hidden).toBe(false);
    expect(panels[0].hidden).toBe(true);

    a.focus();
    a.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(b.getAttribute("aria-selected")).toBe("true");

    c.focus();
    c.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
    expect(a.getAttribute("aria-selected")).toBe("true");

    a.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    expect(c.getAttribute("aria-selected")).toBe("true");

    c.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    expect(b.getAttribute("aria-selected")).toBe("true");
  });

  it("is idempotent and leaves documents without tabs untouched (AC-007)", () => {
    const plain = mount("<p>tanpa tabs</p>");
    const before = plain.innerHTML;
    upgradeTabsBlocks(plain);
    expect(plain.innerHTML).toBe(before);

    const root = mount(markup([{ title: "A" }, { title: "B" }]));
    upgradeTabsBlocks(root);
    const once = root.innerHTML;
    const tabCount = tabs(root).length;

    upgradeTabsBlocks(root);

    expect(root.innerHTML).toBe(once);
    expect(tabs(root)).toHaveLength(tabCount);
  });

  it("scopes two groups independently with unique ids (AC-008)", () => {
    const root = mount(
      markup([{ title: "A1" }, { title: "A2" }]) + markup([{ title: "B1" }, { title: "B2" }]),
    );

    upgradeTabsBlocks(root);

    const ids = tabs(root).map((tab) => tab.id);
    expect(new Set(ids).size).toBe(ids.length);
    const [first, , third] = tabs(root);
    third.click();
    const groups = root.querySelectorAll(".wp-tabs");
    const firstGroupTabs = tabs(groups[0]);
    expect(firstGroupTabs[0].getAttribute("aria-selected")).toBe("true");
    expect(first.getAttribute("aria-selected")).toBe("true");
  });

  it("exposes the structural contract the accordion CSS keys on (AC-006)", () => {
    const root = mount(markup([{ title: "A" }, { title: "B" }]));
    upgradeTabsBlocks(root);

    const group = root.querySelector(".wp-tabs")!;
    expect(group.classList.contains("wp-tabs--ready")).toBe(true);
    expect(group.querySelector(".wp-tabs__tablist")).not.toBeNull();
    // Only the active panel is visible; CSS collapses the stacked layout on
    // narrow viewports using the same `hidden` state.
    const panels = Array.from(group.querySelectorAll<HTMLElement>(".wp-tabs__panel"));
    expect(panels.filter((panel) => !panel.hidden)).toHaveLength(1);
  });
});