export type WpToolbarBlockType = "paragraph" | "heading-2" | "heading-3";

type HeadingReadableEditor = {
  isActive: (name: string, attrs?: { level?: number }) => boolean;
};

export function getWpToolbarBlockType(editor: HeadingReadableEditor): WpToolbarBlockType {
  if (editor.isActive("heading", { level: 2 })) return "heading-2";
  if (editor.isActive("heading", { level: 3 })) return "heading-3";
  return "paragraph";
}
