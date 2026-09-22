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
