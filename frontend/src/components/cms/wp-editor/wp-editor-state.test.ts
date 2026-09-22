import { describe, expect, it } from "vitest";

import { buildSafeImageStyle, normalizeImagePatch, resetImageAttrs } from "./image-attrs";
import { buildOutlineFromTiptapJson, getBlockLabel } from "./wp-editor-state";

import type { JSONContent } from "@tiptap/core";

describe("wp editor state helpers", () => {
  it("labels common block types", () => {
    expect(getBlockLabel("paragraph", {}, "Hello world")).toBe("Hello world");
    expect(getBlockLabel("heading", { level: 2 }, "Profil Pengadilan")).toBe("Heading: Profil Pengadilan");
    expect(getBlockLabel("image", { alt: "Ketua PN", src: "/storage/posts/editor/photo.jpg" })).toBe("Image: Ketua PN");
    expect(getBlockLabel("image", { src: "/storage/posts/editor/photo.jpg" })).toBe("Image: photo.jpg");
    expect(getBlockLabel("table", {})).toBe("Table");
    expect(getBlockLabel("wpAttachment", { fileName: "SOP-PIDANA-2026.pdf" })).toBe("Attachment: SOP-PIDANA-2026.pdf");
  });

  it("includes attachment blocks in the editor outline", () => {
    const outline = buildOutlineFromTiptapJson({
      type: "doc",
      content: [
        {
          type: "wpAttachment",
          attrs: { fileName: "SOP-PIDANA-2026.pdf" },
          content: [{ type: "text", text: "SOP-PIDANA-2026.pdf" }],
        },
      ],
    });

    expect(outline).toHaveLength(1);
    expect(outline[0]).toMatchObject({ type: "wpAttachment", label: "Attachment: SOP-PIDANA-2026.pdf" });
  });

  it("builds a navigable outline from tiptap json", () => {
    const json: JSONContent = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Judul" }] },
        { type: "paragraph", content: [{ type: "text", text: "Isi" }] },
        { type: "image", attrs: { src: "/storage/a.jpg", alt: "Foto" } },
        { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph" }] }] }] },
      ],
    };

    const outline = buildOutlineFromTiptapJson(json);

    expect(outline.map((item) => item.type)).toEqual(["heading", "paragraph", "image", "table", "paragraph"]);
    expect(outline[0]).toMatchObject({ label: "Heading: Judul", depth: 0 });
    expect(outline[2]).toMatchObject({ label: "Image: Foto", depth: 0 });
    expect(outline[4]).toMatchObject({ type: "paragraph", depth: 1 });
  });

  it("builds safe advanced image styles and reset attrs", () => {
    expect(buildSafeImageStyle({ borderRadius: "12px", aspectRatio: "16 / 9", objectFit: "cover", objectPosition: "center" })).toBe("border-radius: 12px; aspect-ratio: 16 / 9; object-fit: cover; object-position: center;");
    expect(buildSafeImageStyle({ borderRadius: "url(javascript:bad)", objectFit: "bad" as never })).toBeUndefined();
    expect(normalizeImagePatch({ href: "https://example.com", target: "_blank" }).rel).toBe("noopener noreferrer");
    expect(resetImageAttrs()).toMatchObject({ class: "alignnone", width: undefined, height: undefined });
  });
});
