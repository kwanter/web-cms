const SAFE_HREF_PATTERN = /^(https?:\/\/|mailto:|tel:|#|\/)/i;
const BARE_DOMAIN_PATTERN = /^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/i;

/**
 * Validate and normalize a URL typed into the editor's link field.
 * Returns null when the value is empty or unsafe (javascript:, data:, …) —
 * the caller then skips applying the link. Bare domains such as
 * "pn-tanahgrogot.go.id" get an https:// prefix.
 */
export function normalizeEditorLinkHref(raw: string): string | null {
  const value = raw.trim();
  if (value === "") return null;
  if (SAFE_HREF_PATTERN.test(value)) return value;
  if (!value.includes("..") && BARE_DOMAIN_PATTERN.test(value)) {
    return `https://${value}`;
  }
  return null;
}
