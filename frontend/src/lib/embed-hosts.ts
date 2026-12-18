/**
 * Canonical iframe hosts shared by CMS mappers, public sanitization, and CSP.
 * `YOUTUBE_EDITOR_INPUT_HOSTS` is broader only for TipTap input syntax; editor
 * input must be normalized to a host in `EMBED_HOSTS` before persistence.
 *
 * Zero imports: this module is loaded by `next.config.ts` at build time.
 */
const YOUTUBE_EMBED_HOSTS: ReadonlySet<string> = new Set([
  "www.youtube.com",
  "youtube.com",
  "www.youtube-nocookie.com",
  "youtube-nocookie.com",
]);

const YOUTUBE_EDITOR_INPUT_HOSTS: ReadonlySet<string> = new Set([
  ...YOUTUBE_EMBED_HOSTS,
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
]);

export const EMBED_HOSTS: ReadonlySet<string> = new Set([
  ...YOUTUBE_EMBED_HOSTS,
  "player.vimeo.com",
]);

export function isYoutubeEmbedSrc(src: string | undefined): src is string {
  if (!src) return false;

  try {
    const url = new URL(src.startsWith("//") ? `https:${src}` : src);
    return url.protocol === "https:"
      && YOUTUBE_EMBED_HOSTS.has(url.hostname.toLowerCase())
      && /^\/embed\/[\w-]+\/?$/.test(url.pathname);
  } catch {
    return false;
  }
}

/**
 * Canonical, privacy-enhanced host for a validated YouTube embed.
 *
 * `www.youtube-nocookie.com` stores no tracking cookie until the visitor
 * actually plays, which is also why browsers stop logging the cross-site
 * `__Secure-YEC` rejection for these frames. Anything that is not a YouTube
 * embed URL is returned unchanged, so callers can map blindly.
 */
export function toPrivacyEnhancedYoutubeEmbed(src: string | undefined): string | undefined {
  if (!isYoutubeEmbedSrc(src)) return src;

  const url = new URL(src.startsWith("//") ? `https:${src}` : src);
  url.hostname = "www.youtube-nocookie.com";
  return url.toString();
}

export function youtubePlayerUrl(value: string | null): string | undefined {
  if (!value || !isYoutubeEditorInputHost(value)) return;
  const url = new URL(value.startsWith("//") ? `https:${value}` : value);
  const id = url.hostname === "youtu.be"
    ? url.pathname.slice(1)
    : url.pathname === "/watch"
      ? url.searchParams.get("v")
      : url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)\/?$/)?.[1];
  if (id && /^[\w-]{11}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
}

export function isYoutubeEditorInputHost(src: string | undefined): boolean {
  if (!src) return false;

  try {
    const url = new URL(src.startsWith("//") ? `https:${src}` : src);
    return url.protocol === "https:"
      && !url.username
      && !url.password
      && !url.port
      && YOUTUBE_EDITOR_INPUT_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}
