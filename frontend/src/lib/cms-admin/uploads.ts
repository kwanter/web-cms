import {
  ADMIN_API_BASE,
  AdminApiError,
  ensureCsrfToken,
  getCsrfTokenFromCookie,
} from "./core";

import type {
  AdminErrorResponse,
  AdminMediaFile,
  AdminResourceResponse,
} from "@/lib/cms-admin-types";

// ── Image upload helper ─────────────────────────────────────────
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
