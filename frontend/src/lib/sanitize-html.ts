import sanitize from 'sanitize-html';

const ALLOWED_TAGS = [
    "a", "abbr", "address", "article", "aside", "b", "blockquote", "br", "button",
    "caption", "cite", "code", "col", "dd", "details", "div", "dl", "dt", "em",
    "h1", "h2", "h3", "h4", "h5", "h6", "i", "iframe",
    "img", "ins", "kbd", "label", "legend", "li",
    "line", "main", "mark", "nav", "ol",
    "p", "path", "polyline", "pre", "q", "section",
    "span", "strong", "sub", "sup", "svg",
    "table", "tbody", "time", "ul", "video",
];

export function sanitizeHtml(dirty: string | null | undefined): string {
    if (!dirty) return "";

    return sanitize(dirty, {
        allowedTags: ALLOWED_TAGS,
        allowedAttributes: {
            'a': ['href', 'target', 'title'],
            'iframe': ['src', 'width', 'height', 'style', 'title', 'allow', 'allowfullscreen', 'frameborder', 'sandbox'],
            'img': ['src', 'alt', 'width', 'height', 'loading', 'style'],
            '*': ['class', 'id', 'title', 'style', 'data-pdf-embed', 'containerstyle', 'wrapperstyle'],
        },
        allowedStyles: {
            '*': {
                // Allow all CSS properties and values
                '*': [/.*/],
            },
        },
        allowVulnerableTags: false,
    });
}
