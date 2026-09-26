/**
 * Public tabs upgrade (spec spec-feature-editor-tabs-block REQ-004): turns a
 * stored panels-only `div.wp-tabs[data-tabs]` into an interactive, accessible
 * tab group. Same shape as `upgradeAttachmentBlocks` — DOM in, idempotent,
 * listeners bound in JS only (no inline handlers, no dependencies).
 *
 * The tablist, ids, ARIA state, and `hidden` toggling are all derived here
 * (DEC-2: none of it is stored). First tab is active by default.
 */

let groupSequence = 0;

const TITLE_FALLBACK = (index: number): string => `Tab ${index + 1}`;

function activate(
  tabs: HTMLButtonElement[],
  panels: HTMLElement[],
  index: number,
  focus: boolean,
): void {
  tabs.forEach((tab, tabIndex) => {
    const selected = tabIndex === index;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  panels.forEach((panel, panelIndex) => {
    panel.hidden = panelIndex !== index;
  });
  if (focus) tabs[index]?.focus();
}

export function upgradeTabsBlocks(root: ParentNode): void {
  const groups = Array.from(root.querySelectorAll<HTMLElement>("div.wp-tabs[data-tabs]:not([data-ready])"));

  for (const group of groups) {
    const panels = Array.from(
      group.querySelectorAll<HTMLElement>(":scope > section.wp-tabs__panel"),
    );
    if (panels.length === 0) continue;

    groupSequence += 1;
    const groupId = `wp-tabs-${groupSequence}`;

    const tablist = document.createElement("div");
    tablist.className = "wp-tabs__tablist";
    tablist.setAttribute("role", "tablist");
    tablist.setAttribute("aria-label", "Topik");

    const tabs: HTMLButtonElement[] = panels.map((panel, index) => {
      const title = panel.getAttribute("data-title") ?? "";

      panel.id = `${groupId}-panel-${index + 1}`;
      panel.setAttribute("role", "tabpanel");

      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "wp-tabs__tab";
      tab.setAttribute("role", "tab");
      tab.id = `${groupId}-tab-${index + 1}`;
      tab.setAttribute("aria-controls", panel.id);
      tab.textContent = title.trim() === "" ? TITLE_FALLBACK(index) : title;
      tab.addEventListener("click", () => activate(tabs, panels, index, false));

      panel.setAttribute("aria-labelledby", tab.id);
      return tab;
    });

    tablist.append(...tabs);
    group.prepend(tablist);

    tablist.addEventListener("keydown", (event: KeyboardEvent) => {
      const current = tabs.findIndex((tab) => tab === document.activeElement);
      const from = current === -1 ? tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true") : current;
      let target: number | null = null;
      switch (event.key) {
        case "ArrowRight":
          target = (from + 1) % tabs.length;
          break;
        case "ArrowLeft":
          target = (from - 1 + tabs.length) % tabs.length;
          break;
        case "Home":
          target = 0;
          break;
        case "End":
          target = tabs.length - 1;
          break;
        default:
          return;
      }
      event.preventDefault();
      activate(tabs, panels, target, true);
    });

    activate(tabs, panels, 0, false);
    group.dataset.ready = "1";
    group.classList.add("wp-tabs--ready");
  }
}