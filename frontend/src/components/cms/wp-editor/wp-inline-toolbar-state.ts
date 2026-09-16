import type { Editor } from "@tiptap/react";

export type WpToolbarBlockType = "paragraph" | "heading-2" | "heading-3";

type HeadingReadableEditor = {
  isActive: (name: string, attrs?: { level?: number }) => boolean;
};

export function getWpToolbarBlockType(editor: HeadingReadableEditor): WpToolbarBlockType {
  if (editor.isActive("heading", { level: 2 })) return "heading-2";
  if (editor.isActive("heading", { level: 3 })) return "heading-3";
  return "paragraph";
}

// ── Font family chooser ─────────────────────────────────────
// Web-safe stacks only: they render identically in the editor and on the
// published page without shipping font files.

export const WP_FONT_FAMILIES: Array<{ value: string; label: string }> = [
  { value: "default", label: "Font Default" },
  { value: "'Times New Roman', serif", label: "Times New Roman" },
  { value: "Arial, sans-serif", label: "Arial" },
  { value: "Georgia, serif", label: "Georgia" },
  { value: "Verdana, sans-serif", label: "Verdana" },
  { value: "'Courier New', monospace", label: "Courier New" },
];

type FontReadableEditor = {
  getAttributes: (name: string) => { fontFamily?: string | null };
};

export function getWpToolbarFontFamily(editor: FontReadableEditor): string {
  const fontFamily = editor.getAttributes("textStyle").fontFamily;
  return fontFamily ?? "default";
}

// ── Font size chooser ───────────────────────────────────────
// Pixel sizes only: both the frontend sanitizer and the backend HTML purifier
// allowlist `font-size: Npx`, so anything else would be stripped on save.

export const WP_FONT_SIZES: Array<{ value: string; label: string }> = [
  { value: "12px", label: "12" },
  { value: "14px", label: "14" },
  { value: "16px", label: "16" },
  { value: "18px", label: "18" },
  { value: "20px", label: "20" },
  { value: "24px", label: "24" },
  { value: "32px", label: "32" },
  { value: "40px", label: "40" },
];

type FontSizeReadableEditor = {
  getAttributes: (name: string) => { fontSize?: string | null };
};

export function getWpToolbarFontSize(editor: FontSizeReadableEditor): string {
  const fontSize = editor.getAttributes("textStyle").fontSize;
  return fontSize ?? "default";
}

// ── Duplicate current block ─────────────────────────────────

/**
 * Duplicate the top-level block that contains the cursor (paragraph,
 * heading, table, image, …) and insert the copy right after it.
 */
export function duplicateWpBlock(editor: Editor): boolean {
  const { $from } = editor.state.selection;
  if ($from.depth < 1) return false;

  const node = $from.node(1);
  const after = $from.after(1);

  return editor
    .chain()
    .focus()
    .insertContentAt(after, node.toJSON())
    .run();
}
