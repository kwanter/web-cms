import type {
  AdminCollection,
  AdminGalleryItem,
  AdminCollectionDetail,
  AdminErrorResponse,
  AdminIntegrationRun,
  AdminMediaFile,
  AdminMediaFileStats,
  AdminPaginatedResponse,
  AdminPostMedia,
  AdminResourceResponse,
  AdminSippStatusResponse,
  AdminSippSyncResponse,
  ApiAuthResponse,
  SystemUpdate,
  SystemUpdateCheckResponse,
  SystemUpdateIndexResponse,
  ApiLoginResponse,
  FileUsage,
  LoginRequest,
  WordPressAnalyzeResponse,
  WordPressImportRequest,
  WordPressImportRun,
  WordPressImportStatusResponse,
} from "@/lib/cms-admin-types";

const SHOULD_LOG_ERRORS = process.env.NODE_ENV !== "production";

function resolveAdminApiBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL;
  if (explicit) {
    return explicit.replace(/\/+$/, "");
  }
  return "http://localhost:8000/api/v1";
}

const ADMIN_API_BASE = resolveAdminApiBaseUrl();

function resolveBackendBaseUrl(): string {
  return ADMIN_API_BASE.replace(/\/api\/v1\/?$/, "");
}

// ── CSRF ────────────────────────────────────────────────────

export let csrfPromise: Promise<void> | null = null;

export async function ensureCsrfToken(): Promise<void> {
  if (csrfPromise) return csrfPromise;

  csrfPromise = fetch(`${resolveBackendBaseUrl()}/sanctum/csrf-cookie`, {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
  }).then(async (response) => {
    // Note: In browser, we can't access Set-Cookie headers directly
    // The cookie will be set automatically by the browser
    // We verify by checking document.cookie after this call
    return undefined;
  });

  return csrfPromise;
}

export function getCsrfTokenFromCookie(): string | null {
  if (typeof document === "undefined") return null;

  const match = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
  if (!match) {
    if (SHOULD_LOG_ERRORS) {
      console.warn("[CSRF] XSRF-TOKEN cookie not found");
    }
    return null;
  }
  return decodeURIComponent(match[1]);
}

// ── Error types ─────────────────────────────────────────────

export class AdminApiError extends Error {
  constructor(
    public status: number,
    public data: AdminErrorResponse | null,
  ) {
    super(data?.message ?? `API error ${status}`);
    this.name = "AdminApiError";
  }
}

export class ValidationError extends AdminApiError {
  constructor(
    public fieldErrors: Record<string, string[]>,
  ) {
    super(422, { message: "Validation error", errors: fieldErrors });
    this.name = "ValidationError";
  }
}

// ── Core request ────────────────────────────────────────────

export async function adminRequest<T>(
  path: string,
  options?: {
    method?: string;
    body?: unknown;
    searchParams?: Record<string, string | number | undefined>;
    headers?: Record<string, string>;
  },
): Promise<T> {
  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(path.replace(/^\//, ""), baseUrl);

  Object.entries(options?.searchParams ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== "") {
      url.searchParams.set(key, String(value));
    }
  });

  const method = options?.method ?? "GET";

  // For state-changing requests, ensure CSRF token is present
  let csrfHeaders: Record<string, string> = {};
  if (method !== "GET" && method !== "HEAD") {
    await ensureCsrfToken();
    const csrfToken = getCsrfTokenFromCookie();
    if (csrfToken) {
      csrfHeaders = { "X-XSRF-TOKEN": csrfToken };
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...csrfHeaders,
        ...options?.headers,
      },
      body: options?.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (error) {
    // Network errors during login/auth check are expected — don't spam console
    if (SHOULD_LOG_ERRORS && path !== "auth/login" && path !== "auth/user") {
      console.error("Admin API fetch failed", { path, error });
    }
    throw error;
  }

  if (!response.ok) {
    let errorData: AdminErrorResponse | null = null;
    try {
      errorData = await response.json();
    } catch {
      // non-JSON error body
    }

    // Only log unexpected server errors (5xx) or unexpected client errors (4xx except common auth/status codes)
    // 401 = not authenticated, 403 = forbidden, 419 = CSRF mismatch, 422 = validation error
    const isUnexpectedError = response.status >= 500 ||
      (response.status >= 400 && ![401, 403, 419, 422].includes(response.status));
    if (SHOULD_LOG_ERRORS && isUnexpectedError) {
      console.error("Admin API error", {
        path,
        status: response.status,
        errorData,
      });
    }

    // Log 422 validation errors for debugging (helpful during development)
    if (SHOULD_LOG_ERRORS && response.status === 422 && errorData) {
      console.warn("Admin API validation error", {
        path,
        errorData,
      });
    }

    if (response.status === 422 && errorData?.errors) {
      throw new ValidationError(errorData.errors);
    }

    throw new AdminApiError(response.status, errorData);
  }

  // 204 No Content — nothing to parse
  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

// ── Multipart / FormData request ────────────────────────────
//
// For endpoints that upload files, call this instead of constructing a raw
// `fetch()` with manual CSRF + URL composition. It mirrors `adminRequest()`
// for the JSON path: auto-refreshes the XSRF cookie, applies it as a header,
// and routes through the same `ADMIN_API_BASE`. For Laravel's
// method-spoofing pattern (PUT/PATCH/DELETE over multipart), pass
// `method: "PUT" | "PATCH" | "DELETE"` and we transparently POST with
// `_method` set — matching the rest of the editor code.
export async function adminFormRequest<T>(
  path: string,
  options: {
    method?: "POST" | "PUT" | "PATCH" | "DELETE";
    formData: FormData;
    searchParams?: Record<string, string | number | undefined>;
    headers?: Record<string, string>;
  },
): Promise<T> {
  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(path.replace(/^\//, ""), baseUrl);

  Object.entries(options.searchParams ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== "") {
      url.searchParams.set(key, String(value));
    }
  });

  await ensureCsrfToken();
  const csrfToken = getCsrfTokenFromCookie();
  const csrfHeaders: Record<string, string> = csrfToken
    ? { "X-XSRF-TOKEN": csrfToken }
    : {};

  const method = options.method ?? "POST";
  // Laravel method spoofing: real PUT/PATCH/DELETE → POST + _method
  if (method !== "POST") {
    options.formData.append("_method", method);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...csrfHeaders,
        ...options.headers,
      },
      body: options.formData,
    });
  } catch (error) {
    if (SHOULD_LOG_ERRORS) {
      console.error("Admin API multipart fetch failed", { path, error });
    }
    throw error;
  }

  if (!response.ok) {
    let errorData: AdminErrorResponse | null = null;
    try {
      errorData = await response.json();
    } catch {
      // non-JSON error body
    }
    const isUnexpectedError =
      response.status >= 500 ||
      (response.status >= 400 && ![401, 403, 419, 422].includes(response.status));
    if (SHOULD_LOG_ERRORS && isUnexpectedError) {
      console.error("Admin API multipart error", {
        path,
        status: response.status,
        errorData,
      });
    }
    if (SHOULD_LOG_ERRORS && response.status === 422 && errorData) {
      console.warn("Admin API multipart validation error", { path, errorData });
    }
    if (response.status === 422 && errorData?.errors) {
      throw new ValidationError(errorData.errors);
    }
    throw new AdminApiError(response.status, errorData);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

// ── Auth functions ──────────────────────────────────────────

export async function login(credentials: LoginRequest): Promise<ApiLoginResponse> {
  await ensureCsrfToken();
  const csrfToken = getCsrfTokenFromCookie();

  return adminRequest<ApiLoginResponse>("auth/login", {
    method: "POST",
    body: credentials,
    headers: csrfToken ? { "X-XSRF-TOKEN": csrfToken } : undefined,
  });
}

export async function logout(): Promise<void> {
  // adminRequest handles CSRF token automatically for POST requests
  await adminRequest<{ message: string }>("auth/logout", { method: "POST" });
  csrfPromise = null;
}

export async function getAuthUser(): Promise<ApiAuthResponse | null> {
  try {
    return await adminRequest<ApiAuthResponse>("auth/user");
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

// ── Generic CRUD helpers ────────────────────────────────────

export async function adminList<T>(
  resource: string,
  params?: Record<string, string | number | undefined>,
): Promise<T> {
  return adminRequest<T>(resource, { searchParams: params });
}

export async function adminShow<T>(resource: string, id: number): Promise<T> {
  return adminRequest<T>(`${resource}/${id}`);
}

export async function adminCreate<T>(resource: string, data: unknown): Promise<T> {
  return adminRequest<T>(resource, { method: "POST", body: data });
}

export async function adminUpdate<T>(
  resource: string,
  id: number,
  data: unknown,
): Promise<T> {
  return adminRequest<T>(`${resource}/${id}`, {
    method: "PUT",
    body: data,
  });
}

export async function adminUpdateSettings(
  settings: Record<string, string>,
): Promise<{ message: string }> {
  const payload = Object.entries(settings).map(([key, value]) => ({ key, value }));
  return adminRequest<{ message: string }>("admin/settings", {
    method: "PUT",
    body: { settings: payload },
  });
}

export async function adminDelete(resource: string, id: number): Promise<void> {
  await adminRequest<{ message: string }>(`${resource}/${id}`, {
    method: "DELETE",
  });
}

export async function adminPreview(
  resource: string,
  id: number
): Promise<{ preview_url: string }> {
  return adminRequest<{ preview_url: string }>(`${resource}/${id}/preview`);
}

export async function adminCreateTempDraft(data: {
  title?: string;
  body?: string;
  category?: string;
}): Promise<{ data: { id: number } }> {
  return adminRequest<{ data: { id: number } }>("admin/posts/temp-draft", {
    method: "POST",
    body: {
      title: data.title || "Tanpa Judul",
      body: data.body || "",
      category: data.category || "news",
    },
  });
}

export async function adminReorder(
  resource: string,
  items: Array<{ id: number; sort_order: number }>,
): Promise<{ message: string }> {
  return adminRequest<{ message: string }>(`${resource}/reorder`, {
    method: "PUT",
    body: { items },
  });
}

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

// ── Asset URL helper ────────────────────────────────────────

export function resolveAdminAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  if (path.startsWith("/")) {
    return `${resolveBackendBaseUrl()}${path}`;
  }
  // For admin assets, storage is served from /storage/, not /api/v1/public/storage/
  return `${resolveBackendBaseUrl().replace(/\/api\/v1\/public$/, "")}/storage/${path.replace(/^\/+/, "")}`;
}

// ── SIPP Schedule sync ──────────────────────────────────────

export async function syncSippSchedules(date?: string): Promise<AdminSippSyncResponse> {
  return adminRequest<AdminSippSyncResponse>("admin/sipp-schedules/sync", {
    method: "POST",
    body: date ? { date } : undefined,
  });
}

export async function getSippScheduleStatus(): Promise<AdminSippStatusResponse> {
  return adminRequest<AdminSippStatusResponse>("admin/sipp-schedules/status");
}

// ── RSS Feed sync ────────────────────────────────────────────

export interface AdminRssStatusResponse {
  data: AdminIntegrationRun | null;
  stats: {
    total: number;
  };
}

export async function getRssStatus(): Promise<AdminRssStatusResponse> {
  return adminRequest<AdminRssStatusResponse>("admin/rss-feeds/status");
}

export async function syncRssFeeds(): Promise<{ data: AdminIntegrationRun | null; synced_count: number }> {
  return adminRequest<{ data: AdminIntegrationRun | null; synced_count: number }>("admin/rss-feeds/sync", {
    method: "POST",
  });
}

// ── Case Statistics sync ────────────────────────────────────

export interface SyncStatisticsResponse {
  synced: number;
  period: string;
}

export async function syncCaseStatistics(
  month: string,
  year: string,
): Promise<SyncStatisticsResponse> {
  return adminRequest<SyncStatisticsResponse>("admin/case-statistics/sync", {
    method: "POST",
    body: { month, year },
  });
}

// ── Media Files ───────────────────────────────────────────────

export interface MediaFilesListParams {
  page?: number;
  per_page?: number;
  type?: "image" | "video" | "pdf" | "document";
  search?: string;
}

export async function listMediaFiles(
  params?: MediaFilesListParams,
): Promise<AdminPaginatedResponse<AdminMediaFile>> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.append("page", params.page.toString());
  if (params?.per_page) searchParams.append("per_page", params.per_page.toString());
  if (params?.type) searchParams.append("type", params.type);
  if (params?.search) searchParams.append("search", params.search);

  const query = searchParams.toString();
  return adminRequest<AdminPaginatedResponse<AdminMediaFile>>(
    `admin/media-files${query ? `?${query}` : ""}`,
  );
}

export async function getMediaFileStats(): Promise<AdminMediaFileStats> {
  return adminRequest<AdminMediaFileStats>("admin/media-files/stats");
}

export async function getMediaFile(id: number): Promise<AdminResourceResponse<AdminMediaFile>> {
  return adminRequest<AdminResourceResponse<AdminMediaFile>>(`admin/media-files/${id}`);
}

export async function uploadMediaFile(file: File): Promise<AdminMediaFile> {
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
  const url = new URL(`admin/media-files`, baseUrl);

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
  return result.data ?? result;
}

export async function deleteMediaFile(id: number): Promise<void> {
  return adminRequest<void>(`admin/media-files/${id}`, {
    method: "DELETE",
  });
}

export async function bulkDeleteMediaFiles(ids: number[]): Promise<{ deleted: number }> {
  return adminRequest<{ deleted: number }>("admin/media-files/bulk-delete", {
    method: "POST",
    body: { ids },
  });
}

// ── Collections ────────────────────────────────────────────────

export async function listCollections(params?: {
  page?: number;
  per_page?: number;
  search?: string;
}): Promise<AdminPaginatedResponse<AdminCollection>> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set('page', params.page.toString());
  if (params?.per_page) searchParams.set('per_page', params.per_page.toString());
  if (params?.search) searchParams.set('search', params.search);

  const query = searchParams.toString();
  return adminRequest<AdminPaginatedResponse<AdminCollection>>(
    `admin/collections${query ? `?${query}` : ''}`,
  );
}

export async function createCollection(data: {
  name: string;
  slug?: string;
  description?: string;
}): Promise<AdminCollection> {
  return adminRequest<AdminCollection>('admin/collections', {
    method: 'POST',
    body: data,
  });
}

export async function getCollection(id: number): Promise<AdminCollectionDetail> {
  return adminRequest<AdminCollectionDetail>(`admin/collections/${id}`);
}

export async function updateCollection(
  id: number,
  data: {
    name?: string;
    slug?: string;
    description?: string;
  }
): Promise<AdminCollection> {
  return adminRequest<AdminCollection>(`admin/collections/${id}`, {
    method: 'PATCH',
    body: data,
  });
}

export async function deleteCollection(id: number): Promise<void> {
  await adminRequest<void>(`admin/collections/${id}`, {
    method: 'DELETE',
  });
}

export async function getCollectionMedia(
  collectionId: number,
  params?: { page?: number; per_page?: number }
): Promise<AdminPaginatedResponse<AdminMediaFile>> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set('page', params.page.toString());
  if (params?.per_page) searchParams.set('per_page', params.per_page.toString());

  const query = searchParams.toString();
  return adminRequest<AdminPaginatedResponse<AdminMediaFile>>(
    `admin/collections/${collectionId}/media${query ? `?${query}` : ''}`,
  );
}

export async function addFilesToCollection(
  collectionId: number,
  mediaIds: number[]
): Promise<{ added: number }> {
  return adminRequest<{ added: number }>(`admin/collections/${collectionId}/media`, {
    method: 'POST',
    body: { media_ids: mediaIds },
  });
}

export async function removeFileFromCollection(
  collectionId: number,
  mediaId: number
): Promise<void> {
  await adminRequest<void>(`admin/collections/${collectionId}/media`, {
    method: 'DELETE',
    body: { media_id: mediaId },
  });
}

// ── Enhanced Media File Operations ─────────────────────────────

export async function updateFileMetadata(
  id: number,
  data: {
    alt_text?: string;
    description?: string;
    is_favorite?: boolean;
  }
): Promise<AdminMediaFile> {
  return adminRequest<AdminMediaFile>(`admin/media-files/${id}`, {
    method: 'PATCH',
    body: data,
  });
}

export async function moveFileToTrash(id: number): Promise<AdminMediaFile> {
  return adminRequest<AdminMediaFile>(`admin/media-files/${id}/trash`, {
    method: 'POST',
  });
}

export async function restoreFile(id: number): Promise<AdminMediaFile> {
  return adminRequest<AdminMediaFile>(`admin/media-files/${id}/restore`, {
    method: 'POST',
  });
}

// Trash management with enhanced filters
export async function getTrashedMediaFiles(params?: {
  page?: number;
  per_page?: number;
  type?: string;
  search?: string;
}): Promise<AdminPaginatedResponse<AdminMediaFile>> {
  const searchParams = new URLSearchParams();
  if (params?.page) searchParams.set('page', params.page.toString());
  if (params?.per_page) searchParams.set('per_page', params.per_page.toString());
  if (params?.type) searchParams.set('type', params.type);
  if (params?.search) searchParams.set('search', params.search);

  const query = searchParams.toString();
  return adminRequest<AdminPaginatedResponse<AdminMediaFile>>(
    `admin/media-files/trash${query ? `?${query}` : ''}`,
  );
}

export async function restoreMediaFile(id: number): Promise<void> {
  await adminRequest<void>(`admin/media-files/${id}/restore`, {
    method: 'POST',
  });
}

export async function bulkRestoreMediaFiles(ids: number[]): Promise<{ restored: number }> {
  return adminRequest<{ restored: number }>('admin/media-files/bulk-restore', {
    method: 'POST',
    body: { ids },
  });
}

export async function bulkToggleFileFavorite(ids: number[], isFavorite: boolean): Promise<void> {
  await adminRequest<void>('admin/media-files/bulk-favorite', {
    method: 'POST',
    body: { ids, is_favorite: isFavorite },
  });
}

export async function bulkTrashMediaFiles(ids: number[]): Promise<void> {
  await adminRequest<void>('admin/media-files/bulk-trash', {
    method: 'POST',
    body: { ids },
  });
}

export async function bulkDownloadMediaFiles(ids: number[]): Promise<void> {
  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(`admin/media-files/bulk-download`, baseUrl);

  const response = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/zip',
    },
    body: JSON.stringify({ ids }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const blob = await response.blob();
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = `media-files-${Date.now()}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(downloadUrl);
}

export async function emptyTrash(): Promise<{ deleted: number }> {
  return adminRequest<{ deleted: number }>('admin/media-files/empty-trash', {
    method: 'POST',
  });
}

export async function getFileUsage(id: number): Promise<FileUsage> {
  return adminRequest<FileUsage>(`admin/media-files/${id}/usage`);
}

export async function toggleFileFavorite(id: number, isFavorite: boolean): Promise<AdminMediaFile> {
  return adminRequest<AdminMediaFile>(`admin/media-files/${id}`, {
    method: 'PATCH',
    body: { is_favorite: !isFavorite },
  });
}

export async function renameMediaFile(id: number, filename: string): Promise<void> {
  await adminRequest<void>(`admin/media-files/${id}/rename`, {
    method: 'PATCH',
    body: { filename },
  });
}

export async function replaceMediaFile(id: number, file: File, keepMetadata: boolean): Promise<void> {
  await ensureCsrfToken();
  const csrfToken = getCsrfTokenFromCookie();
  const csrfHeaders: Record<string, string> = csrfToken
    ? { "X-XSRF-TOKEN": csrfToken }
    : {};

  const formData = new FormData();
  formData.append('file', file);
  formData.append('keep_metadata', keepMetadata.toString());

  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(`admin/media-files/${id}/replace`, baseUrl);

  const response = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...csrfHeaders,
    },
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }
}

export async function downloadMediaFile(id: number, filename: string): Promise<void> {
  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(`admin/media-files/${id}/download`, baseUrl);

  const response = await fetch(url, {
    method: 'GET',
    credentials: 'include',
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const blob = await response.blob();
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(downloadUrl);
}

// ── System Updates ──────────────────────────────────────────

export async function listSystemUpdates(): Promise<SystemUpdateIndexResponse> {
  return adminRequest<SystemUpdateIndexResponse>('admin/system-updates');
}

export async function checkSystemUpdate(): Promise<SystemUpdateCheckResponse> {
  return adminRequest<SystemUpdateCheckResponse>('admin/system-updates/check', { method: 'POST' });
}

export async function installSystemUpdate(version?: string): Promise<{ message: string; data: SystemUpdate }> {
  return adminRequest<{ message: string; data: SystemUpdate }>('admin/system-updates/install', {
    method: 'POST',
    body: version ? { version } : {},
  });
}

export async function rollbackSystemUpdate(version?: string): Promise<{ message: string; data: SystemUpdate }> {
  return adminRequest<{ message: string; data: SystemUpdate }>('admin/system-updates/rollback', {
    method: 'POST',
    body: version ? { version } : {},
  });
}

// ── WordPress Import ────────────────────────────────────────

export async function getWordPressImportStatus(): Promise<WordPressImportStatusResponse> {
  return adminRequest<WordPressImportStatusResponse>('admin/wordpress-import/status');
}

export async function analyzeWordPressImport(
  payload: WordPressImportRequest,
): Promise<WordPressAnalyzeResponse> {
  return adminRequest<WordPressAnalyzeResponse>('admin/wordpress-import/analyze', {
    method: 'POST',
    body: payload,
  });
}

export async function dryRunWordPressImport(
  payload: WordPressImportRequest,
): Promise<{ data: WordPressImportRun }> {
  return adminRequest<{ data: WordPressImportRun }>('admin/wordpress-import/dry-run', {
    method: 'POST',
    body: payload,
  });
}

export async function runWordPressImport(
  payload: WordPressImportRequest,
): Promise<{ data: WordPressImportRun; message?: string }> {
  return adminRequest<{ data: WordPressImportRun; message?: string }>('admin/wordpress-import/import', {
    method: 'POST',
    body: payload,
  });
}

export async function dispatchWordPressMediaImport(
  baseUrl: string,
  limit?: number,
  force?: boolean,
): Promise<{ message: string; queue: string; base_url: string }> {
  return adminRequest<{ message: string; queue: string; base_url: string }>('admin/wordpress-import/import-media', {
    method: 'POST',
    body: { base_url: baseUrl, limit, force },
  });
}

export async function getWordPressImportRun(id: number): Promise<{ data: WordPressImportRun; mapping_count: number }> {
  return adminRequest<{ data: WordPressImportRun; mapping_count: number }>(`admin/wordpress-import/runs/${id}`);
}

export type BulkRenameMode = 'pattern' | 'replace';

export interface BulkRenameResult {
  id: number;
  old_name: string;
  new_name: string;
}

export async function bulkRenameFiles(
  ids: number[],
  mode: BulkRenameMode,
  options: {
    pattern?: string;
    find?: string;
    replace?: string;
  }
): Promise<{ results: BulkRenameResult[] }> {
  return adminRequest<{ results: BulkRenameResult[] }>('admin/media-files/bulk-rename', {
    method: 'POST',
    body: { ids, mode, ...options },
  });
}


// ── Gallery Items ──────────────────────────────────────────────

export async function listGalleryItems(params?: {
  page?: number;
  media_type?: string;
  is_active?: boolean;
  search?: string;
}): Promise<AdminPaginatedResponse<AdminGalleryItem>> {
  return adminRequest<AdminPaginatedResponse<AdminGalleryItem>>('admin/gallery', {
    searchParams: {
      page: params?.page,
      media_type: params?.media_type,
      is_active: params?.is_active === undefined ? undefined : params.is_active ? '1' : '0',
      search: params?.search,
    },
  });
}

export async function showGalleryItem(id: number): Promise<AdminGalleryItem> {
  return adminRequest<AdminGalleryItem>(`admin/gallery/${id}`);
}

export async function softDeleteGalleryItem(id: number): Promise<{ message: string; trash_expires_at: string }> {
  return adminRequest<{ message: string; trash_expires_at: string }>(`admin/gallery/${id}`, {
    method: 'DELETE',
  });
}

export async function restoreGalleryItem(id: number): Promise<AdminGalleryItem> {
  return adminRequest<AdminGalleryItem>(`admin/gallery/${id}/restore`, {
    method: 'POST',
  });
}

export async function forceDeleteGalleryItem(id: number): Promise<void> {
  await adminRequest<{ message: string }>(`admin/gallery/${id}`, {
    method: 'DELETE',
    searchParams: { force: '1' },
  });
}

export async function getTrashedGalleryItems(params?: {
  page?: number;
  search?: string;
}): Promise<AdminPaginatedResponse<AdminGalleryItem>> {
  return adminRequest<AdminPaginatedResponse<AdminGalleryItem>>('admin/gallery/trash', {
    searchParams: {
      page: params?.page,
      search: params?.search,
    },
  });
}

export async function emptyGalleryTrash(): Promise<{ deleted: number }> {
  return adminRequest<{ deleted: number }>(`admin/gallery/empty-trash`, {
    method: 'DELETE',
  });
}

// ── Visitor Analytics ──────────────────────────────────

export type VisitorOverview = {
  total: number;
  today: number;
  week: number;
  month: number;
  year: number;
};

export type VisitorRangeResponse = {
  from: string;
  to: string;
  unique_visitors: number;
  total_visits: number;
};

export type VisitorBreakdownRow = {
  label: string;
  value: number;
};

export type VisitorBreakdownResponse = {
  group: string;
  year: number;
  month: number | null;
  data: VisitorBreakdownRow[];
};

export async function getVisitorOverview(): Promise<VisitorOverview> {
  return adminRequest<VisitorOverview>("admin/visitors/overview");
}

export async function getVisitorRange(
  from: string,
  to: string,
): Promise<VisitorRangeResponse> {
  return adminRequest<VisitorRangeResponse>("admin/visitors", {
    searchParams: { from, to },
  });
}

export async function getVisitorBreakdown(
  group: "daily" | "monthly",
  year: number,
  month?: number,
): Promise<VisitorBreakdownResponse> {
  return adminRequest<VisitorBreakdownResponse>("admin/visitors/breakdown", {
    searchParams: { group, year, month },
  });
}
