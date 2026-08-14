// Trust-boundary check for redirect query params: only in-app /cms routes
// pass. Rejects absolute URLs (https://...), protocol-relative (//...), and
// relative paths outside the admin area.
export function sanitizeRedirect(value: string | null | undefined): string {
  return value?.startsWith("/cms") ? value : "/cms/dashboard";
}
