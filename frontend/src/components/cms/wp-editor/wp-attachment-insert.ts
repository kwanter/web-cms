import { NodeSelection } from "@tiptap/pm/state";

import { attachmentHtml } from "@/lib/attachment";

import type { WpAttachmentInsertValue } from "@/lib/attachment";
import type { Editor } from "@tiptap/core";

/** Insert an attachment as a new top-level block after the active block. */
export function insertAttachmentAfterActiveBlock(editor: Editor, value: WpAttachmentInsertValue): boolean {
  const { selection } = editor.state;
  const position = selection instanceof NodeSelection
    ? selection.to
    : selection.$from.depth > 0
      ? selection.$from.after(1)
      : selection.to;

  return editor.chain().focus().insertContentAt(position, attachmentHtml(value)).run();
}
