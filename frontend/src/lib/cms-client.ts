import { createHmac, createHash } from 'node:crypto';

import { cache } from 'react';

import type {
  ApiApplication,
  ApiCaseStatistic,
  ApiGalleryItem,
  ApiHomepageResponse,
  ApiNavigationResponse,
  ApiPageDetailResponse,
  ApiPaginatedResponse,
  ApiPost,
  ApiPostDetailResponse,
  ApiScheduleResponse,
  ApiSearchResponse,
  ApiSurvey,
} from "@/lib/cms-types";

const CMS_REVALIDATE_SECONDS = 60;
const SHOULD_LOG_CMS_ERRORS = process.env.NODE_ENV !== "production";

function resolveCmsApiBaseUrl() {
  const explicitApiBaseUrl = process.env.BACKEND_API_BASE_URL;
  if (explicitApiBaseUrl) {
    return explicitApiBaseUrl;
  }

  const frontendUrl = process.env.FRONTEND_URL;
  if (frontendUrl) {
    return `${frontendUrl.replace(/\/+$/, "")}/api/v1/public`;
  }

  return "http://localhost:8000/api/v1/public";
}

const CMS_API_BASE_URL = resolveCmsApiBaseUrl();

/**
 * Thrown when API authentication fails (401 response).
 * Indicates either the API secret is not configured or is mismatched.
 */
export class ApiAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiAuthError";
  }
}

/**
 * Sign a request for server-to-server HMAC authentication.
 * Only works in Node.js environment (not browser).
 *
 * @param method - HTTP method (GET, POST, etc.)
 * @param path - Request path (e.g. /api/v1/public/navigation)
 * @param body - Request body as string, or empty string/undefined for GET
 * @returns Headers with X-API-Timestamp and X-API-Signature
 * @throws Error if BACKEND_API_SHARED_SECRET is not set
 */
export function signRequest(
  method: string,
  path: string,
  body?: string,
): { 'X-API-Timestamp': string; 'X-API-Signature': string } {
  const secret = process.env.BACKEND_API_SHARED_SECRET;
  if (!secret) {
    throw new Error(
      'Missing BACKEND_API_SHARED_SECRET environment variable. ' +
        'Add it to .env or .env.local to enable server-to-server API authentication.',
    );
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const normalizedBody = body ?? '';
  const bodyHash = createHash('sha256').update(normalizedBody).digest('hex');
  const stringToSign = [timestamp, method.toUpperCase(), path, bodyHash].join('.');
  const signature = createHmac('sha256', secret).update(stringToSign).digest('hex');

  return {
    'X-API-Timestamp': timestamp,
    'X-API-Signature': signature,
  };
}

export function getCmsPublicBaseUrl() {
  return CMS_API_BASE_URL.replace(/\/api\/v1\/public\/?$/, "");
}

/**
 * True while Next.js is generating the static export (prerender) for
 * production, false at runtime. Used to let the CMS client degrade to an
 * empty payload during build, when no live backend is reachable, without
 * weakening the fail-closed behavior that runs in production at request
 * time. NEXT_PHASE is set by Next to 'phase-production-build' during
 * `next build`. See CR-4 / CR-3 in security-audit-2026-06-17.md.
 */
function isStaticBuildPhase(): boolean {
  return process.env.NEXT_PHASE === 'phase-production-build';
}

export function resolveCmsAssetUrl(path: string | null | undefined) {
  if (!path) {
    return null;
  }

  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("/")) {
    return path;
  }

  return `${getCmsPublicBaseUrl()}/storage/${path.replace(/^\/+/, "")}`;
}

function buildCmsUrl(path: string, searchParams?: Record<string, string | number | undefined>) {
  const normalizedBase = CMS_API_BASE_URL.endsWith("/")
    ? CMS_API_BASE_URL
    : `${CMS_API_BASE_URL}/`;
  const url = new URL(path.replace(/^\//, ""), normalizedBase);

  Object.entries(searchParams ?? {}).forEach(([key, value]) => {
    if (value === undefined || value === "") {
      return;
    }

    url.searchParams.set(key, String(value));
  });

  return url;
}

async function requestJson<T>(
  path: string,
  options?: {
    searchParams?: Record<string, string | number | undefined>;
    init?: RequestInit;
    allow404?: boolean;
    revalidate?: number;
    skipSignature?: boolean;
  },
): Promise<T | null> {
  // During the static production build there is no live backend to sign
  // against or fetch from. Degrade to an empty payload so prerender can
  // complete; runtime requests keep the fail-closed behavior below.
  if (isStaticBuildPhase()) {
    return null;
  }

  const url = buildCmsUrl(path, options?.searchParams);
  const method = (options?.init?.method ?? 'GET').toUpperCase();

  let signatureHeaders: Record<string, string> = {};
  if (!options?.skipSignature) {
    // Sign the request — throws if BACKEND_API_SHARED_SECRET is not set
    const body = typeof options?.init?.body === 'string'
      ? options.init.body
      : options?.init?.body instanceof URLSearchParams
        ? options.init.body.toString()
        : undefined;
    signatureHeaders = signRequest(method, `/api/v1/public/${path.replace(/^\//, '')}`, body);
  }

  let response: Response;

  try {
    response = await fetch(url, {
      ...options?.init,
      headers: {
        Accept: 'application/json',
        ...signatureHeaders,
        ...(options?.init?.headers ?? {}),
      },
      next:
        method === 'GET'
          ? {
              revalidate: options?.revalidate ?? CMS_REVALIDATE_SECONDS,
            }
          : undefined,
    });
  } catch (error) {
    if (SHOULD_LOG_CMS_ERRORS) {
      console.error("CMS fetch failed", { path, url: url.toString(), error });
    }
    throw error;
  }

  if (response.status === 401) {
    const body = await response.text().catch(() => '');
    throw new ApiAuthError(
      `API authentication failed (401) for ${path}. ` +
      `This usually means BACKEND_API_SHARED_SECRET is not configured or does not match the backend's API_SHARED_SECRET.`
    );
  }

  if (response.status === 404 && options?.allow404) {
    return null;
  }

  if (!response.ok) {
    const body = response.status === 429 ? '' : await response.text();
    if (SHOULD_LOG_CMS_ERRORS) {
      const errorDetails = {
        path,
        url: url.toString(),
        status: response.status,
      };

      if (response.status === 429) {
        console.warn("CMS response throttled", errorDetails);
      } else {
        console.error("CMS response error", {
          ...errorDetails,
          body,
        });
      }
    }

    if (options?.allow404) {
      return null;
    }

    throw new Error(`CMS request failed for ${path}: ${response.status}`);
  }

  return (await response.json()) as T;
}

/**
 * Decide what a public fetcher should do with an error thrown by
 * requestJson. Auth failures (401) and hard server errors must propagate
 * so the layout's maintenance redirect or the route error.tsx boundary
 * can react. Bare `catch { return empty }` collapsed every backend
 * failure into a silent empty payload. See laravel-review-anti-slop-bugs.md
 * pattern #3.
 */
function propagateHardErrors(error: unknown): never {
  if (SHOULD_LOG_CMS_ERRORS) {
    console.error("[cms-client] request failed", error);
  }
  throw error;
}

async function getNavigationImpl(): Promise<ApiNavigationResponse> {
  try {
    return (
      (await requestJson<ApiNavigationResponse>("navigation")) ?? {
        header: [],
        footer: [],
      }
    );
  } catch (error) {
    // Navigation is layout-critical; if the API is hard-down we still render
    // chrome with empty menus, but propagate auth failures so the layout
    // can redirect to maintenance.
    if (error instanceof ApiAuthError) {
      throw error;
    }
    return {
      header: [],
      footer: [],
    };
  }
}

async function getHomepageImpl(): Promise<ApiHomepageResponse | null> {
  try {
    return await requestJson<ApiHomepageResponse>("homepage", {
      allow404: true,
    });
  } catch (error) {
    if (error instanceof ApiAuthError) {
      throw error;
    }
    // Non-auth hard errors (500, network) must surface rather than render a
    // blank homepage silently. error.tsx handles the thrown error.
    propagateHardErrors(error);
  }
}

export const getNavigation = cache(getNavigationImpl);
export const getHomepage = cache(getHomepageImpl);

export async function getPosts(category?: string, page?: number) {
  try {
    return (
      (await requestJson<ApiPaginatedResponse<ApiPost>>("posts", {
        searchParams: { category, page },
      })) ?? {
        data: [],
        current_page: 1,
        last_page: 1,
        total: 0,
      }
    );
  } catch (error) {
    if (error instanceof ApiAuthError) {
      throw error;
    }
    // Hard server errors (500, network) must surface so error.tsx renders
    // instead of a fake "no posts" page.
    propagateHardErrors(error);
  }
}

export async function getPost(slug: string) {
  try {
    return await requestJson<ApiPostDetailResponse>(`posts/${slug}`, {
      allow404: true,
    });
  } catch (error) {
    if (error instanceof ApiAuthError) {
      throw error;
    }
    propagateHardErrors(error);
  }
}

export async function getPreviewPost(id: string, signature: string, expires: string) {
  try {
    return await requestJson<ApiPostDetailResponse>(`previews/posts/${id}`, {
      searchParams: { signature, expires },
      allow404: true,
    });
  } catch (error) {
    if (error instanceof ApiAuthError) {
      throw error;
    }
    propagateHardErrors(error);
  }
}

export async function getPage(slug: string) {
  try {
    return await requestJson<ApiPageDetailResponse>(`pages/${slug}`, {
      allow404: true,
    });
  } catch (error) {
    if (error instanceof ApiAuthError) {
      throw error;
    }
    propagateHardErrors(error);
  }
}

export async function getPreviewPage(id: string, signature: string, expires: string) {
  try {
    return await requestJson<ApiPageDetailResponse>(`previews/pages/${id}`, {
      searchParams: { signature, expires },
      allow404: true,
    });
  } catch (error) {
    if (error instanceof ApiAuthError) {
      throw error;
    }
    propagateHardErrors(error);
  }
}

export async function getApplications(location?: string): Promise<ApiApplication[]> {
  try {
    return (
      (await requestJson<ApiApplication[]>("applications", {
        searchParams: { location },
      })) ?? []
    );
  } catch (error) {
    if (error instanceof ApiAuthError) {
      throw error;
    }
    propagateHardErrors(error);
  }
}

export async function getGallery(page?: number, perPage?: number) {
  try {
    return (
      (await requestJson<ApiPaginatedResponse<ApiGalleryItem>>("gallery", {
        searchParams: { page, per_page: perPage },
      })) ?? {
        data: [],
        current_page: 1,
        last_page: 1,
        total: 0,
      }
    );
  } catch (error) {
    if (error instanceof ApiAuthError) {
      throw error;
    }
    propagateHardErrors(error);
  }
}

export async function getJadwalSidang(params?: { date?: string; keyword?: string; page?: number; per_page?: number }) {
  try {
    return (
      (await requestJson<ApiScheduleResponse>("jadwal-sidang", {
        searchParams: params,
      })) ?? {
        data: [],
        current_page: 1,
        last_page: 1,
        per_page: 20,
        total: 0,
      }
    );
  } catch (error) {
    if (error instanceof ApiAuthError) {
      throw error;
    }
    propagateHardErrors(error);
  }
}

export async function getCaseStatistics(period?: string, caseType?: string) {
  try {
    return (
      (await requestJson<ApiCaseStatistic[]>("case-statistics", {
        searchParams: { period, case_type: caseType },
      })) ?? []
    );
  } catch (error) {
    if (error instanceof ApiAuthError) {
      throw error;
    }
    propagateHardErrors(error);
  }
}

export async function getLatestSurveys(): Promise<Record<string, ApiSurvey>> {
  try {
    return (
      (await requestJson<Record<string, ApiSurvey>>("surveys/latest")) ?? {}
    );
  } catch (error) {
    if (error instanceof ApiAuthError) {
      throw error;
    }
    propagateHardErrors(error);
  }
}

export async function searchPublicContent(query: string): Promise<ApiSearchResponse> {
  if (!query.trim()) {
    return {
      query: "",
      results: [],
    };
  }

  try {
    return (
      (await requestJson<ApiSearchResponse>("search", {
        searchParams: { q: query.trim() },
      })) ?? {
        query,
        results: [],
      }
    );
  } catch (error) {
    if (error instanceof ApiAuthError) {
      throw error;
    }
    propagateHardErrors(error);
  }
}

export async function trackVisitor(path: string, referer?: string) {
  return requestJson<{ status: string }>("visitors", {
    init: {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        path,
        referer,
      }),
    },
  });
}

export type ApiRssFeedResponse = {
  data: {
    id: number;
    source_name: string;
    title: string;
    link_url: string;
    summary: string | null;
    published_at: string | null;
  }[];
  meta: {
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
    has_more: boolean;
  };
};

export async function getRssFeed(params?: { source?: string; page?: number; per_page?: number }): Promise<ApiRssFeedResponse> {
  try {
    return (
      (await requestJson<ApiRssFeedResponse>("rss", {
        searchParams: params,
      })) ?? {
        data: [],
        meta: { total: 0, per_page: 10, current_page: 1, last_page: 1, has_more: false },
      }
    );
  } catch (error) {
    if (error instanceof ApiAuthError) {
      throw error;
    }
    propagateHardErrors(error);
  }
}

export async function getLatestMaklumatPosts(limit: number = 2) {
  const posts = await getPosts("maklumat");
  return posts.data.slice(0, limit);
}
