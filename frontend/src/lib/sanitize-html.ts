import sanitize from 'sanitize-html';

const ALLOWED_TAGS = [
    "a", "abbr", "address", "article", "aside", "b", "blockquote", "br", "button",
    "caption", "cite", "code", "col", "dd", "details", "div", "dl", "dt", "em",
    "figcaption", "figure",
    "h1", "h2", "h3", "h4", "h5", "h6", "i", "iframe",
    "img", "ins", "kbd", "label", "legend", "li",
    "line", "main", "mark", "nav", "ol",
    "p", "path", "polyline", "pre", "q", "section",
    "span", "strong", "sub", "sup", "svg",
    "table", "tbody", "td", "tfoot", "th", "thead", "time", "tr", "ul", "video",
];

const ALLOWED_IFRAME_HOSTS = new Set([
    "www.youtube.com",
    "youtube.com",
    "www.youtube-nocookie.com",
    "youtube-nocookie.com",
    "player.vimeo.com",
]);

function isAllowedIframeSrc(src: string | undefined): boolean {
    if (!src) return false;

    try {
        const url = new URL(src);
        return url.protocol === "https:" && ALLOWED_IFRAME_HOSTS.has(url.hostname.toLowerCase());
    } catch {
        return false;
    }
}

export function sanitizeHtml(dirty: string | null | undefined): string {
    if (!dirty) return "";

    return sanitize(dirty, {
        allowedTags: ALLOWED_TAGS,
        allowedAttributes: {
            'a': ['href', 'target', 'title', 'rel', 'class', 'style'],
            'iframe': ['src', 'width', 'height', 'style', 'title', 'allow', 'allowfullscreen', 'frameborder', 'sandbox', 'referrerpolicy'],
            'img': ['src', 'alt', 'title', 'width', 'height', 'loading', 'style', 'class', 'data-href', 'data-target', 'data-rel', 'data-caption', 'data-aspect-ratio', 'data-object-fit', 'data-object-position', 'data-border-radius'],
            'table': ['class', 'style', 'width', 'height'],
            'col': ['class', 'style', 'span', 'width'],
            'th': ['class', 'style', 'colspan', 'rowspan', 'width', 'height'],
            'td': ['class', 'style', 'colspan', 'rowspan', 'width', 'height'],
            '*': ['class', 'id', 'title', 'style', 'data-pdf-embed', 'containerstyle', 'wrapperstyle'],
        },
        allowedStyles: {
            '*': {
                'color': [/^#[0-9a-f]{3,6}$/i, /^rgb\(/],
                'background-color': [/^#[0-9a-f]{3,6}$/i, /^rgb\(/],
                'text-align': [/^(left|right|center|justify)$/],
                'font-size': [/^\d+px$/],
                'font-weight': [/^(normal|bold|\d{3})$/],
                'margin': [/^\d+px$/],
                'padding': [/^\d+px$/],
                'border-radius': [/^\d+(\.\d+)?(px|rem|em|%)$/],
                'aspect-ratio': [/^\d+(\.\d+)?\s*\/\s*\d+(\.\d+)?$/],
                'object-fit': [/^(contain|cover|fill)$/],
                'object-position': [/^(center|top|bottom|left|right)$/],
            },
        },
        transformTags: {
            iframe: (_tagName, attribs) => ({
                tagName: "iframe",
                attribs: {
                    ...attribs,
                    sandbox: "allow-scripts allow-same-origin allow-presentation",
                    referrerpolicy: "no-referrer",
                },
            }),
        },
        exclusiveFilter: (frame) => frame.tag === "iframe" && !isAllowedIframeSrc(frame.attribs.src),
        allowVulnerableTags: false,
    });
}
