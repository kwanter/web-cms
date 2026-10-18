import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { afterEach, describe, expect, it } from "vitest";

import { upgradeAttachmentBlocks } from "@/lib/attachment";

import { insertAttachmentAfterActiveBlock } from "./wp-attachment-insert";
import { WpAttachmentNode } from "./wp-attachment-node";
import { WpTabPanel, WpTabs } from "./wp-tabs-node";

const ATTACHMENT_MARKUP =
  '<div class="wp-attachment" data-pdf-embed="1" data-file-name="SOP-PIDANA-2026.pdf" data-file-size="1048576" data-file-mime="application/pdf"><a href="/storage/attachments/SOP-PIDANA-2026.pdf">SOP-PIDANA-2026.pdf</a></div>';

let editor: Editor | undefined;

afterEach(() => {
  editor?.destroy();
  editor = undefined;
});

describe("editor attachment serialization", () => {
  it("preserves the attachment block so published rendering can upgrade it", () => {
    editor = new Editor({
      content: "",
      extensions: [
        StarterKit.configure({
          link: { autolink: false, linkOnPaste: false },
        }),
        WpAttachmentNode,
      ],
    });

    editor.commands.insertContent(ATTACHMENT_MARKUP);

    const serialized = editor.getHTML();
    expect(serialized).toContain('class="wp-attachment"');
    expect(serialized).toContain('data-pdf-embed="1"');
    expect(serialized).toContain('data-file-name="SOP-PIDANA-2026.pdf"');
    expect(serialized).toContain('data-file-size="1048576"');
    expect(serialized).toContain('data-file-mime="application/pdf"');
    expect(serialized).toContain('href="/storage/attachments/SOP-PIDANA-2026.pdf"');

    const container = document.createElement("div");
    container.innerHTML = serialized;
    upgradeAttachmentBlocks(container);

    expect(container.querySelector(".wp-attachment-viewer")?.getAttribute("data-src")).toBe(
      "/api/attachment/attachments/SOP-PIDANA-2026.pdf",
    );
    expect(container.querySelector("a.wp-attachment-download")?.getAttribute("href")).toBe(
      "/api/attachment/attachments/SOP-PIDANA-2026.pdf",
    );
  });

  it("round-trips an existing attachment block as a top-level editor block", () => {
    editor = new Editor({
      content: ATTACHMENT_MARKUP,
      extensions: [
        StarterKit.configure({
          link: { autolink: false, linkOnPaste: false },
        }),
        WpAttachmentNode,
      ],
    });

    expect(editor.getJSON().content?.[0]?.type).toBe("wpAttachment");
    expect(editor.getHTML()).toContain('class="wp-attachment"');
    expect(editor.getHTML()).toContain('data-file-mime="application/pdf"');
    expect(editor.getHTML()).toContain('data-file-size="1048576"');
    expect(editor.getHTML()).toContain('href="/storage/attachments/SOP-PIDANA-2026.pdf"');
  });

  it("deletes the attachment as one top-level block", () => {
    editor = new Editor({
      content: ATTACHMENT_MARKUP,
      extensions: [
        StarterKit.configure({
          link: { autolink: false, linkOnPaste: false },
        }),
        WpAttachmentNode,
      ],
    });

    expect(editor.commands.setNodeSelection(0)).toBe(true);
    expect(editor.commands.deleteSelection()).toBe(true);
    expect(editor.getJSON().content?.some((node) => node.type === "wpAttachment")).toBe(false);
  });

  it("places an inserted attachment after the active block", () => {
    editor = new Editor({
      content: "<p>before</p><p>after</p>",
      extensions: [
        StarterKit.configure({
          link: { autolink: false, linkOnPaste: false },
        }),
        WpAttachmentNode,
      ],
    });

    expect(editor.commands.setTextSelection(2)).toBe(true);
    insertAttachmentAfterActiveBlock(editor, {
      url: "/storage/attachments/SOP-PIDANA-2026.pdf",
      name: "SOP-PIDANA-2026.pdf",
      size: 1048576,
      mime_type: "application/pdf",
    });

    const blocks = editor.getJSON().content ?? [];
    expect(blocks.slice(0, 3).map((block) => block.type)).toEqual(["paragraph", "wpAttachment", "paragraph"]);
    expect(blocks[0]?.content?.[0]).toMatchObject({ text: "before" });
    expect(blocks[2]?.content?.[0]).toMatchObject({ text: "after" });
  });

  it.each([
    { kind: "file", name: "guide.pdf", mime_type: "application/pdf" },
    { kind: "video", name: "intro.mp4", mime_type: "video/mp4" },
  ])("keeps an inserted $kind inside the active tabs panel", ({ name, mime_type }) => {
    editor = new Editor({
      content:
        '<div class="wp-tabs" data-tabs><section class="wp-tabs__panel" data-title="Tab 1"><p>inside tab</p></section></div><p>after tab</p>',
      extensions: [
        StarterKit.configure({
          link: { autolink: false, linkOnPaste: false },
        }),
        WpTabs,
        WpTabPanel,
        WpAttachmentNode,
      ],
    });

    let paragraphPosition = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "paragraph" && node.textContent === "inside tab") paragraphPosition = pos;
    });
    expect(paragraphPosition).toBeGreaterThanOrEqual(0);
    expect(editor.commands.setTextSelection(paragraphPosition + 2)).toBe(true);

    insertAttachmentAfterActiveBlock(editor, {
      url: `/storage/media/${name}`,
      name,
      mime_type,
    });

    const rendered = document.createElement("div");
    rendered.innerHTML = editor.getHTML();
    const panel = rendered.querySelector(".wp-tabs__panel");
    expect(panel?.querySelector(".wp-attachment")).not.toBeNull();
    expect(
      Array.from(rendered.children).some((child) => child.classList.contains("wp-attachment")),
    ).toBe(false);
  });

  it("keeps a markerless pdf block markerless across an editor round-trip (spec-feature-pdf-viewer-toggle §3.2 REQ-005)", () => {
    const markerlessMarkup = ATTACHMENT_MARKUP.replace(' data-pdf-embed="1"', "");
    editor = new Editor({
      content: markerlessMarkup,
      extensions: [
        StarterKit.configure({
          link: { autolink: false, linkOnPaste: false },
        }),
        WpAttachmentNode,
      ],
    });

    const serialized = editor.getHTML();
    expect(serialized).toContain('class="wp-attachment"');
    expect(serialized).not.toContain("data-pdf-embed");
    expect(serialized).toContain('data-file-mime="application/pdf"');
  });

  it("round-trips explicit data-pdf-embed overrides verbatim", () => {
    for (const override of ["1", "0"] as const) {
      const markedMarkup = ATTACHMENT_MARKUP.replace('data-pdf-embed="1"', `data-pdf-embed="${override}"`);
      editor = new Editor({
        content: markedMarkup,
        extensions: [
          StarterKit.configure({
            link: { autolink: false, linkOnPaste: false },
          }),
          WpAttachmentNode,
        ],
      });

      expect(editor.getHTML()).toContain(`data-pdf-embed="${override}"`);
      editor.destroy();
      editor = undefined;
    }
  });
});
