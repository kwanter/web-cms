import {
  ADMIN_API_BASE,
  AdminApiError,
  ensureCsrfToken,
  getCsrfTokenFromCookie,
  resolveAdminAssetUrl,
} from "./core";

import type {
  AdminErrorResponse,
  AdminMediaFile,
  AdminPostMedia,
  AdminResourceResponse,
} from "@/lib/cms-admin-types";

/**
 * Upload a file as a PostMedia record linked to a specific post.
 * The backend stores the file and creates a PostMedia DB entry so it can
 * be cleaned up when the file is removed from the content.
 *
 * Returns the full resolved URL of the uploaded file.
 */
export async function adminUploadPostMedia(
  postId: number,
  file: File,
  title?: string,
): Promise<{ url: string; media: AdminPostMedia }> {
  await ensureCsrfToken();
  const csrfToken = getCsrfTokenFromCookie();
  const csrfHeaders: Record<string, string> = csrfToken
    ? { "X-XSRF-TOKEN": csrfToken }
    : {};

  const formData = new FormData();
  formData.append("file", file);
  if (title) formData.append("title", title);

  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(`admin/posts/${postId}/media/inline`, baseUrl);

  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...csrfHeaders,
    },
    body: formData,
  });

  if (!response.ok) {
    let errorData: AdminErrorResponse | null = null;
    try {
      errorData = await response.json();
    } catch {
      // non-JSON error body
    }
    throw new AdminApiError(response.status, errorData);
  }

  const result = await response.json();
  const media: AdminPostMedia = result.data;
  const resolvedUrl = resolveAdminAssetUrl(media.file_path) ?? `/storage/${media.file_path}`;
  return { url: resolvedUrl, media };
}

export async function adminUpload<T>(
  resource: string,
  id: number,
  file: File,
  fieldName = "file",
): Promise<T> {
  // Ensure CSRF token is present for file uploads (POST request)
  await ensureCsrfToken();
  const csrfToken = getCsrfTokenFromCookie();
  const csrfHeaders: Record<string, string> = csrfToken
    ? { "X-XSRF-TOKEN": csrfToken }
    : {};

  const formData = new FormData();
  formData.append(fieldName, file);

  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(`${resource}/${id}/media`, baseUrl);

  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...csrfHeaders,
    },
    body: formData,
  });

  if (!response.ok) {
    let errorData: AdminErrorResponse | null = null;
    try {
      errorData = await response.json();
    } catch {
      // non-JSON error body
    }
    throw new AdminApiError(response.status, errorData);
  }

  return (await response.json()) as T;
}

// ── Image upload helper ─────────────────────────────────-
export async function adminUploadImage(
  file: File,
): Promise<AdminResourceResponse<AdminMediaFile>> {
  // Ensure CSRF token is present for file uploads (POST request)
  await ensureCsrfToken();
  const csrfToken = getCsrfTokenFromCookie();
  const csrfHeaders: Record<string, string> = csrfToken
    ? { "X-XSRF-TOKEN": csrfToken }
    : {};

  const formData = new FormData();
  formData.append("file", file);

  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(`admin/uploads/image`, baseUrl);

  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...csrfHeaders,
    },
    body: formData,
  });

  if (!response.ok) {
    let errorData: AdminErrorResponse | null = null;
    try {
      errorData = await response.json();
    } catch {
      // non-JSON error body
    }
    throw new AdminApiError(response.status, errorData);
  }

  const payload = (await response.json()) as AdminResourceResponse<AdminMediaFile> | AdminMediaFile;
  return "data" in payload ? payload : { data: payload };
}

// ── File attachment upload helper ────────────────────────────
export async function adminUploadAttachment(file: File): Promise<string> {
  await ensureCsrfToken();
  const csrfToken = getCsrfTokenFromCookie();
  const csrfHeaders: Record<string, string> = csrfToken
    ? { "X-XSRF-TOKEN": csrfToken }
    : {};

  const formData = new FormData();
  formData.append("file", file);

  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(`admin/uploads/attachment`, baseUrl);

  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...csrfHeaders,
    },
    body: formData,
  });

  if (!response.ok) {
    let errorData: AdminErrorResponse | null = null;
    try {
      errorData = await response.json();
    } catch {
      // non-JSON error body
    }
    throw new AdminApiError(response.status, errorData);
  }

  const result = await response.json();
  return result.data.url;
}
