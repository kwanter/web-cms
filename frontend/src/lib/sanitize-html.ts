import sanitize from 'sanitize-html';

import { toBreakableText } from './cms-mappers/text-utils';
import { EMBED_HOSTS, isYoutubeEmbedSrc } from './embed-hosts';
import { buildImageStyle, mergeImageStyle } from './image-style';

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

// The host LIST is shared (lib/embed-hosts.ts); the https-only scheme policy
// stays local — iframes are held to a stricter bar than mapper hrefs.
function isAllowedIframeSrc(src: string | undefined): boolean {
    // Require an absolute URL after // normalization. Browsers can resolve https:/host as a local path.
    if (!src || !/^https:\/\//i.test(src)) return false;

    try {
        const url = new URL(src);
        return !url.username && !url.password && !url.port && EMBED_HOSTS.has(url.hostname);
    } catch {
        return false;
    }
}

// The editor persists crop/style choices as data-* attributes because the
// backend purifier drops the matching inline style declarations on save. The
// render path rebuilds them here so a published photo keeps the author's
// aspect ratio / object-fit / radius instead of falling back to its natural
// ratio (which makes staff grids uneven).
function withImageStyle(attribs: Record<string, string>): Record<string, string> {
    const generated = buildImageStyle({
        aspectRatio: attribs['data-aspect-ratio'],
        objectFit: attribs['data-object-fit'],
        objectPosition: attribs['data-object-position'],
        borderRadius: attribs['data-border-radius'],
    });
    const style = mergeImageStyle(attribs.style, generated);

    return style ? { ...attribs, style } : attribs;
}

export function sanitizeHtml(dirty: string | null | undefined): string {
    if (!dirty) return "";

    // textFilter sees only the immediate parent, including spans inside code.
    let verbatimDepth = 0;
    const clean = sanitize(dirty, {
        allowedTags: ALLOWED_TAGS,
        onOpenTag(tag) {
            if (tag === 'pre' || tag === 'code') verbatimDepth++;
        },
        onCloseTag(tag) {
            if (tag === 'pre' || tag === 'code') verbatimDepth--;
        },
        textFilter: (text) => verbatimDepth > 0 ? text : toBreakableText(text),
        allowedAttributes: {
            'a': ['href', 'target', 'title', 'rel', 'class', 'style'],
            'div': ['data-youtube-video'],
            'iframe': ['src', 'width', 'height', 'style', 'title', 'allow', 'allowfullscreen', 'frameborder', 'sandbox', 'referrerpolicy'],
            'img': ['src', 'alt', 'title', 'width', 'height', 'loading', 'style', 'class', 'data-href', 'data-target', 'data-rel', 'data-caption', 'data-aspect-ratio', 'data-object-fit', 'data-object-position', 'data-border-radius'],
            'ol': ['start', 'type'],
            'table': ['class', 'style', 'width', 'height'],
            'col': ['class', 'style', 'span', 'width'],
            'th': ['class', 'style', 'colspan', 'rowspan', 'width', 'height'],
            'td': ['class', 'style', 'colspan', 'rowspan', 'width', 'height'],
            '*': ['class', 'id', 'title', 'style', 'data-pdf-embed', 'data-file-name', 'data-file-size', 'data-file-mime', 'data-tabs', 'data-title', 'containerstyle', 'wrapperstyle'],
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
                'height': [/^\d+(\.\d+)?px$/],
                'object-fit': [/^(contain|cover|fill)$/],
                'object-position': [/^(center|top|bottom|left|right)$/],
            },
        },
        transformTags: {
            iframe: (_tagName, attribs) => {
                const src = attribs.src?.startsWith("//") ? `https:${attribs.src}` : attribs.src;
                const isYoutube = isYoutubeEmbedSrc(src);

                return {
                    tagName: "iframe",
                    attribs: {
                        ...attribs,
                        ...(src === undefined ? {} : { src }),
                        // YouTube needs its own origin for Cache Storage and the site origin for player identification.
                        sandbox: isYoutube
                            ? "allow-scripts allow-presentation allow-same-origin"
                            : "allow-scripts allow-presentation",
                        referrerpolicy: isYoutube
                            ? "strict-origin-when-cross-origin"
                            : "no-referrer",
                    },
                };
            },
            img: (tagName, attribs) => ({
                tagName,
                attribs: withImageStyle(attribs),
            }),
        },
        exclusiveFilter: (frame) => frame.tag === "iframe" && !isAllowedIframeSrc(frame.attribs.src),
        allowVulnerableTags: false,
    });

    // Only serialized tags remain literal here. Wrap before mount so embeds never move.
    return clean
        .replace(/<table(?=[ >])/g, '<div class="article-table-scroll"><table')
        .replaceAll('</table>', '</table></div>');
}
