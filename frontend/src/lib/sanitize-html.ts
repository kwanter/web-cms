import DOMPurify from "isomorphic-dompurify";

// DOMPurify v3 rejects attributes containing "style" in their name.
// Force-allow the custom attributes used by tiptap-extension-resize-image.
DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
    if (data.attrName === 'containerstyle' || data.attrName === 'wrapperstyle') {
        data.forceKeepAttr = true;
        data.keepAttr = true;
    }
});

const ALLOWED_TAGS = [
    "a", "abbr", "address", "article", "aside", "b", "blockquote", "br", "button",
    "caption", "cite", "code", "col", "dd", "details", "div", "dl", "dt", "em",
    "h1", "h2", "h3", "h4", "h5", "h6", "i", "iframe",
    "img", "ins", "kbd", "label", "legend", "li",
    "main", "mark", "nav", "ol",
    "p", "pre", "q", "section",
    "span", "strong", "sub", "sup",
    "table", "tbody", "time", "ul", "video",
];

const ALLOWED_ATTR = [
    "href", "target", "alt", "class", "id", "title", "width", "height",
    "loading", "allow", "allowfullscreen", "frameborder",
    "style", "src",
    "containerstyle", "wrapperstyle",
];

export function sanitizeHtml(dirty: string | null | undefined): string {
    if (!dirty) return "";

    return DOMPurify.sanitize(dirty, {
        ALLOWED_TAGS,
        ALLOWED_ATTR,
        ADD_ATTR: ["data-src", "src"],
    });
}
