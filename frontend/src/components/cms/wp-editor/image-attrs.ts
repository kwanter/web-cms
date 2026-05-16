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
] as const;

export const IMAGE_OBJECT_POSITIONS = ["center", "top", "bottom", "left", "right"] as const;

function cssLength(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return `${value}px`;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^\d+(\.\d+)?(px|%|rem|em|vw|vh)?$/.test(trimmed)) return /^\d+(\.\d+)?$/.test(trimmed) ? `${trimmed}px` : trimmed;
  return undefined;
}

function safeAspectRatio(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return /^(\d+(\.\d+)?\s*\/\s*\d+(\.\d+)?|auto)$/.test(trimmed) && trimmed !== "auto" ? trimmed : undefined;
}

function safeObjectFit(value: unknown): string | undefined {
  return value === "cover" || value === "contain" || value === "fill" ? value : undefined;
}

function safeObjectPosition(value: unknown): string | undefined {
  return typeof value === "string" && IMAGE_OBJECT_POSITIONS.includes(value as never) ? value : undefined;
}

export function buildSafeImageStyle(attrs: WpImageAttrs): string | undefined {
  const declarations: string[] = [];
  const radius = cssLength(attrs.borderRadius);
  const aspectRatio = safeAspectRatio(attrs.aspectRatio);
  const objectFit = safeObjectFit(attrs.objectFit);
  const objectPosition = safeObjectPosition(attrs.objectPosition);

  if (radius) declarations.push(`border-radius: ${radius}`);
  if (aspectRatio) declarations.push(`aspect-ratio: ${aspectRatio}`);
  if (objectFit) declarations.push(`object-fit: ${objectFit}`);
  if (objectPosition) declarations.push(`object-position: ${objectPosition}`);

  return declarations.length ? `${declarations.join("; ")};` : undefined;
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
