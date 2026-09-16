import type { Mark } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";

export type WpTextCaseMode = "sentence" | "upper" | "lower" | "capitalize" | "toggle";

export const WP_TEXT_CASE_MODES: Array<{ value: WpTextCaseMode; label: string }> = [
  { value: "sentence", label: "Sentence case" },
  { value: "upper", label: "UPPERCASE" },
  { value: "lower", label: "lowercase" },
  { value: "capitalize", label: "Capitalize Each Word" },
  { value: "toggle", label: "tOGGLE cASE" },
];

/** Pure string transforms, unit-tested without an editor. */
export function transformCaseText(text: string, mode: WpTextCaseMode): string {
  switch (mode) {
    case "upper":
      return text.toUpperCase();
    case "lower":
      return text.toLowerCase();
    case "capitalize":
      // Lowercase first so "TeXT" becomes "Text", then raise every word start
      // (a letter that follows a non-letter — start, space, punctuation).
      return text.toLowerCase().replace(
        /(^|[^\p{L}\p{N}])(\p{L})/gu,
        (_match, separator: string, letter: string) => separator + letter.toUpperCase(),
      );
    case "sentence":
      // Lowercase everything, then raise the letter that opens the string or
      // follows sentence punctuation / a line break (\s also covers newlines
      // after . ! ?, the explicit \n arm covers paragraph-style breaks).
      return text.toLowerCase().replace(
        /(^\s*\p{L})|([.!?…]\s+\p{L})|(\n\s*\p{L})/gu,
        (match) => match.toUpperCase(),
      );
    case "toggle":
      return Array.from(text, (ch) =>
        ch !== ch.toLowerCase() ? ch.toLowerCase() : ch.toUpperCase(),
      ).join("");
  }
}

type TextRange = { from: number; to: number; text: string; marks: readonly Mark[] };

/**
 * Rewrite the selected text in place, one transaction (single undo step).
 * Runs per text node so inline marks — bold, links, font family/size —
 * survive: each replacement re-attaches the marks of the original node.
 * Returns false when nothing is selected or nothing would change.
 */
export function applyWpTextCase(editor: Editor, mode: WpTextCaseMode): boolean {
  const { state } = editor;
  const { from, to, empty } = state.selection;
  if (empty) return false;

  const ranges: TextRange[] = [];
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText || !node.text) return;
    const start = Math.max(pos, from);
    const end = Math.min(pos + node.text.length, to);
    if (end <= start) return;
    const slice = node.text.slice(start - pos, end - pos);
    const next = transformCaseText(slice, mode);
    if (next === slice) return;
    ranges.push({ from: start, to: end, text: next, marks: node.marks });
  });

  if (ranges.length === 0) return false;

  const tr = state.tr;
  // Apply last-to-first so earlier offsets stay valid after each replacement.
  for (const range of ranges.reverse()) {
    tr.replaceWith(range.from, range.to, state.schema.text(range.text, range.marks));
  }
  editor.view.dispatch(tr);
  return true;
}
