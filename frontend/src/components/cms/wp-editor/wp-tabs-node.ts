import {
  Extension,
  Node,
  mergeAttributes,
  type CommandProps,
} from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";

/**
 * Tabs block (spec spec-feature-editor-tabs-block): stored markup is
 * panels-only (DEC-2) — `div.wp-tabs[data-tabs]` wrapping
 * `section.wp-tabs__panel[data-title]` nodes. The button row, ids, ARIA
 * state, and visibility are never stored: the editor NodeView and the public
 * `upgradeTabsBlocks()` script derive them at view time.
 */

const MIN_PANELS = 1;
const MAX_PANELS = 8;

type PanelChild = { node: { attrs: Record<string, unknown>; nodeSize: number }; pos: number };

/** Start positions of each child of the wrapper located at `groupPos`. */
function childSpans(doc: CommandProps["state"]["doc"], groupPos: number): PanelChild[] {
  const group = doc.nodeAt(groupPos);
  if (!group) return [];

  const spans: PanelChild[] = [];
  let cursor = groupPos + 1;
  group.forEach((child) => {
    spans.push({ node: child, pos: cursor });
    cursor += child.nodeSize;
  });
  return spans;
}

function isTabsNode(
  node: unknown,
): node is { type: { name: string }; nodeSize: number; childCount: number } {
  return (
    typeof node === "object" &&
    node !== null &&
    (node as { type?: { name?: string } }).type?.name === "wpTabs"
  );
}

/** Minimal ProseMirror node shape needed for the blank-panel checks. */
type PmNodeLike = {
  childCount: number;
  child(index: number): PmNodeLike;
  type: { name: string };
  text?: string;
};

/** True when a panel's inline content holds nothing worth storing. */
function isBlankInline(node: PmNodeLike): boolean {
  for (let index = 0; index < node.childCount; index += 1) {
    const child = node.child(index);
    if (child.type.name === "hardBreak") continue;
    if (child.type.name === "text" && (child.text ?? "").trim() === "") continue;
    return false;
  }
  return true;
}

/**
 * True when every child is an empty/hardBreak-only paragraph (or the panel has
 * no children at all). Such a panel serializes with a `<p><br /></p>`
 * placeholder: `AutoFormat.RemoveEmpty` in the post-content purifier erases
 * truly empty elements, which deleted freshly inserted tabs blocks outright
 * (plan-bugfix-tabs-block-not-rendering v1.1 REQ-101).
 */
function isBlankPanel(node: PmNodeLike): boolean {
  for (let index = 0; index < node.childCount; index += 1) {
    const child = node.child(index);
    if (child.type.name !== "paragraph" || !isBlankInline(child)) return false;
  }
  return true;
}

/** DOM twin of isBlankInline: a <p> holding only <br> runs or whitespace. */
function isBreakOnlyParagraph(paragraph: Element): boolean {
  let breaks = 0;
  for (const child of Array.from(paragraph.childNodes)) {
    if (child.nodeName === "BR") {
      breaks += 1;
      continue;
    }
    if (child.nodeName === "#text" && (child.textContent ?? "").trim() === "") continue;
    return false;
  }
  return breaks > 0;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    wpTabs: {
      /** Insert a fresh tabs group (two default panels) at the end of the document. */
      insertTabsBlock: () => ReturnType;
      /** Append a "Tab N" panel; false when the group already has 8 panels. */
      addTabPanel: (groupPos: number) => ReturnType;
      /** Remove panel at `panelIndex`; false when it is the last one. */
      removeTabPanel: (groupPos: number, panelIndex: number) => ReturnType;
      /** Move a panel by -1 (up) / +1 (down); false when out of bounds. */
      moveTabPanel: (groupPos: number, panelIndex: number, direction: -1 | 1) => ReturnType;
      /** Update the stored data-title of a panel. */
      setTabTitle: (groupPos: number, panelIndex: number, title: string) => ReturnType;
    };
  }
}

export const WpTabs = Node.create({
  name: "wpTabs",
  group: "block",
  content: "wpTabPanel+",
  defining: true,

  parseHTML() {
    return [{ tag: "div.wp-tabs" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes({ class: "wp-tabs", "data-tabs": "" }, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      insertTabsBlock:
        () =>
        ({ state, dispatch, tr }: CommandProps) => {
          const panel = (title: string) =>
            state.schema.nodes.wpTabPanel.create({ title }, state.schema.nodes.paragraph.create());
          const group = state.schema.nodes.wpTabs.create({}, [panel("Tab 1"), panel("Tab 2")]);
          if (dispatch) dispatch(tr.insert(state.doc.content.size, group));
          return true;
        },
      addTabPanel:
        (groupPos: number) =>
        ({ state, dispatch, tr }: CommandProps) => {
          const group = state.doc.nodeAt(groupPos);
          if (!isTabsNode(group) || group.childCount >= MAX_PANELS) return false;
          const panel = state.schema.nodes.wpTabPanel.create(
            { title: `Tab ${group.childCount + 1}` },
            state.schema.nodes.paragraph.create(),
          );
          if (dispatch) dispatch(tr.insert(groupPos + group.nodeSize - 1, panel));
          return true;
        },
      removeTabPanel:
        (groupPos: number, panelIndex: number) =>
        ({ state, dispatch, tr }: CommandProps) => {
          const group = state.doc.nodeAt(groupPos);
          if (!isTabsNode(group) || group.childCount <= MIN_PANELS) return false;
          if (panelIndex < 0 || panelIndex >= group.childCount) return false;
          const span = childSpans(state.doc, groupPos)[panelIndex];
          if (dispatch) dispatch(tr.delete(span.pos, span.pos + span.node.nodeSize));
          return true;
        },
      moveTabPanel:
        (groupPos: number, panelIndex: number, direction: -1 | 1) =>
        ({ state, dispatch, tr }: CommandProps) => {
          const group = state.doc.nodeAt(groupPos);
          if (!isTabsNode(group)) return false;
          const target = panelIndex + direction;
          if (panelIndex < 0 || panelIndex >= group.childCount) return false;
          if (target < 0 || target >= group.childCount || target === panelIndex) return false;
          const children = Array.from(group.content.content);
          const [moved] = children.splice(panelIndex, 1);
          children.splice(target, 0, moved);
          const start = groupPos + 1;
          const end = groupPos + group.nodeSize - 1;
          if (dispatch) dispatch(tr.replaceWith(start, end, children));
          return true;
        },
      setTabTitle:
        (groupPos: number, panelIndex: number, title: string) =>
        ({ state, dispatch, tr }: CommandProps) => {
          const group = state.doc.nodeAt(groupPos);
          if (!isTabsNode(group)) return false;
          if (panelIndex < 0 || panelIndex >= group.childCount) return false;
          const span = childSpans(state.doc, groupPos)[panelIndex];
          if (dispatch) {
            dispatch(
              tr.setNodeMarkup(span.pos, undefined, {
                ...span.node.attrs,
                title,
              }),
            );
          }
          return true;
        },
    };
  },
});

export const WpTabPanel = Node.create({
  name: "wpTabPanel",
  group: "block",
  // block* (not block+): a freshly inserted panel starts with one empty
  // paragraph seeded by the panel factories (insert path mirrors the parse
  // path). Panel counts are guarded on the wrapper (MIN_PANELS /
  // WpTabsInvariants clamp), not on the panel itself.
  content: "block*",
  defining: true,

  addAttributes() {
    return {
      title: {
        default: "",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-title") ?? "",
        renderHTML: (attributes: { title?: string }) =>
          attributes.title ? { "data-title": attributes.title } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "section.wp-tabs__panel" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const attrs = mergeAttributes({ class: "wp-tabs__panel" }, HTMLAttributes);
    // A blank panel cannot serialize as empty markup: the post-content purifier
    // (AutoFormat.RemoveEmpty) erases empty elements and with them the whole
    // freshly inserted block (v1.1 root cause). The `<p><br /></p>` placeholder
    // is the minimal content `clean()` preserves; WpTabsInvariants normalizes it
    // back to an empty paragraph on parse so the editing doc stays clean.
    return isBlankPanel(node)
      ? ["section", attrs, ["p", ["br"]]]
      : ["section", attrs, 0];
  },
});

/**
 * Invariant enforcement for the tabs block. Initial content (constructor
 * `content:`) bypasses appendTransaction, so cleanup runs both on create and
 * on every transaction: (1) clamp any `wpTabs` group beyond MAX_PANELS;
 * (2) drop a nested `wpTabs` inside a panel (CON-002 degrade path).
 */
export const WpTabsInvariants = Extension.create({
  name: "wpTabsInvariants",

  onBeforeCreate({ editor }) {
    const content = editor.options.content;
    if (typeof content !== "string") return;
    // Parse in an inert DOMParser document so inline event handlers never
    // execute on the CMS origin if untrusted HTML ever enters the editor.
    const host = new DOMParser().parseFromString(content, "text/html").body;
    const groups = host.querySelectorAll("div.wp-tabs[data-tabs]");
    let touched = false;
    groups.forEach((group) => {
      const panels = group.querySelectorAll(":scope > section.wp-tabs__panel");
      for (let index = panels.length - 1; index >= MAX_PANELS; index -= 1) {
        panels[index].remove();
        touched = true;
      }
      panels.forEach((panel) => {
        if (panel.querySelector("div.wp-tabs")) {
          panel.querySelectorAll(":scope div.wp-tabs").forEach((nested) => nested.remove());
          touched = true;
        }
      });
      // v1.1 REQ-102: collapse the serializer's `<p><br /></p>` placeholder back
      // to a truly empty paragraph so the editing doc holds no hardBreak leak.
      // Runs after the clamp and nested-group passes (plan v1.0 RISK-006 ordering).
      group.querySelectorAll(":scope > section.wp-tabs__panel").forEach((panel) => {
        panel.querySelectorAll(":scope > p").forEach((paragraph) => {
          if (!isBreakOnlyParagraph(paragraph)) return;
          paragraph.replaceChildren();
          touched = true;
        });
      });
    });
    if (touched) editor.options.content = host.innerHTML;
  },

  onCreate({ editor }) {
    const fixups = collectTabsFixups(editor.state.doc);
    if (fixups.length > 0) {
      const tr = editor.state.tr;
      for (const { from, to } of fixups) tr.delete(from, to);
      editor.view.dispatch(tr);
    }
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("wpTabsInvariants"),
        appendTransaction(_transactions, _oldState, newState) {
          const fixups = collectTabsFixups(newState.doc);
          if (fixups.length === 0) return null;
          const tr = newState.tr;
          for (const { from, to } of fixups) tr.delete(from, to);
          return tr;
        },
      }),
    ];
  },
});

/**
 * Position-ordered (descending) deletions enforcing the tabs invariants on
 * `doc`. Empty output = already valid.
 */
type FixupNode = {
  type: { name: string };
  nodeSize: number;
  childCount: number;
  content: { content: ReadonlyArray<{ type: { name: string }; nodeSize: number }> };
};

function collectTabsFixups(doc: {
  descendants: (cb: (node: FixupNode, pos: number) => void) => void;
}): Array<{ from: number; to: number }> {
  const fixups: Array<{ from: number; to: number }> = [];

  doc.descendants((node, pos) => {
    // CON-002 degrade: a wpTabs child inside a panel is deleted.
    if (node.type.name === "wpTabPanel") {
      let cursor = pos + 1;
      for (const child of node.content.content) {
        if (child.type.name === "wpTabs") {
          fixups.push({ from: cursor, to: cursor + child.nodeSize });
        }
        cursor += child.nodeSize;
      }
    }

    // Clamp beyond MAX_PANELS (per-group positions, emitted descending).
    if (node.type.name === "wpTabs" && node.childCount > MAX_PANELS) {
      let cursor = pos + 1;
      const spans: Array<{ pos: number; size: number }> = [];
      for (const child of node.content.content) {
        spans.push({ pos: cursor, size: child.nodeSize });
        cursor += child.nodeSize;
      }
      for (let index = node.childCount - 1; index >= MAX_PANELS; index -= 1) {
        const span = spans[index];
        if (span) fixups.push({ from: span.pos, to: span.pos + span.size });
      }
    }
  });

  return fixups.sort((a, b) => b.from - a.from);
}
