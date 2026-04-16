import { Node } from '@tiptap/core';

/**
 * Custom iframe extension for PDF viewer embeds.
 *
 * Uses the same wrapper-div pattern as the YouTube extension:
 * - renderHTML wraps <iframe> in <div data-pdf-embed>
 * - parseHTML matches that same structure
 * This ensures ProseMirror preserves the iframe during insertContent().
 */
export const IframeExtension = Node.create({
  name: 'iframe',

  group: 'block',

  draggable: true,

  addAttributes() {
    return {
      src: { default: null },
      width: { default: null },
      height: { default: null },
      style: { default: null },
      sandbox: { default: null },
      title: { default: null },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-pdf-embed] iframe' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      { 'data-pdf-embed': '' },
      ['iframe', HTMLAttributes],
    ];
  },
});
