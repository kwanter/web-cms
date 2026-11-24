import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { afterEach, describe, expect, it } from "vitest";

import { WpTabPanel, WpTabs, WpTabsInvariants } from "./wp-tabs-node";

let editor: Editor | undefined;

afterEach(() => {
  editor?.destroy();
  editor = undefined;
});

function panelMarkup(title: string, inner = "<p>x</p>"): string {
  return `<section class="wp-tabs__panel" data-title="${title}">${inner}</section>`;
}

function tabsMarkup(panels: string): string {
  return `<div class="wp-tabs" data-tabs>${panels}</div>`;
}

function makeEditor(content = ""): Editor {
  return new Editor({
    content,
    extensions: [
      StarterKit.configure({
        link: { autolink: false, linkOnPaste: false },
      }),
      WpTabs,
      WpTabPanel,
      WpTabsInvariants,
    ],
  });
}

function tabsJson(editor: Editor): { type: string; attrs: { title?: string }; content?: unknown[] } {
  const json = editor.state.doc.toJSON() as {
    content: Array<{ type: string; attrs?: { title?: string }; content?: unknown[] }>;
  };
  const tabs = (json.content ?? []).find((node) => node.type === "wpTabs");
  if (!tabs) throw new Error("no wpTabs node in document");
  return tabs as { type: string; attrs: { title?: string }; content?: unknown[] };
}

function titles(editor: Editor): string[] {
  return (tabsJson(editor).content ?? []).map(
    (panel) => (panel as { attrs: { title?: string } }).attrs?.title ?? "",
  );
}

/** Start position of the first wpTabs node (commands take the group position). */
function groupPosition(editor: Editor): number {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found === -1 && node.type.name === "wpTabs") found = pos;
  });
  if (found === -1) throw new Error("no wpTabs node in document");
  return found;
}

describe("editor tabs block (spec-feature-editor-tabs-block)", () => {
  it("parses panels-only markup into wpTabs > wpTabPanel with titles and inner blocks (REQ-001)", () => {
    editor = makeEditor(tabsMarkup(panelMarkup("Judul A") + panelMarkup("Judul B")));

    const tabs = tabsJson(editor);
    expect(tabs.type).toBe("wpTabs");
    const panels = (tabs.content ?? []) as Array<{ type: string; attrs: { title?: string }; content?: Array<{ type: string }> }>;
    expect(panels.map((panel) => panel.attrs?.title)).toEqual(["Judul A", "Judul B"]);
    expect(panels[0].content?.[0]?.type).toBe("paragraph");
  });

  it("serializes back to panels-only markup without derived tablist artifacts (DEC-2)", () => {
    editor = makeEditor(tabsMarkup(panelMarkup("Judul A") + panelMarkup("Judul B")));

    const html = editor.getHTML();
    expect(html).toContain('<div class="wp-tabs" data-tabs');
    expect(html).toContain('data-title="Judul A"');
    expect(html).toContain('data-title="Judul B"');
    expect(html).not.toContain("wp-tabs__tablist");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("role=");
    expect(html).not.toContain("aria-");
    expect(html).not.toContain("hidden");
  });

  it("insertTabsBlock creates two default panels (AC-001)", () => {
    editor = makeEditor("");
    expect(editor.commands.insertTabsBlock()).toBe(true);

    expect(titles(editor)).toEqual(["Tab 1", "Tab 2"]);
    const html = editor.getHTML();
    expect(html).toContain('<div class="wp-tabs" data-tabs');
    expect(html).toContain('data-title="Tab 1"');
    expect(html).toContain('data-title="Tab 2"');
  });

  it("addTabPanel appends numbered panels and stops at eight (AC-002)", () => {
    editor = makeEditor("");
    editor.commands.insertTabsBlock();
    const groupPos = groupPosition(editor);

    for (let expected = 3; expected <= 8; expected += 1) {
      expect(editor.commands.addTabPanel(groupPos)).toBe(true);
      expect(titles(editor)).toHaveLength(expected);
    }
    expect(titles(editor)[7]).toBe("Tab 8");
    expect(editor.commands.addTabPanel(groupPos)).toBe(false);
    expect(titles(editor)).toHaveLength(8);
  });

  it("removeTabPanel deletes by index and refuses to empty the group (AC-002)", () => {
    editor = makeEditor(tabsMarkup(panelMarkup("A") + panelMarkup("B") + panelMarkup("C")));

    expect(editor.commands.removeTabPanel(0, 1)).toBe(true);
    expect(titles(editor)).toEqual(["A", "C"]);
    expect(editor.commands.removeTabPanel(0, 1)).toBe(true);
    expect(titles(editor)).toEqual(["A"]);
    expect(editor.commands.removeTabPanel(0, 0)).toBe(false);
    expect(titles(editor)).toEqual(["A"]);
  });

  it("moveTabPanel reorders panels and their titles travel (AC-002)", () => {
    editor = makeEditor(tabsMarkup(panelMarkup("A") + panelMarkup("B") + panelMarkup("C")));

    expect(editor.commands.moveTabPanel(0, 1, -1)).toBe(true);
    expect(titles(editor)).toEqual(["B", "A", "C"]);
    expect(editor.commands.moveTabPanel(0, 2, 1)).toBe(false);
    expect(titles(editor)).toEqual(["B", "A", "C"]);
  });

  it("setTabTitle updates the stored data-title (AC-002)", () => {
    editor = makeEditor(tabsMarkup(panelMarkup("Judul A") + panelMarkup("Judul B")));

    expect(editor.commands.setTabTitle(0, 0, "Nama Baru")).toBe(true);
    expect(titles(editor)).toEqual(["Nama Baru", "Judul B"]);
    expect(editor.getHTML()).toContain('data-title="Nama Baru"');
  });

  it("clamps pasted groups with more than eight panels on parse (MINOR-3)", () => {
    const ten = Array.from({ length: 10 }, (_, i) => panelMarkup(`T${i + 1}`)).join("");
    editor = makeEditor(tabsMarkup(ten));

    expect(titles(editor)).toHaveLength(8);
  });

  it("does not nest a tabs group inside a panel (CON-002)", () => {
    const nested = tabsMarkup(panelMarkup("A") + panelMarkup("B"));
    const outer = `<div class="wp-tabs" data-tabs>${panelMarkup("Luar", nested)}</div>`;
    editor = makeEditor(outer);

    let count = 0;
    editor.state.doc.descendants((node) => {
      if (node.type.name === "wpTabs") count += 1;
    });
    expect(count).toBe(1);
  });

  it("serializes blank panels with a purifier-proof placeholder (v1.1 REQ-101)", () => {
    // AutoFormat.RemoveEmpty erases truly empty elements on save, so a freshly
    // inserted block (blank panels) must serialize non-empty placeholders or it
    // vanishes from the database (plan-bugfix-tabs-block-not-rendering v1.1).
    editor = makeEditor("");
    editor.commands.insertTabsBlock();

    const html = editor.getHTML();
    expect(html).toContain('data-title="Tab 1"><p><br');
    expect(html).toContain('data-title="Tab 2"><p><br');
    expect(html).not.toContain('data-title="Tab 1"></section>');
    expect(html).not.toContain('data-title="Tab 2"></section>');
  });

  it("normalizes placeholder markup to blank paragraphs and re-serializes idempotently (v1.1 REQ-102)", () => {
    editor = makeEditor(tabsMarkup(panelMarkup("A", "<p><br /></p>")));

    // The editing doc must hold a truly empty paragraph — no hardBreak leak —
    // so the author types into a clean panel.
    const panel = (tabsJson(editor).content ?? [])[0] as { content?: unknown[] };
    expect(panel.content).toEqual([{ type: "paragraph" }]);

    const once = editor.getHTML();
    const reparsed = makeEditor(once);
    expect(reparsed.getHTML()).toBe(once);
    reparsed.destroy();
  });

  it("adds the placeholder only to blank panels (v1.1 TEST-103)", () => {
    editor = makeEditor(tabsMarkup(panelMarkup("A", "") + panelMarkup("B", "<p>isi</p>")));

    const html = editor.getHTML();
    expect(html).toContain('data-title="A"><p><br');
    expect(html).toContain('data-title="B"><p>isi</p></section>');
  });

  it("keeps healthy panel serialization unchanged (v1.1 REQ-103 / CON-101)", () => {
    editor = makeEditor(tabsMarkup(panelMarkup("Judul A") + panelMarkup("Judul B")));

    const html = editor.getHTML();
    expect(html).toContain('data-title="Judul A"><p>x</p></section>');
    expect(html).toContain('data-title="Judul B"><p>x</p></section>');
    expect(html).not.toContain("<p><br");
  });

  it("inserted panels contain a default textblock so the caret can enter immediately (deadzone fix REQ-001)", () => {
    editor = makeEditor("");
    expect(editor.commands.insertTabsBlock()).toBe(true);

    const panels: Array<{ childCount: number; firstChild: { isTextblock: boolean } | null }> = [];
    editor.state.doc.descendants((node) => {
      if (node.type.name === "wpTabPanel") panels.push(node);
    });
    expect(panels.length).toBeGreaterThanOrEqual(2);
    for (const panel of panels) {
      expect(panel.childCount).toBeGreaterThanOrEqual(1);
      expect(panel.firstChild?.isTextblock).toBe(true);
    }
  });

  it("added panels contain a default textblock so the caret can enter immediately (deadzone fix REQ-002)", () => {
    editor = makeEditor("");
    editor.commands.insertTabsBlock();
    const groupPos = groupPosition(editor);
    expect(editor.commands.addTabPanel(groupPos)).toBe(true);

    const panels: Array<{ childCount: number; firstChild: { isTextblock: boolean } | null }> = [];
    editor.state.doc.descendants((node) => {
      if (node.type.name === "wpTabPanel") panels.push(node);
    });
    expect(panels.length).toBe(3);
    const last = panels[panels.length - 1];
    expect(last.childCount).toBeGreaterThanOrEqual(1);
    expect(last.firstChild?.isTextblock).toBe(true);
  });

  it("parses initial tabs HTML inertly without executing inline event handlers", () => {
    const marker = "__wpTabsXssExecuted";
    Reflect.set(window, marker, false);
    const payload = `<img src="invalid-image" onerror="window.${marker}=true">`;
    editor = makeEditor(tabsMarkup(panelMarkup("Judul A", `<p>${payload}</p>`) + panelMarkup("Judul B")));

    expect(Reflect.get(window, marker)).toBe(false);
    Reflect.deleteProperty(window, marker);
  });
});
