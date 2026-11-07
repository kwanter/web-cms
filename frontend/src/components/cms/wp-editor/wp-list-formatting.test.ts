import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { afterEach, describe, expect, it } from "vitest";

import {
  getWpToolbarListOutline,
  getWpToolbarListStart,
} from "@/components/cms/wp-editor/wp-inline-toolbar-state";

let editor: Editor | undefined;

afterEach(() => {
  editor?.destroy();
  editor = undefined;
});

function createEditor(content: string): Editor {
  editor = new Editor({ content, extensions: [StarterKit] });
  return editor;
}

/** Put the caret at the end of the first text node containing `text`. */
function caretAfter(instance: Editor, text: string) {
  let position: number | null = null;

  instance.state.doc.descendants((node, nodePos) => {
    if (position !== null) return false;
    if (node.isText && node.text?.includes(text)) {
      position = nodePos + node.text.indexOf(text) + text.length;
      return false;
    }
    return true;
  });

  if (position === null) throw new Error(`text not found in document: ${text}`);
  instance.commands.setTextSelection(position);
}

function serialize(html: string): Document {
  return new DOMParser().parseFromString(html, "text/html");
}

describe("nested lists", () => {
  it("sinks the caret item into a sub-list of its previous sibling", () => {
    const instance = createEditor("<ol><li><p>satu</p></li><li><p>dua</p></li></ol>");
    caretAfter(instance, "dua");

    expect(instance.commands.sinkListItem("listItem")).toBe(true);

    const doc = serialize(instance.getHTML());
    const outer = doc.querySelector("ol");
    const outerItems = Array.from(outer?.children ?? []);
    expect(outerItems).toHaveLength(1);
    expect(outerItems[0].querySelector("ol > li")?.textContent).toBe("dua");
  });

  it("lifts a nested item back to its parent level", () => {
    const instance = createEditor(
      "<ul><li><p>satu</p><ul><li><p>anak</p></li></ul></li></ul>",
    );
    caretAfter(instance, "anak");

    expect(instance.commands.liftListItem("listItem")).toBe(true);

    const doc = serialize(instance.getHTML());
    expect(doc.querySelectorAll("ul > li")).toHaveLength(2);
    expect(doc.querySelector("ul > li > ul")).toBeNull();
  });

  it("keeps nesting and numbering across an HTML round-trip", () => {
    const source =
      '<ol start="4"><li><p>satu</p><ol start="7"><li><p>anak</p></li></ol></li><li><p>dua</p></li></ol>';
    const instance = createEditor(source);

    instance.commands.setContent(instance.getHTML());

    const doc = serialize(instance.getHTML());
    const outer = doc.querySelector("ol");
    const inner = doc.querySelector("ol ol");
    expect(outer?.getAttribute("start")).toBe("4");
    expect(inner?.getAttribute("start")).toBe("7");
  });
});

describe("getWpToolbarListOutline", () => {
  it("reports a top-level item as indented but not outdented", () => {
    const instance = createEditor("<ol><li><p>satu</p></li><li><p>dua</p></li></ol>");
    caretAfter(instance, "dua");

    expect(getWpToolbarListOutline(instance)).toEqual({
      inList: true,
      depth: 1,
      canIndent: true,
      canOutdent: false,
    });
  });

  it("reports a nested item as outdentable", () => {
    const instance = createEditor(
      "<ol><li><p>satu</p><ol><li><p>anak</p></li></ol></li></ol>",
    );
    caretAfter(instance, "anak");

    const outline = getWpToolbarListOutline(instance);
    expect(outline.depth).toBe(2);
    expect(outline.canOutdent).toBe(true);
  });

  it("reports no list outside a list item", () => {
    const instance = createEditor("<p>paragraf</p>");
    caretAfter(instance, "paragraf");

    expect(getWpToolbarListOutline(instance)).toEqual({
      inList: false,
      depth: 0,
      canIndent: false,
      canOutdent: false,
    });
  });
});

describe("getWpToolbarListStart", () => {
  it("reads the start value of the ordered list around the caret", () => {
    const instance = createEditor('<ol start="5"><li><p>satu</p></li></ol>');
    caretAfter(instance, "satu");

    expect(getWpToolbarListStart(instance)).toBe(5);
  });

  it("returns 1 for an ordered list without a start attribute", () => {
    const instance = createEditor("<ol><li><p>satu</p></li></ol>");
    caretAfter(instance, "satu");

    expect(getWpToolbarListStart(instance)).toBe(1);
  });

  it("returns null outside an ordered list", () => {
    const instance = createEditor("<ul><li><p>satu</p></li></ul>");
    caretAfter(instance, "satu");

    expect(getWpToolbarListStart(instance)).toBeNull();
  });

  it("writes back only when the start is not 1", () => {
    const instance = createEditor("<ol><li><p>satu</p></li></ol>");
    caretAfter(instance, "satu");

    instance.commands.updateAttributes("orderedList", { start: 9 });
    expect(serialize(instance.getHTML()).querySelector("ol")?.getAttribute("start")).toBe("9");

    instance.commands.updateAttributes("orderedList", { start: 1 });
    expect(serialize(instance.getHTML()).querySelector("ol")?.hasAttribute("start")).toBe(false);
  });
});

/**
 * Real key handling: ProseMirror's base keymap owns Enter on an empty list
 * item (liftEmptyBlock), so these tests dispatch an actual keydown instead of
 * calling splitListItem, which only answers for its own command.
 */
function pressEnter(instance: Editor) {
  instance.view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
  );
}

describe("Enter on an empty list item", () => {
  it("leaves a top-level list instead of adding another empty bullet", () => {
    const instance = createEditor("<ol><li><p>satu</p></li><li><p>dua</p></li></ol>");
    caretAfter(instance, "dua");

    pressEnter(instance);
    expect(instance.state.selection.$from.parent.content.size).toBe(0);

    pressEnter(instance);

    const doc = serialize(instance.getHTML());
    expect(doc.querySelectorAll("ol li")).toHaveLength(2);
    expect(doc.querySelector("ol + p")).not.toBeNull();
  });

  it("lifts an empty nested item one level, then out of the list", () => {
    const instance = createEditor(
      "<ol><li><p>satu</p><ol><li><p></p></li></ol></li></ol>",
    );
    instance.commands.setTextSelection(instance.state.doc.content.size - 2);
    expect(instance.state.selection.$from.parent.content.size).toBe(0);
    expect(instance.state.selection.$from.parent.type.name).toBe("paragraph");

    pressEnter(instance);
    const liftedOnce = instance.state.doc;
    let nestedLists = 0;
    liftedOnce.descendants((node) => {
      if (node.type.name === "orderedList") nestedLists += 1;
      return true;
    });
    expect(nestedLists).toBe(1);

    pressEnter(instance);
    const doc = serialize(instance.getHTML());
    expect(Array.from(doc.querySelector("ol")?.children ?? [])).toHaveLength(1);
    expect(doc.querySelector("ol + p")).not.toBeNull();
  });
});

describe("Enter inside an empty code block in a list item", () => {
  it("keeps the list and lets the code block handle the keypress", () => {
    const instance = createEditor("<ol><li><p>x</p><pre><code></code></pre></li></ol>");
    let codeBlockPos = -1;
    instance.state.doc.descendants((node, nodePos) => {
      if (node.type.name === "codeBlock") { codeBlockPos = nodePos + 1; return false; }
      return true;
    });
    expect(codeBlockPos).toBeGreaterThan(0);
    instance.commands.setTextSelection(codeBlockPos);
    expect(instance.state.selection.$from.parent.type.name).toBe("codeBlock");

    pressEnter(instance);

    const doc = serialize(instance.getHTML());
    expect(doc.querySelectorAll("ol li")).toHaveLength(1);
    expect(doc.querySelector("ol li pre code")?.textContent).toBe("\n");
  });
});
