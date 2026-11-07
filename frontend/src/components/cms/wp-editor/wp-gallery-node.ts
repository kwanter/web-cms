import { Node } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";

import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";

type GalleryColumns = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** Structural image input shared by the insert dialog and canvas editing. */
export type GalleryImageInput = {
  src: string;
  alt?: string;
};

export type GalleryEditInitial = {
  images: GalleryImageInput[];
  columns: string;
};

/**
 * The wpGallery node that contains the current selection, if any, together
 * with the position it starts at (usable for insertContentAt replacement).
 */
export function getActiveGalleryRange(editor: Editor | null): { from: number; node: ProseMirrorNode } | null {
  if (!editor?.state) return null;
  const selection = editor.state.selection;
  // A NodeSelection sitting exactly on the gallery (block-list path) counts.
  if (selection instanceof NodeSelection && selection.node.type.name === "wpGallery") {
    return { from: selection.from, node: selection.node };
  }
  const { $from } = selection;
  for (let depth = $from.depth; depth >= 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name === "wpGallery") {
      return { from: $from.before(depth), node };
    }
  }
  return null;
}

/** Flatten an existing gallery node into plain image inputs (per item). */
export function getGalleryImages(node: ProseMirrorNode): GalleryImageInput[] {
  const images: GalleryImageInput[] = [];
  node.descendants((child: ProseMirrorNode) => {
    if (child.type.name !== "wpGalleryItem") return;
    const image = child.firstChild;
    if (image && image.type.name === "image") {
      images.push({ src: String(image.attrs.src ?? ""), alt: String(image.attrs.alt ?? "") });
    }
  });
  return images;
}

/**
 * Rebuild a wpGallery JSON node from an edited image list. Items whose `src`
 * survives the edit keep their original node JSON — including per-image
 * captions — so removing one image never destroys its siblings' captions.
 */
export function buildGalleryNodeJson(
  images: GalleryImageInput[],
  columns: string,
  existingNode: ProseMirrorNode | null,
): Record<string, unknown> {
  const reusable = new Map<string, Record<string, unknown>>();
  let galleryCaption: Record<string, unknown> | null = null;
  existingNode?.forEach((child: ProseMirrorNode) => {
    if (child.type.name === "wpGalleryCaption") {
      // Direct child = the gallery-level caption. Per-item captions live
      // inside wpGalleryItem nodes and ride along through item reuse.
      galleryCaption = child.toJSON();
      return;
    }
    if (child.type.name === "wpGalleryItem") {
      const image = child.firstChild;
      if (image && image.type.name === "image") {
        reusable.set(String(image.attrs.src ?? ""), child.toJSON());
      }
    }
  });

  const items = images.map((image) => reusable.get(image.src) ?? {
    type: "wpGalleryItem",
    content: [{ type: "image", attrs: { src: image.src, alt: image.alt ?? "" } }],
  });
  if (galleryCaption) items.push(galleryCaption);

  return {
    type: "wpGallery",
    attrs: { columns: Number(columns) || 3 },
    content: items,
  };
}


function normalizeGalleryColumns(value: unknown): GalleryColumns {
  const columns = Number(value);
  return Number.isInteger(columns) && columns >= 1 && columns <= 8 ? columns as GalleryColumns : 3;
}

function parseGalleryColumns(element: HTMLElement): GalleryColumns {
  const match = /\bcolumns-(\d+)\b/.exec(element.getAttribute("class") ?? "");
  return normalizeGalleryColumns(match?.[1]);
}

export const WpGalleryCaption = Node.create({
  name: "wpGalleryCaption",
  content: "inline*",

  parseHTML() {
    return [
      { tag: "figure.wp-block-image > figcaption" },
      { tag: "figure.wp-block-gallery > figcaption" },
    ];
  },

  renderHTML() {
    return ["figcaption", 0];
  },
});

// A `figure.wp-block-image` is also the standalone image block shipped by
// WordPress and by this editor's own insert dialog. Without `group: "block"`
// the item is only valid inside `wpGallery`, so ProseMirror auto-wraps every
// standalone image into a default 3-column gallery — which then renders the
// image in one grid track and pins `width: 100%` on it, overriding the
// author's width/height. Keeping the item a block lets a lone figure stand on
// its own and still nest inside a real `wpGallery`.
export const WpGalleryItem = Node.create({
  name: "wpGalleryItem",
  group: "block",
  content: "image wpGalleryCaption?",

  addAttributes() {
    return {
      class: {
        default: "wp-block-image",
        parseHTML: (element: HTMLElement) => element.getAttribute("class") ?? "wp-block-image",
        renderHTML: (attributes) => ({ class: attributes.class || "wp-block-image" }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "figure.wp-block-image" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["figure", HTMLAttributes, 0];
  },
});

export const WpGallery = Node.create({
  name: "wpGallery",
  group: "block",
  content: "(wpGalleryItem | image)+ wpGalleryCaption?",

  addAttributes() {
    return {
      columns: {
        default: 3,
        parseHTML: parseGalleryColumns,
        renderHTML: (attributes) => ({
          class: `wp-block-gallery columns-${normalizeGalleryColumns(attributes.columns)}`,
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "figure.wp-block-gallery" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["figure", HTMLAttributes, 0];
  },
});
