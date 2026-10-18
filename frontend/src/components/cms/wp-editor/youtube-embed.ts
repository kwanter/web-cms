import { getEmbedUrlFromYoutubeUrl, isValidYoutubeUrl } from "@tiptap/extension-youtube";

import { isYoutubeEmbedSrc, isYoutubeEditorInputHost } from "@/lib/embed-hosts";

function normalizeYoutubeInputUrl(src: string): string | undefined {
  const trimmedSrc = src.trim();
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(trimmedSrc);
  const candidate = trimmedSrc.startsWith("//")
    ? `https:${trimmedSrc}`
    : hasScheme
      ? trimmedSrc
      : `https://${trimmedSrc}`;

  try {
    const url = new URL(candidate);
    if (url.protocol === "http:") url.protocol = "https:";
    const inputUrl = url.toString();
    return isYoutubeEditorInputHost(inputUrl) ? inputUrl : undefined;
  } catch {
    return undefined;
  }
}

function parseYoutubeTimestamp(value: string | null): number | undefined {
  if (!value) return undefined;

  const trimmedValue = value.trim();
  if (/^\d+$/.test(trimmedValue)) {
    const seconds = Number(trimmedValue);
    return Number.isSafeInteger(seconds) ? seconds : undefined;
  }

  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(trimmedValue);
  if (!match || !match.slice(1).some(Boolean)) return undefined;

  const [hours, minutes, seconds] = match.slice(1).map((part) => Number(part ?? 0));
  const totalSeconds = hours * 3600 + minutes * 60 + seconds;
  return Number.isSafeInteger(totalSeconds) ? totalSeconds : undefined;
}

function normalizeYoutubeEmbedSrc(src: string | undefined): string | undefined {
  if (!src) return undefined;

  try {
    const url = new URL(src);
    if (!isYoutubeEditorInputHost(url.toString()) || !/^\/embed\/[\w-]+\/?$/.test(url.pathname)) {
      return undefined;
    }

    url.hostname = "www.youtube-nocookie.com";
    return url.toString();
  } catch {
    return undefined;
  }
}

/** Return only canonical embeds accepted by backend and public host allowlists. */
export function canonicalYoutubeEmbedSrc(src: string | undefined, startAt = 0): string | undefined {
  if (!src) return undefined;

  const inputUrl = normalizeYoutubeInputUrl(src);
  if (!inputUrl || !isValidYoutubeUrl(inputUrl)) return undefined;

  let resolvedStartAt = Number.isSafeInteger(startAt) && startAt > 0 ? startAt : undefined;
  try {
    const input = new URL(inputUrl);
    resolvedStartAt ??= parseYoutubeTimestamp(input.searchParams.get("start") || input.searchParams.get("t"));
  } catch {
    return undefined;
  }

  const embedSrc = normalizeYoutubeEmbedSrc(inputUrl)
    ?? getEmbedUrlFromYoutubeUrl({ url: inputUrl, nocookie: true, controls: true, rel: 1, startAt: resolvedStartAt });
  if (!embedSrc) return undefined;

  try {
    const canonicalUrl = new URL(embedSrc);
    canonicalUrl.searchParams.delete("start");
    canonicalUrl.searchParams.delete("t");
    if (resolvedStartAt && resolvedStartAt > 0) canonicalUrl.searchParams.set("start", String(resolvedStartAt));
    const canonicalSrc = canonicalUrl.toString();
    return isYoutubeEmbedSrc(canonicalSrc) ? canonicalSrc : undefined;
  } catch {
    return undefined;
  }
}
