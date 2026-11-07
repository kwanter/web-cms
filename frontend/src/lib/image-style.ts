/**
 * Image crop/style metadata -> CSS declarations.
 *
 * The WP editor stores aspect ratio, object-fit, object-position and
 * border-radius as `data-*` attributes because the backend purifier
 * (HTMLPurifier "post-content" profile) drops the matching inline `style`
 * declarations on save. The public render path therefore rebuilds the style
 * from those attributes (see `lib/sanitize-html.ts`) instead of trusting the
 * stored `style` attribute.
 *
 * Every value is whitelisted before it reaches a CSS declaration — the same
 * guards run for editor writes and public reads.
 */

export type ImageStyleAttrs = {
  aspectRatio?: unknown;
  objectFit?: unknown;
  objectPosition?: unknown;
  borderRadius?: unknown;
  height?: unknown;
};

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
  return value === "center" || value === "top" || value === "bottom" || value === "left" || value === "right"
    ? value
    : undefined;
}

export function buildImageStyle(attrs: ImageStyleAttrs): string | undefined {
  const declarations: string[] = [];
  const radius = cssLength(attrs.borderRadius);
  const aspectRatio = safeAspectRatio(attrs.aspectRatio);
  const objectFit = safeObjectFit(attrs.objectFit);
  const objectPosition = safeObjectPosition(attrs.objectPosition);
  const height = cssLength(attrs.height);

  if (radius) declarations.push(`border-radius: ${radius}`);
  if (aspectRatio) declarations.push(`aspect-ratio: ${aspectRatio}`);
  if (objectFit) declarations.push(`object-fit: ${objectFit}`);
  if (objectPosition) declarations.push(`object-position: ${objectPosition}`);
  if (height) declarations.push(`height: ${height}`);

  return declarations.length ? `${declarations.join("; ")};` : undefined;
}

/**
 * Drop one declaration from an inline style. The editor treats the `height`
 * attribute as the source of truth, so a previously generated `height` must
 * not survive after the author clears the field.
 */
export function omitImageStyleProperty(existing: string | null | undefined, property: string): string | undefined {
  if (!existing) return undefined;
  const kept = existing
    .split(";")
    .map((declaration) => declaration.trim())
    .filter((declaration) => {
      if (!declaration) return false;
      return declaration.split(":")[0]?.trim().toLowerCase() !== property.toLowerCase();
    });
  return kept.length ? `${kept.join("; ")};` : undefined;
}

/**
 * Append generated declarations to an existing inline style. Declarations the
 * author already set win — the metadata is only a fallback for the properties
 * the backend purifier could not persist.
 */
export function mergeImageStyle(existing: string | undefined, generated: string | undefined): string | undefined {
  if (!generated) return existing;
  if (!existing) return generated;

  const declared = new Set(
    existing
      .split(";")
      .map((declaration) => declaration.split(":")[0]?.trim().toLowerCase())
      .filter((property): property is string => Boolean(property)),
  );
  const additions = generated
    .split(";")
    .map((declaration) => declaration.trim())
    .filter((declaration) => declaration.includes(":") && !declared.has(declaration.split(":")[0].trim().toLowerCase()));

  if (!additions.length) return existing;

  return `${existing.replace(/;?\s*$/, ";")} ${additions.join("; ")};`;
}
