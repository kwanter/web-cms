import type {
  AdminErrorResponse,
  ApiAuthResponse,
  ApiLoginResponse,
  LoginRequest,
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

let csrfPromise: Promise<void> | null = null;

async function ensureCsrfToken(): Promise<void> {
  if (csrfPromise) return csrfPromise;

  csrfPromise = fetch(`${resolveBackendBaseUrl()}/sanctum/csrf-cookie`, {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
  }).then(() => undefined);

  return csrfPromise;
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

async function adminRequest<T>(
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

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...options?.headers,
      },
      body: options?.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (error) {
    if (SHOULD_LOG_ERRORS) {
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

    if (SHOULD_LOG_ERRORS) {
      console.error("Admin API error", {
        path,
        status: response.status,
        errorData,
      });
    }

    if (response.status === 401 && typeof window !== "undefined") {
      window.location.href = "/login";
      throw new AdminApiError(401, errorData);
    }

    if (response.status === 422 && errorData?.errors) {
      throw new ValidationError(errorData.errors);
    }

    throw new AdminApiError(response.status, errorData);
  }

  return (await response.json()) as T;
}

// ── Auth functions ──────────────────────────────────────────

export async function login(credentials: LoginRequest): Promise<ApiLoginResponse> {
  await ensureCsrfToken();
  return adminRequest<ApiLoginResponse>("auth/login", {
    method: "POST",
    body: credentials,
  });
}

export async function logout(): Promise<void> {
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

export async function adminReorder(
  resource: string,
  items: Array<{ id: number; sort_order: number }>,
): Promise<{ message: string }> {
  return adminRequest<{ message: string }>(`${resource}/reorder`, {
    method: "PUT",
    body: { items },
  });
}

export async function adminUpload<T>(
  resource: string,
  id: number,
  file: File,
  fieldName = "file",
): Promise<T> {
  const formData = new FormData();
  formData.append(fieldName, file);

  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(`${resource}/${id}/media`, baseUrl);

  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    body: formData,
  });

  if (!response.ok) {
    throw new AdminApiError(response.status, await response.json().catch(() => null));
  }

  return (await response.json()) as T;
}

// ── Asset URL helper ────────────────────────────────────────

export function resolveAdminAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("/")) {
    return path;
  }
  return `${resolveBackendBaseUrl()}/storage/${path.replace(/^\/+/, "")}`;
}
