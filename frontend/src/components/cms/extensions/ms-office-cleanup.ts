// frontend/src/components/cms/extensions/ms-office-cleanup.ts
import { Extension } from "@tiptap/core";

/**
 * Intercepts HTML pasted from Microsoft Office (Word, Excel, Outlook)
 * and strips all proprietary MS markup while preserving structure:
 * headings, paragraphs, lists, tables, inline formatting, links, images.
 */
export const MsOfficeCleanup = Extension.create({
  name: "msOfficeCleanup",

  // transformPastedHTML is a top-level method on Extension
  // Tiptap v3 calls this before parsing pasted HTML into the editor document
  transformPastedHTML(html: string): string {
    // Step 1: Remove Word/Office-specific class attributes (Mso*, WordSection, etc.)
    let cleaned = html.replace(/\s+class="Mso[^"]*"/gi, "");
    cleaned = cleaned.replace(/\s+class="WordSection\d*"/gi, "");

    // Step 2: Remove MS namespace tags and attributes (o:, w:, v:)
    cleaned = cleaned.replace(/<\/?o:[^>]+>/gi, "");         // <o:p> tags
    cleaned = cleaned.replace(/\s+o:\w+="[^"]*"/gi, "");      // o:* attributes
    cleaned = cleaned.replace(/\s+w:\w+="[^"]*"/gi, "");      // w:* attributes
    cleaned = cleaned.replace(/\s+v:\w+="[^"]*"/gi, "");      // v:* attributes
    cleaned = cleaned.replace(/\s+xmlns:o="[^"]*"/gi, "");
    cleaned = cleaned.replace(/\s+xmlns:w="[^"]*"/gi, "");

    // Step 3: Remove Word conditional comments
    cleaned = cleaned.replace(/<!--\[if[^\]]*\]>[\s\S]*?<!\[endif\]-->/gi, "");

    // Step 4: Remove all inline style attributes
    cleaned = cleaned.replace(/\s+style="[^"]*"/gi, "");

    // Step 5: Convert legacy HTML to semantic equivalents
    cleaned = cleaned.replace(/<b\b([^>]*)>/gi, "<strong$1>");    // <b> → <strong>
    cleaned = cleaned.replace(/<\/b>/gi, "</strong>");
    cleaned = cleaned.replace(/<i\b([^>]*)>/gi, "<em$1>");          // <i> → <em>
    cleaned = cleaned.replace(/<\/i>/gi, "</em>");
    cleaned = cleaned.replace(/<u\b([^>]*)>/gi, "<u$1>");          // <u> stays

    // Step 6: Convert Word's <w:numpr> list numbering to plain <ol>/<ul>
    cleaned = cleaned.replace(/<w:numpr[\s\S]*?<\/w:ilfocontent>/gi, "");

    // Step 7: Remove empty or bare spans left over from formatting removal
    cleaned = cleaned.replace(/<span\b([^>]*)>\s*<\/span>/gi, "");

    // Step 8: Remove empty paragraphs Word often leaves behind
    cleaned = cleaned.replace(/<p\b[^>]*>\s*<\/p>/gi, "");

    // Step 9: Strip all remaining MS-XML garbage
    cleaned = cleaned.replace(/<\?xml[^>]*\?>/gi, "");
    cleaned = cleaned.replace(/<![^>]*>/gi, "");

    // Step 10: Handle Excel table paste — strip Excel-specific styling
    cleaned = cleaned.replace(/\s+class="?s\d+"?/gi, "");  // Excel style classes like s42

    return cleaned.trim();
  },
});
