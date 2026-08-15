/**
 * Barrel for the cms-admin client module.
 *
 * Re-exports the full public surface so consumers can keep importing from
 * `@/lib/cms-admin-client` unchanged.
 *
 * `./core` uses an enumerated re-export instead of `export *` because it also
 * exports `ADMIN_API_BASE` (and other internals) for sibling use — those were
 * module-private in the original file and must NOT become part of the public
 * API. Every other sub-module contains only originally-public exports, so
 * `export *` is safe for them.
 */
export {
  csrfPromise,
  ensureCsrfToken,
  getCsrfTokenFromCookie,
  AdminApiError,
  ValidationError,
  adminRequest,
  adminFormRequest,
  adminBlobRequest,
  setUnauthorizedHandler,
  resolveAdminAssetUrl,
  logout,
} from "./core";

export * from "./auth";
export * from "./audit-logs";
export * from "./crud";
export * from "./uploads";
export * from "./sipp";
export * from "./rss";
export * from "./statistics";
export * from "./media";
export * from "./collections";
export * from "./gallery";
export * from "./system-updates";
export * from "./wordpress-import";
export * from "./visitors";
