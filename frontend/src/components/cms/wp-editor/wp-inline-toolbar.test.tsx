import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WpInlineToolbar } from "./wp-inline-toolbar";

function createEditor(content = "<p>contoh paragraf</p>"): Editor {
  return new Editor({ content, extensions: [StarterKit] });
}

function toolbarRow(): HTMLElement | null {
  return document.querySelector("[data-wp-toolbar-row]");
}

let editor: Editor | undefined;

afterEach(() => {
  cleanup();
  editor?.destroy();
  editor = undefined;
});

describe("WpInlineToolbar link panel", () => {
  it("opens the link panel as a sibling row outside the scrolling toolbar row", async () => {
    const user = userEvent.setup();
    editor = createEditor();
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);

    expect(toolbarRow()).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "Tautan" }));

    const input = screen.getByPlaceholderText("https://contoh.id atau /halaman");
    expect(toolbarRow()!.contains(input)).toBe(false);
    expect(toolbarRow()!.className).toContain("overflow-x-auto");
  });

  it("closes the link panel when the Tautan button is clicked again", async () => {
    const user = userEvent.setup();
    editor = createEditor();
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Tautan" }));
    expect(screen.getByPlaceholderText("https://contoh.id atau /halaman")).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Tautan" }));
    expect(screen.queryByPlaceholderText("https://contoh.id atau /halaman")).toBeNull();
  });
});

describe("WpInlineToolbar link panel behaviors", () => {
  function panel(): HTMLElement {
    return screen.getByTestId("wp-link-panel");
  }

  it("applies a normalized link on Enter and closes the panel (AC-003)", async () => {
    const user = userEvent.setup();
    editor = createEditor();
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Tautan" }));
    const input = screen.getByPlaceholderText("https://contoh.id atau /halaman");
    await user.type(input, "https://contoh.id/halaman");
    await user.keyboard("{Enter}");

    expect(editor.isActive("link")).toBe(true);
    expect(screen.queryByPlaceholderText("https://contoh.id atau /halaman")).toBeNull();
  });

  it("warns and disables Terapkan for an invalid href (AC-004)", async () => {
    const user = userEvent.setup();
    editor = createEditor();
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Tautan" }));
    await user.type(screen.getByPlaceholderText("https://contoh.id atau /halaman"), "javascript:alert(1)");

    expect(screen.getByText(/URL tidak valid/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Terapkan" })).toBeDisabled();
  });

  it("applies target _blank + rel noopener with the new-tab checkbox (AC-005)", async () => {
    const user = userEvent.setup();
    editor = createEditor();
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Tautan" }));
    await user.click(screen.getByRole("checkbox"));
    await user.type(screen.getByPlaceholderText("https://contoh.id atau /halaman"), "https://contoh.id/halaman");
    await user.click(screen.getByRole("button", { name: "Terapkan" }));

    expect(editor.getAttributes("link")).toMatchObject({ target: "_blank", rel: "noopener" });
  });

  it("prefills href and new-tab from an existing link (AC-006)", async () => {
    const user = userEvent.setup();
    editor = createEditor('<p><a href="https://contoh.id/xyz" target="_blank">teks tautan</a></p>');
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);
    editor.commands.setTextSelection(3);

    await user.click(screen.getByRole("button", { name: "Tautan" }));
    expect(screen.getByPlaceholderText("https://contoh.id atau /halaman")).toHaveValue("https://contoh.id/xyz");
    expect(screen.getByRole("checkbox")).toBeChecked();
  });

  it("removes the link from the panel and closes it (AC-008)", async () => {
    const user = userEvent.setup();
    editor = createEditor('<p><a href="https://contoh.id/xyz">teks tautan</a></p>');
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);
    editor.commands.setTextSelection(3);
    await user.click(screen.getByRole("button", { name: "Tautan" }));

    await user.click(within(panel()).getByRole("button", { name: /lepas tautan/i }));
    expect(editor.isActive("link")).toBe(false);
    expect(screen.queryByPlaceholderText("https://contoh.id atau /halaman")).toBeNull();
  });

  it("row Lepas tautan button removes the link without the panel (AC-008)", async () => {
    const user = userEvent.setup();
    editor = createEditor();
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Tautan" }));
    await user.type(screen.getByPlaceholderText("https://contoh.id atau /halaman"), "https://contoh.id/halaman");
    await user.click(screen.getByRole("button", { name: "Terapkan" }));

    await user.click(screen.getByRole("button", { name: "Lepas tautan" }));
    expect(editor.isActive("link")).toBe(false);
  });

  it("keeps the caret guard variable across panel toggles (AC-009)", async () => {
    const user = userEvent.setup();
    editor = createEditor();
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);
    const guard = () => document.documentElement.style.getPropertyValue("--wp-toolbar-offset");
    expect(guard()).toBe("72px");

    await user.click(screen.getByRole("button", { name: "Tautan" }));
    expect(guard()).toBe("72px");
    await user.click(screen.getByRole("button", { name: "Tautan" }));
    expect(guard()).toBe("72px");
  });
});

describe("WpInlineToolbar list controls", () => {
  function caretAfterText(instance: Editor, text: string) {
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

  it("nests the current item when the Indent button is pressed", async () => {
    const user = userEvent.setup();
    editor = createEditor("<ol><li><p>satu</p></li><li><p>dua</p></li></ol>");
    caretAfterText(editor, "dua");
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);

    const indent = screen.getByRole("button", { name: "Indent" });
    expect(indent).toBeEnabled();
    await user.click(indent);

    const doc = new DOMParser().parseFromString(editor.getHTML(), "text/html");
    expect(doc.querySelector("ol > li > ol > li")?.textContent).toBe("dua");
    expect(screen.getByRole("button", { name: "Outdent" })).toBeEnabled();
  });

  it("applies a start number to the ordered list around the caret", async () => {
    const user = userEvent.setup();
    editor = createEditor("<ol><li><p>satu</p></li><li><p>dua</p></li></ol>");
    caretAfterText(editor, "dua");
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Mulai nomor dari" }));
    const input = screen.getByRole("spinbutton", { name: "Mulai nomor dari" });
    expect(input).toHaveValue(1);

    await user.clear(input);
    await user.type(input, "7");
    await user.click(screen.getByRole("button", { name: "Terapkan" }));

    expect(editor.getHTML()).toContain('start="7"');
    expect(screen.queryByTestId("wp-list-start-panel")).toBeNull();
  });

  it("rejects a fractional start value instead of rounding it", async () => {
    const user = userEvent.setup();
    editor = createEditor("<ol><li><p>satu</p></li></ol>");
    caretAfterText(editor, "satu");
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Mulai nomor dari" }));
    const input = screen.getByRole("spinbutton", { name: "Mulai nomor dari" });
    await user.clear(input);
    await user.type(input, "7.5");

    expect(screen.getByRole("button", { name: "Terapkan" })).toBeDisabled();
    expect(editor.getHTML()).not.toContain("start=");
  });

  it("resets numbering from the panel without leaving the list", async () => {
    const user = userEvent.setup();
    editor = createEditor('<ol start="4"><li><p>satu</p></li></ol>');
    caretAfterText(editor, "satu");
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Mulai nomor dari" }));
    expect(screen.getByRole("spinbutton", { name: "Mulai nomor dari" })).toHaveValue(4);
    await user.click(screen.getByRole("button", { name: "Mulai dari 1" }));

    const html = editor.getHTML();
    expect(html).not.toContain("start=");
    expect(new DOMParser().parseFromString(html, "text/html").querySelector("ol > li")?.textContent).toBe("satu");
  });

  it("disables list controls outside a list item", () => {
    editor = createEditor("<p>paragraf</p>");
    caretAfterText(editor, "paragraf");
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Indent" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Outdent" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Mulai nomor dari" })).toBeDisabled();
  });
});

describe("WpInlineToolbar block type choices", () => {
  function blockTypeSelect(): HTMLSelectElement {
    return screen.getByRole("combobox", { name: "Block type" }) as HTMLSelectElement;
  }

  it("offers paragraph and every heading level from H2 to H6", () => {
    editor = createEditor("<p>contoh paragraf</p>");
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);

    expect(Array.from(blockTypeSelect().options, (option) => option.textContent)).toEqual([
      "Paragraph",
      "Heading 2",
      "Heading 3",
      "Heading 4",
      "Heading 5",
      "Heading 6",
    ]);
  });

  it("reports the active level for content already saved as H6", () => {
    editor = createEditor("<h6>Judul kecil</h6>");
    editor.commands.setTextSelection(1);
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);

    expect(blockTypeSelect().value).toBe("heading-6");
  });

  it("applies the chosen heading level to the current block", async () => {
    const user = userEvent.setup();
    editor = createEditor("<p>contoh paragraf</p>");
    editor.commands.setTextSelection(1);
    render(<WpInlineToolbar editor={editor} onImage={vi.fn()} onFile={vi.fn()} />);

    await user.selectOptions(blockTypeSelect(), "heading-5");

    // StarterKit's trailing node keeps an empty paragraph after the block, so
    // assert the converted node instead of the whole serialized document.
    expect(editor.getJSON().content?.[0]).toMatchObject({
      type: "heading",
      attrs: { level: 5 },
      content: [{ type: "text", text: "contoh paragraf" }],
    });
  });
});
