import { NodeSelection, TextSelection } from "@tiptap/pm/state";

import type { Editor } from "@tiptap/core";

/**
 * Move the top-level block containing the selection anchor one position
 * up/down. The whole move runs in a single transaction so it is exactly one
 * undo step. Returns false when the move is a no-op (first block up, last
 * block down, or the selection is not inside a block).
 */
export function moveWpBlock(editor: Editor, direction: "up" | "down"): boolean {
  const { doc, selection } = editor.state;
  const { $from } = selection;

  // Top-level index of the block containing the selection anchor.
  // - Text cursor inside a block (depth > 0): index(0) is the block.
  // - NodeSelection on a top-level block (image/table/embed, or the sidebar
  //   buttons' setNodeSelection(pos)): indexAfter(0) already points AT that
  //   node — subtracting 1 here moved the preceding block instead.
  // - Depth-0 caret at a boundary: indexAfter(0) - 1 is the block before it.
  const index = $from.depth > 0
    ? $from.index(0)
    : selection instanceof NodeSelection
      ? $from.indexAfter(0)
      : $from.indexAfter(0) - 1;
  if (index < 0 || index >= doc.childCount) return false;

  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= doc.childCount) return false;

  const node = doc.child(index);
  let blockStart = 0;
  for (let i = 0; i < index; i += 1) blockStart += doc.child(i).nodeSize;
  const blockEnd = blockStart + node.nodeSize;

  const targetSize = doc.child(targetIndex).nodeSize;
  const insertAtPre = direction === "up" ? blockStart - targetSize : blockEnd + targetSize;
  const selectionPos = direction === "up" ? blockStart - targetSize : blockStart + targetSize;

  return editor
    .chain()
    .command(({ tr }) => {
      tr.delete(blockStart, blockEnd);
      tr.insert(tr.mapping.map(insertAtPre), node);
      tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(selectionPos + 1, tr.doc.content.size))));
      return true;
    })
    .run();
}

/**
 * TipTap `keyboardShortcuts` entries that move the current block up/down.
 * Values are plain `{ editor }` consumers so they work both as useEditor
 * `keyboardShortcuts` option values and as directly callable unit seams.
 */
export const wpMoveShortcuts: Record<string, (props: { editor: Editor }) => boolean> = {
  "Alt-Shift-ArrowUp": ({ editor }) => moveWpBlock(editor, "up"),
  "Alt-Shift-ArrowDown": ({ editor }) => moveWpBlock(editor, "down"),
};
