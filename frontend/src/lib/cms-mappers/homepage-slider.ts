import { resolveBrowserMediaUrl } from "@/lib/api-config";

import type {
  ApiHomepageResponse,
  ApiHomepageSlide,
  HomepageSliderItem,
  HomepageSliderSection,
} from "@/lib/cms-types";

function hasUnsafeUrlCharacters(value: string): boolean {
  return value.includes("\\")
    || Array.from(value).some((character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127)
    || /%(?![0-9a-f]{2})/i.test(value);
}

function safeDestination(value: string | null | undefined): string | null {
  if (!value || hasUnsafeUrlCharacters(value)) return null;
  if (value.startsWith("/")) return value.startsWith("//") ? null : value;
  if (!/^https?:\/\/[^/?#]/i.test(value)) return null;

  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password ? value : null;
  } catch {
    return null;
  }
}

function mapSlide(slide: ApiHomepageSlide): HomepageSliderItem | null {
  const source = slide.image_url;
  if (!source || hasUnsafeUrlCharacters(source)) return null;
  // Validate schemes before the resolver can turn a bare input into a storage path.
  if (/^[a-z][a-z\d+.-]*:/i.test(source) && !safeDestination(source)) return null;
  const imageUrl = safeDestination(resolveBrowserMediaUrl(source));
  if (!imageUrl) return null;

  const buttonUrl = safeDestination(slide.button_url);
  const hasButton = Boolean(buttonUrl && slide.button_label?.trim());

  return {
    id: slide.id,
    imageUrl,
    imageAlt: slide.image_alt,
    title: slide.title,
    description: slide.description,
    buttonLabel: hasButton ? slide.button_label : null,
    buttonUrl: hasButton ? buttonUrl : null,
  };
}

export function mapHomepageSliderSection(
  homepage: ApiHomepageResponse | null,
): HomepageSliderSection {
  return {
    autoplay: homepage?.homepage_slider?.autoplay ?? false,
    intervalMs: homepage?.homepage_slider?.interval_ms ?? 6000,
    items: (homepage?.homepage_slider?.items ?? [])
      .map(mapSlide)
      .filter((item): item is HomepageSliderItem => item !== null),
  };
}
