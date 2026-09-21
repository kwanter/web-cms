import { Editor } from "@tiptap/core";
import BaseImage from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableRow } from "@tiptap/extension-table-row";
import StarterKit from "@tiptap/starter-kit";
import { afterEach, describe, expect, it } from "vitest";

import { moveWpBlock, wpMoveShortcuts } from "./wp-block-move";

function createEditor(content: string): Editor {
  return new Editor({
    content,
    extensions: [StarterKit, BaseImage, Table, TableCell, TableHeader, TableRow],
  });
}

function topLevelTexts(editor: Editor): string[] {
  return editor.state.doc.content.content.map((node) => node.textContent);
}

/** Position of the first text node containing `needle` (cursor lands inside its block). */
function posOfText(editor: Editor, needle: string): number {
  let found = -1;
  editor.state.doc.descendants((node, pos) => {
    if (found === -1 && node.isText && node.text?.includes(needle)) {
      found = pos;
    }
    return found === -1;
  });
  if (found === -1) throw new Error(`text not found: ${needle}`);
  return found;
}

function cursorInto(editor: Editor, needle: string): void {
  expect(editor.commands.setTextSelection(posOfText(editor, needle))).toBe(true);
}

/** NodeSelection on the first top-level (or nested) node of the given type. */
function selectNodeOfType(editor: Editor, typeName: string): void {
  let pos = -1;
  editor.state.doc.descendants((node, p) => {
    if (pos === -1 && node.type.name === typeName) pos = p;
    return pos === -1;
  });
  if (pos === -1) throw new Error(`node not found: ${typeName}`);
  expect(editor.commands.setNodeSelection(pos)).toBe(true);
}

let editor: Editor | undefined;

afterEach(() => {
  editor?.destroy();
  editor = undefined;
});

describe("moveWpBlock", () => {
  it("moves the middle block up and swaps with the previous block", () => {
    editor = createEditor("<p>one</p><p>two</p><p>three</p>");
    cursorInto(editor, "two");

    expect(moveWpBlock(editor, "up")).toBe(true);
    expect(topLevelTexts(editor)).toEqual(["two", "one", "three"]);
  });

  it("moves the middle block down and swaps with the next block", () => {
    editor = createEditor("<p>one</p><p>two</p><p>three</p>");
    cursorInto(editor, "two");

    expect(moveWpBlock(editor, "down")).toBe(true);
    expect(topLevelTexts(editor)).toEqual(["one", "three", "two"]);
  });

  it("is a safe no-op moving the first block up", () => {
    editor = createEditor("<p>one</p><p>two</p>");
    const before = editor.state.doc.toJSON();
    cursorInto(editor, "one");

    expect(moveWpBlock(editor, "up")).toBe(false);
    expect(editor.state.doc.toJSON()).toEqual(before);
  });

  it("is a safe no-op moving the last block down", () => {
    editor = createEditor("<p>one</p><p>two</p>");
    const before = editor.state.doc.toJSON();
    cursorInto(editor, "two");

    expect(moveWpBlock(editor, "down")).toBe(false);
    expect(editor.state.doc.toJSON()).toEqual(before);
  });

  it("moves the anchor block when the selection spans multiple blocks", () => {
    editor = createEditor("<p>one</p><p>two</p><p>three</p>");
    const from = posOfText(editor, "two");
    const to = posOfText(editor, "three") + 1;
    expect(editor.commands.setTextSelection({ from, to })).toBe(true);

    expect(moveWpBlock(editor, "up")).toBe(true);
    // Anchor of the selection is the "two" block; it swaps with "one".
    expect(topLevelTexts(editor)).toEqual(["two", "one", "three"]);
  });

  it("moves a table selected via NodeSelection (sidebar path)", () => {
    editor = createEditor("<p>before</p><table><tr><td>cell</td></tr></table><p>after</p>");
    selectNodeOfType(editor, "table");

    expect(moveWpBlock(editor, "up")).toBe(true);
    const types = editor.state.doc.content.content.map((node) => node.type.name);
    expect(types).toEqual(["table", "paragraph", "paragraph"]);
  });

  it("moves the whole table when the cursor is inside a cell", () => {
    editor = createEditor("<p>before</p><table><tr><td>cell</td></tr></table><p>after</p>");
    cursorInto(editor, "cell");

    expect(moveWpBlock(editor, "up")).toBe(true);
    const types = editor.state.doc.content.content.map((node) => node.type.name);
    expect(types).toEqual(["table", "paragraph", "paragraph"]);
    expect(editor.state.doc.content.content[0].textContent).toBe("cell");
  });

  it("spends exactly one undo step per move", () => {
    editor = createEditor("<p>one</p><p>two</p><p>three</p>");
    cursorInto(editor, "two");
    expect(moveWpBlock(editor, "up")).toBe(true);

    expect(editor.commands.undo()).toBe(true);
    expect(topLevelTexts(editor)).toEqual(["one", "two", "three"]);
  });

  it("restores the selection onto the moved block", () => {
    editor = createEditor("<p>one</p><p>two</p><p>three</p>");
    cursorInto(editor, "two");
    expect(moveWpBlock(editor, "up")).toBe(true);

    const { selection } = editor.state;
    expect(selection.$from.parent.textContent).toBe("two");
  });

  it("is a safe no-op moving a NodeSelection on the first block up", () => {
    editor = createEditor('<img src="/x.jpg" alt="first"><p>second</p>');
    selectNodeOfType(editor, "image");
    const before = editor.state.doc.toJSON();

    expect(moveWpBlock(editor, "up")).toBe(false);
    expect(editor.state.doc.toJSON()).toEqual(before);
  });

  it("relocates an image block intact (attrs preserved)", () => {
    editor = createEditor('<p>before</p><img src="/storage/posts/editor/photo.jpg" alt="photo" width="640"><p>after</p>');
    selectNodeOfType(editor, "image");

    expect(moveWpBlock(editor, "up")).toBe(true);
    const nodes = editor.state.doc.content.content;
    expect(nodes.map((node) => node.type.name)).toEqual(["image", "paragraph", "paragraph"]);
    expect(nodes[0].attrs.src).toBe("/storage/posts/editor/photo.jpg");
    expect(nodes[0].attrs.alt).toBe("photo");
    expect(nodes[0].attrs.width).toBe(640);
  });

  it("relocates blockquote and bullet list blocks intact", () => {
    // Ends with a paragraph so the editor's trailing-node normalization does
    // not append an extra empty block after the first dispatch.
    editor = createEditor("<blockquote><p>quoted</p></blockquote><ul><li><p>item</p></li></ul><p>plain</p>");
    cursorInto(editor, "item");

    expect(moveWpBlock(editor, "up")).toBe(true);
    const types = editor.state.doc.content.content.map((node) => node.type.name);
    expect(types).toEqual(["bulletList", "blockquote", "paragraph"]);
    expect(topLevelTexts(editor)).toEqual(["item", "quoted", "plain"]);
  });

  it("returns false when the selection is not inside any block", () => {
    editor = createEditor("<p>one</p>");
    expect(editor.commands.setTextSelection(0)).toBe(true);

    expect(moveWpBlock(editor, "up")).toBe(false);
    expect(moveWpBlock(editor, "down")).toBe(false);
  });
});

describe("wpMoveShortcuts", () => {
  it("maps Alt-Shift arrow keys to block moves", () => {
    editor = createEditor("<p>one</p><p>two</p><p>three</p>");
    cursorInto(editor, "two");

    expect(wpMoveShortcuts["Alt-Shift-ArrowUp"]({ editor })).toBe(true);
    expect(topLevelTexts(editor)).toEqual(["two", "one", "three"]);

    expect(wpMoveShortcuts["Alt-Shift-ArrowDown"]({ editor })).toBe(true);
    expect(topLevelTexts(editor)).toEqual(["one", "two", "three"]);
  });

  it("returns false without throwing at a document boundary", () => {
    const current = createEditor("<p>one</p>");
    editor = current;
    expect(current.commands.setTextSelection(0)).toBe(true);

    expect(() => wpMoveShortcuts["Alt-Shift-ArrowUp"]({ editor: current })).not.toThrow();
    expect(wpMoveShortcuts["Alt-Shift-ArrowUp"]({ editor: current })).toBe(false);
  });
});
