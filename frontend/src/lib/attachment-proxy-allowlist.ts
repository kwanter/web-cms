// Single source of truth for the attachment proxy path allowlist (ADR-0006,
// extended by ADR-0007). Pure constants — importable from the server route
// handler and from client bundles without side effects.

/** Segments: name or name.ext; never starts with a dot, so "." and ".." and
 *  dotfiles are excluded by construction. */
export const ATTACHMENT_PROXY_SEGMENT = "[A-Za-z0-9_-]+(?:\\.[A-Za-z0-9_-]+)*";

/** Storage roots the proxy may serve. Extend only with a reviewed ADR. */
export const ATTACHMENT_PROXY_ROOTS = ["attachments", "media"] as const;

/** `attachments/report.pdf`, `media/aB3xY9zQ/2026/09/laporan.pdf` */
export const ATTACHMENT_PROXY_PATH_PATTERN = new RegExp(
  `^(?:${ATTACHMENT_PROXY_ROOTS.join("|")})\\/(?:${ATTACHMENT_PROXY_SEGMENT}\\/)*${ATTACHMENT_PROXY_SEGMENT}$`,
);

/** Same allowlist anchored to the /storage/ pathname. */
export const ATTACHMENT_PROXY_STORAGE_PATH_PATTERN = new RegExp(
  `^\\/storage\\/(?:${ATTACHMENT_PROXY_ROOTS.join("|")})\\/(?:${ATTACHMENT_PROXY_SEGMENT}\\/)*${ATTACHMENT_PROXY_SEGMENT}$`,
);
