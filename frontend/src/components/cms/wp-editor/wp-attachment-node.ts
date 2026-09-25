import { Node, mergeAttributes } from "@tiptap/core";

/** Preserves the semantic attachment block while it is edited in TipTap. */
export const WpAttachmentNode = Node.create({
  name: "wpAttachment",
  content: "inline*",
  group: "block",
  defining: true,
  isolating: true,

  addAttributes() {
    return {
      // spec-feature-pdf-viewer-toggle §3.2 REQ-005: absence must survive
      // round-trips so unmarked blocks inherit the document-level toggle.
      // "1"/"0" remain explicit viewer/card overrides.
      pdfEmbed: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-pdf-embed"),
        renderHTML: (attributes: { pdfEmbed?: string | null }) =>
          attributes.pdfEmbed ? { "data-pdf-embed": attributes.pdfEmbed } : {},
      },
      fileName: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-file-name"),
        renderHTML: (attributes: { fileName?: string | null }) =>
          attributes.fileName ? { "data-file-name": attributes.fileName } : {},
      },
      fileSize: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-file-size"),
        renderHTML: (attributes: { fileSize?: string | null }) =>
          attributes.fileSize ? { "data-file-size": attributes.fileSize } : {},
      },
      fileMime: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-file-mime"),
        renderHTML: (attributes: { fileMime?: string | null }) =>
          attributes.fileMime ? { "data-file-mime": attributes.fileMime } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "div.wp-attachment" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes({ class: "wp-attachment" }, HTMLAttributes), 0];
  },
});
