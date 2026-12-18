/**
 * cms-admin-client.ts — admin client barrel.
 *
 * Re-exports the full public surface so consumers keep importing from
 * `@/lib/cms-admin-client` unchanged.
 *
 * `./cms-admin/core` uses an enumerated re-export instead of `export *`
 * because it also exports `ADMIN_API_BASE` (and other internals) for
 * sibling use — those were module-private in the original file and must
 * NOT become part of the public API. Every other sub-module contains only
 * originally-public exports, so `export *` is safe for them.
 */
export {
  csrfPromise,
  ensureCsrfToken,
  getCsrfToken,
  resetCsrfToken,
  AdminApiError,
  ValidationError,
  adminRequest,
  adminFormRequest,
  adminBlobRequest,
  adminBytesRequest,
  setUnauthorizedHandler,
  resolveAdminAssetUrl,
  logout,
} from "./cms-admin/core";

export * from "./cms-admin/auth";
export * from "./cms-admin/audit-logs";
export * from "./cms-admin/crud";
export * from "./cms-admin/uploads";
export * from "./cms-admin/sipp";
export * from "./cms-admin/rss";
export * from "./cms-admin/youtube";
export * from "./cms-admin/statistics";
export * from "./cms-admin/media";
export * from "./cms-admin/collections";
export * from "./cms-admin/gallery";
export * from "./cms-admin/system-updates";
export * from "./cms-admin/wordpress-import";
export * from "./cms-admin/visitors";
