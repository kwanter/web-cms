import { NodeSelection } from "@tiptap/pm/state";

import type { Editor, JSONContent } from "@tiptap/core";

export type WpImageAttrs = {
  src?: string;
  alt?: string;
  title?: string;
  width?: string | number;
  height?: string | number;
  class?: string;
  style?: string;
  href?: string;
  target?: "_blank" | "_self";
  rel?: string;
  caption?: string;
  aspectRatio?: string;
  objectFit?: "contain" | "cover" | "fill";
  objectPosition?: string;
  borderRadius?: string;
};

export type WpSelectedBlock = {
  id: string;
  type: string;
  label: string;
  level?: number;
  pos: number;
  attrs?: Record<string, unknown>;
  text?: string;
};

export type WpEditorOutlineItem = WpSelectedBlock & {
  depth: number;
};

export type WpLiveEditorState = {
  selectedBlock: WpSelectedBlock | null;
  outline: WpEditorOutlineItem[];
  canUndo: boolean;
  canRedo: boolean;
};

const BLOCK_TYPES = new Set([
  "paragraph",
  "heading",
  "blockquote",
  "bulletList",
  "orderedList",
  "taskList",
  "listItem",
  "image",
  "wpAttachment",
  "table",
  "youtube",
  "codeBlock",
  "horizontalRule",
]);

export function getNodeText(node?: JSONContent): string {
  if (!node) return "";
  if (typeof node.text === "string") return node.text;
  return (node.content ?? []).map(getNodeText).join(" ").replace(/\s+/g, " ").trim();
}

function filenameFromSrc(src?: unknown): string {
  if (typeof src !== "string" || !src) return "";
  try {
    const clean = src.split("?")[0] ?? src;
    return decodeURIComponent(clean.split("/").filter(Boolean).pop() ?? src);
  } catch {
    return src;
  }
}

export function getBlockLabel(type: string, attrs?: Record<string, unknown>, text = ""): string {
  const cleanText = text.trim().replace(/\s+/g, " ");
  const clipped = cleanText.length > 60 ? `${cleanText.slice(0, 57)}...` : cleanText;

  if (type === "heading") return clipped ? `Heading: ${clipped}` : `Heading ${attrs?.level ?? ""}`.trim();
  if (type === "paragraph") return clipped || "Paragraph";
  if (type === "image") {
    const alt = typeof attrs?.alt === "string" ? attrs.alt : "";
    return `Image: ${alt || filenameFromSrc(attrs?.src) || "Untitled"}`;
  }
  if (type === "wpAttachment") {
    const name = typeof attrs?.fileName === "string" ? attrs.fileName.trim() : "";
    return `Attachment: ${name || clipped || "Untitled"}`;
  }
  if (type === "table") return "Table";
  if (type === "bulletList") return "Bullet list";
  if (type === "orderedList") return "Numbered list";
  if (type === "taskList") return "Task list";
  if (type === "listItem") return clipped ? `List item: ${clipped}` : "List item";
  if (type === "blockquote") return clipped ? `Quote: ${clipped}` : "Quote";
  if (type === "youtube") return "YouTube embed";
  if (type === "codeBlock") return "Code block";
  if (type === "horizontalRule") return "Separator";

  return type.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase());
}

export function buildOutlineFromTiptapJson(json: JSONContent | null | undefined): WpEditorOutlineItem[] {
  const items: WpEditorOutlineItem[] = [];
  let index = 0;

  const visit = (node: JSONContent, depth: number, pos: number) => {
    const type = node.type ?? "unknown";
    const attrs = node.attrs as Record<string, unknown> | undefined;
    const text = getNodeText(node);

    if (BLOCK_TYPES.has(type)) {
      items.push({
        id: `${pos}-${type}-${index++}`,
        type,
        label: getBlockLabel(type, attrs, text),
        level: typeof attrs?.level === "number" ? attrs.level : undefined,
        pos,
        attrs,
        text,
        depth,
      });
    }

    let childPos = pos + 1;
    for (const child of node.content ?? []) {
      visit(child, BLOCK_TYPES.has(type) ? depth + 1 : depth, childPos);
      childPos += Math.max(1, getNodeSize(child));
    }
  };

  let pos = 0;
  for (const child of json?.content ?? []) {
    visit(child, 0, pos);
    pos += Math.max(1, getNodeSize(child));
  }

  return items;
}

function getNodeSize(node: JSONContent): number {
  if (!node.content?.length) return 1;
  return 2 + node.content.reduce((sum, child) => sum + getNodeSize(child), 0);
}

export function getSelectedBlock(editor: Editor): WpSelectedBlock | null {
  const { selection } = editor.state;
  const directNode = selection instanceof NodeSelection ? selection.node : null;
  const directPos = selection.from;

  if (directNode && BLOCK_TYPES.has(directNode.type.name)) {
    const attrs = directNode.attrs as Record<string, unknown>;
    const text = directNode.textContent ?? "";
    return {
      id: `${directPos}-${directNode.type.name}`,
      type: directNode.type.name,
      label: getBlockLabel(directNode.type.name, attrs, text),
      level: typeof attrs.level === "number" ? attrs.level : undefined,
      pos: directPos,
      attrs,
      text,
    };
  }

  const { $from } = selection;
  for (let depth = $from.depth; depth >= 0; depth -= 1) {
    const node = $from.node(depth);
    if (!BLOCK_TYPES.has(node.type.name)) continue;
    const pos = depth > 0 ? $from.before(depth) : 0;
    const attrs = node.attrs as Record<string, unknown>;
    const text = node.textContent ?? "";
    return {
      id: `${pos}-${node.type.name}`,
      type: node.type.name,
      label: getBlockLabel(node.type.name, attrs, text),
      level: typeof attrs.level === "number" ? attrs.level : undefined,
      pos,
      attrs,
      text,
    };
  }

  return null;
}

export function buildOutlineFromEditor(editor: Editor): WpEditorOutlineItem[] {
  const items: WpEditorOutlineItem[] = [];
  let index = 0;

  editor.state.doc.descendants((node, pos) => {
    const type = node.type.name;
    if (!BLOCK_TYPES.has(type)) return true;

    const attrs = node.attrs as Record<string, unknown>;
    const text = node.textContent ?? "";
    const depth = editor.state.doc.resolve(Math.min(pos, editor.state.doc.content.size)).depth;

    items.push({
      id: `${pos}-${type}-${index++}`,
      type,
      label: getBlockLabel(type, attrs, text),
      level: typeof attrs.level === "number" ? attrs.level : undefined,
      pos,
      attrs,
      text,
      depth: Math.max(0, depth - 1),
    });

    return true;
  });

  return items;
}

export function getLiveEditorState(editor: Editor): WpLiveEditorState {
  const can = editor.can() as unknown as { undo?: () => boolean; redo?: () => boolean };

  return {
    selectedBlock: getSelectedBlock(editor),
    outline: buildOutlineFromEditor(editor),
    canUndo: can.undo?.() ?? false,
    canRedo: can.redo?.() ?? false,
  };
}
