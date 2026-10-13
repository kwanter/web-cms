import { buildImageStyle } from "@/lib/image-style";

import type { WpImageAttrs } from "./wp-editor-state";

export const IMAGE_ALIGNMENTS = ["alignnone", "alignleft", "aligncenter", "alignright", "alignwide", "alignfull"] as const;
export type ImageAlignment = typeof IMAGE_ALIGNMENTS[number];

export const IMAGE_SIZE_PRESETS = {
  thumbnail: { label: "Thumb", width: "150" },
  medium: { label: "Medium", width: "300" },
  large: { label: "Large", width: "1024" },
  full: { label: "Full", width: "", height: "" },
} as const;

export const IMAGE_RADIUS_PRESETS = [
  { label: "None", value: "0px" },
  { label: "Soft", value: "8px" },
  { label: "Round", value: "16px" },
  { label: "Pill", value: "9999px" },
] as const;

export const IMAGE_ASPECT_RATIOS = [
  { label: "Auto", value: "" },
  { label: "1:1", value: "1 / 1" },
  { label: "4:3", value: "4 / 3" },
  { label: "16:9", value: "16 / 9" },
  { label: "3:2", value: "3 / 2" },
  { label: "3:4", value: "3 / 4" },
  { label: "2:3", value: "2 / 3" },
] as const;

export const IMAGE_OBJECT_POSITIONS = ["center", "top", "bottom", "left", "right"] as const;

export function buildSafeImageStyle(attrs: WpImageAttrs): string | undefined {
  return buildImageStyle({
    borderRadius: attrs.borderRadius,
    aspectRatio: attrs.aspectRatio,
    objectFit: attrs.objectFit,
    objectPosition: attrs.objectPosition,
  });
}

export function normalizeImagePatch(attrs: WpImageAttrs): WpImageAttrs {
  const next: WpImageAttrs = { ...attrs };
  if (next.target === "_blank") next.rel = "noopener noreferrer";
  if (next.target === "_self") next.rel = undefined;
  next.style = buildSafeImageStyle(next);
  return next;
}

export function resetImageAttrs(): WpImageAttrs {
  return {
    width: undefined,
    height: undefined,
    class: "alignnone",
    href: undefined,
    target: undefined,
    rel: undefined,
    style: undefined,
    caption: undefined,
    aspectRatio: undefined,
    objectFit: undefined,
    objectPosition: undefined,
    borderRadius: undefined,
  };
}
