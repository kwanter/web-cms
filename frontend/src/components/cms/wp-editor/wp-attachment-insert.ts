import { NodeSelection } from "@tiptap/pm/state";

import { attachmentHtml } from "@/lib/attachment";

import type { WpAttachmentInsertValue } from "@/lib/attachment";
import type { Editor } from "@tiptap/core";

function attachmentInsertionPosition(editor: Editor): number {
  const { selection } = editor.state;
  if (selection instanceof NodeSelection) return selection.to;

  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type.name !== "wpTabPanel") continue;

    const panelChildDepth = depth + 1;
    return $from.depth >= panelChildDepth
      ? $from.after(panelChildDepth)
      : $from.end(depth);
  }

  return $from.depth > 0 ? $from.after(1) : selection.to;
}

/** Insert an attachment after the active block without escaping a tabs panel. */
export function insertAttachmentAfterActiveBlock(editor: Editor, value: WpAttachmentInsertValue): boolean {
  const position = attachmentInsertionPosition(editor);
  return editor.chain().focus().insertContentAt(position, attachmentHtml(value)).run();
}
