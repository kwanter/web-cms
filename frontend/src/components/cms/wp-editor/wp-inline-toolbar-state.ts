import type { Editor } from "@tiptap/react";

// H1 is deliberately absent: the page title already renders as the document's
// single <h1> (`ScreenIntro`), so body content starts at H2.
export const WP_TOOLBAR_HEADING_LEVELS = [2, 3, 4, 5, 6] as const;

export type WpToolbarHeadingLevel = (typeof WP_TOOLBAR_HEADING_LEVELS)[number];

export type WpToolbarBlockType = "paragraph" | `heading-${WpToolbarHeadingLevel}`;

type HeadingReadableEditor = {
  isActive: (name: string, attrs?: { level?: number }) => boolean;
};

export function getWpToolbarBlockType(editor: HeadingReadableEditor): WpToolbarBlockType {
  for (const level of WP_TOOLBAR_HEADING_LEVELS) {
    if (editor.isActive("heading", { level })) return `heading-${level}`;
  }
  return "paragraph";
}

/** Inverse of `getWpToolbarBlockType` for the dropdown's change handler. */
export function getWpToolbarHeadingLevel(value: WpToolbarBlockType): WpToolbarHeadingLevel | null {
  if (value === "paragraph") return null;
  return Number(value.slice("heading-".length)) as WpToolbarHeadingLevel;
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

// ── List outline (nesting depth + numbered start) ───────────
// Nesting itself is ProseMirror behaviour (ListItem binds Tab → sinkListItem,
// Shift-Tab → liftListItem, Enter → splitListItem). The toolbar only needs the
// depth and the ceiling of those commands to enable/disable the buttons.

type ListOutlineReadableEditor = {
  state: {
    selection: {
      $from: { depth: number; node: (depth: number) => { type: { name: string } } };
    };
  };
  can: () => { sinkListItem: (typeOrName: string) => boolean };
  isActive: (name: string) => boolean;
  getAttributes: (name: string) => { start?: number | null };
};

export type WpToolbarListOutline = {
  /** True when the cursor sits inside any bullet/ordered list. */
  inList: boolean;
  /** Number of list levels around the cursor (1 = top level). */
  depth: number;
  /** Tab can nest the item under its previous sibling. */
  canIndent: boolean;
  /** Shift-Tab would truly step out a level (not just unlist the item). */
  canOutdent: boolean;
};

export function getWpToolbarListOutline(editor: ListOutlineReadableEditor): WpToolbarListOutline {
  const { $from } = editor.state.selection;
  let depth = 0;

  for (let level = $from.depth; level > 0; level -= 1) {
    const name = $from.node(level).type.name;
    if (name === "bulletList" || name === "orderedList") depth += 1;
  }

  return {
    inList: depth > 0,
    depth,
    canIndent: depth > 0 && editor.can().sinkListItem("listItem"),
    canOutdent: depth > 1,
  };
}

/**
 * The `start` value of the ordered list around the cursor, or null when the
 * cursor is not inside one. TipTap parses `<ol start>` and renders it back only
 * when it is not 1, so this reads straight from the node attribute.
 */
export function getWpToolbarListStart(editor: ListOutlineReadableEditor): number | null {
  if (!editor.isActive("orderedList")) return null;

  const { start } = editor.getAttributes("orderedList");
  return typeof start === "number" && Number.isInteger(start) && start > 0 ? start : 1;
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
