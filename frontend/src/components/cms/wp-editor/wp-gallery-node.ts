import { Node } from "@tiptap/core";

type GalleryColumns = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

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

export const WpGalleryItem = Node.create({
  name: "wpGalleryItem",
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
