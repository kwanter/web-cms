import { Extension, type Extensions } from "@tiptap/core";
import CharacterCount from "@tiptap/extension-character-count";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { Table } from "@tiptap/extension-table";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import { TableRow } from "@tiptap/extension-table-row";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import Typography from "@tiptap/extension-typography";
import Underline from "@tiptap/extension-underline";
import Youtube from "@tiptap/extension-youtube";
import { Plugin, NodeSelection } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import css from "highlight.js/lib/languages/css";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import php from "highlight.js/lib/languages/php";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import { createLowlight } from "lowlight";
import { ImageResize } from "tiptap-extension-resize-image";

import { IframeExtension } from "@/components/cms/extensions/iframe";
import { MsOfficeCleanup } from "@/components/cms/extensions/ms-office-cleanup";

const lowlight = createLowlight();
lowlight.register("javascript", javascript);
lowlight.register("typescript", typescript);
lowlight.register("css", css);
lowlight.register("html", xml);
lowlight.register("xml", xml);
lowlight.register("sql", sql);
lowlight.register("json", json);
lowlight.register("php", php);

// Allow <iframe> for PDF embed viewer in the editor content
// Note: Do NOT add sandbox attribute — Chrome blocks its built-in PDF viewer
// in sandboxed iframes, even with allow-scripts allow-same-origin.
// The IframeExtension controls iframe support in the editor.

/**
 * Tiptap extension that converts clicks on image nodes into NodeSelections.
 * Uses mousedown (not mouseup) so the NodeSelection is set before ProseMirror's
 * default click handling creates a TextSelection. posAtCoords reliably maps the
 * click coordinates to a document position for both inline and block images.
 */
const ImageNodeSelection = Extension.create({
  name: "imageNodeSelection",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            mousedown(view, event) {
              // Only handle left-click (button 0)
              if (event.button !== 0) return false;

              const coords = { left: event.clientX, top: event.clientY };
              const resolved = view.posAtCoords(coords);
              if (!resolved) return false;

              const $pos = view.state.doc.resolve(resolved.pos);
              const node = $pos.node();

              // Direct hit on an image node
              if (node.type.name === "image") {
                const sel = NodeSelection.create(view.state.doc, resolved.pos);
                if (!view.state.selection.eq(sel)) {
                  view.dispatch(view.state.tr.setSelection(sel));
                }
                return false;
              }

              // Cursor landed inside an image node (e.g. click on the closing edge)
              if ($pos.parent.type.name === "image") {
                const sel = NodeSelection.create(view.state.doc, $pos.before());
                if (!view.state.selection.eq(sel)) {
                  view.dispatch(view.state.tr.setSelection(sel));
                }
                return false;
              }

              return false;
            },
          },
        },
      }),
    ];
  },
});

export const TEXT_COLORS = [
  "#000000", "#FFFFFF", "#E53935", "#D81B60", "#8E24AA", "#5E35B1",
  "#3949AB", "#1E88E5", "#039BE5", "#00ACC1", "#00897B", "#43A047",
  "#7CB342", "#C0CA33", "#FDD835", "#FFB300", "#FB8C00", "#F4511E",
  "#6D4C41", "#546E7A",
];

export const HIGHLIGHT_COLORS = [
  "#FFFF00", "#FFEB3B", "#FFF59D", "#FF9800", "#FF5722", "#F44336",
  "#E91E63", "#9C27B0", "#673AB7", "#3F51B5", "#2196F3", "#03A9F4",
  "#00BCD4", "#009688", "#4CAF50", "#8BC34A", "#CDDC39", "#FFC107", "#FF9800",
];

/**
 * Builds the Tiptap extensions array for the rich-text editor.
 * `placeholder` is the only per-instance value; everything else is static config.
 */
export function createEditorExtensions(placeholder: string): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      codeBlock: false,
    }),
    Placeholder.configure({ placeholder }),
    Link.configure({
      openOnClick: false,
      // AUD-47: restrict link schemes — javascript:/data: hrefs are author
      // self-XSS and are stripped at render anyway.
      protocols: ["http", "https", "mailto", "tel"],
      HTMLAttributes: {
        class: "text-primary underline cursor-pointer",
      },
    }),
    Image.configure({
      inline: false,
      allowBase64: false,
    }),
    ImageResize.configure({
      minWidth: 50,
      maxWidth: 800,
    }),
    TextAlign.configure({
      types: ["heading", "paragraph"],
    }),
    Underline,
    Typography,
    Highlight.configure({ multicolor: true }),
    TextStyle,
    Color,
    Subscript,
    Superscript,
    TaskList,
    TaskItem.configure({ nested: true }),
    Table.configure({ resizable: true }),
    TableRow,
    TableHeader,
    TableCell,
    Youtube.configure({
      controls: true,
      nocookie: true,
      width: 640,
      height: 360,
    }),
    CharacterCount,
    CodeBlockLowlight.configure({
      lowlight,
      defaultLanguage: "html",
      HTMLAttributes: {
        class: "not-prose bg-muted rounded-md p-4 my-2 overflow-x-auto text-sm",
      },
    }),
    MsOfficeCleanup,
    IframeExtension,
    ImageNodeSelection,
  ];
}
