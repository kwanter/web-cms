declare module "tiptap-extension-resize-image" {
  import type { Node, HTMLAttributes } from "@tiptap/core";

  interface ImageResizeOptions {
    HTMLAttributes: HTMLAttributes<Record<string, unknown>>;
    minWidth: number;
    maxWidth: number;
    inline: boolean;
    allowBase64: boolean;
  }

  const ImageResize: Node<ImageResizeOptions, any>;
  export { ImageResize };
}
