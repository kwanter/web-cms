import "server-only";

import { shouldEmitValidationFixture } from "@/lib/api-config";
import { cachedPublicRead, PUBLIC_READ_REVALIDATE_SECONDS } from "@/lib/cms-cache";
import {
  rawQueryFromRecord,
  setDefaultAttemptObserver,
  signedCmsRequestWithRetry,
  type SignedCmsRequestOptions,
} from "@/lib/cms-transport";

import { createBudgetObserver } from "../../scripts/build-ledger.mjs";

if (process.env.BUILD_LEDGER_PATH || process.env.NEXT_PHASE === "phase-production-build") {
  setDefaultAttemptObserver(createBudgetObserver());
}
import type {
  ApiApplication,
  ApiCaseStatistic,
  ApiGalleryResponse,
  ApiHomepageResponse,
  ApiNavigationResponse,
  ApiPageDetailResponse,
  ApiPaginatedResponse,
  ApiPost,
  ApiPostDetailResponse,
  ApiScheduleResponse,
  ApiSearchResponse,
  ApiRssFeedResponse,
  ApiSurvey,
  GalleryType,
} from "@/lib/cms-types";

// Re-export so existing imports (`@/lib/cms-client`) keep working. The layout

// no longer catches ApiAuthError, but tests and other consumers reference it.
export { ApiAuthError } from "@/lib/cms-transport";
export type { ApiRssFeedResponse } from "@/lib/cms-types";

const SHOULD_LOG_CMS_ERRORS = process.env.NODE_ENV !== "production";

/**
 * Server CMS read. Bypassed only under the explicit validation-CI fixture
 * gate (build phase + CI=true + CI_ALLOW_EMPTY_CMS_PRERENDER=1), in which
 * case it resolves to null so callers can fall back to inert fixture
 * payloads. Otherwise it performs a signed Node HTTP read that throws a
 * sanitized error on any failure — it never returns null to signal a failure.
 */
async function readCms<T>(
  path: string,
  options?: Pick<SignedCmsRequestOptions, "query" | "allowUserResource404" | "onCacheInfo">,
): Promise<T | null> {
  if (shouldEmitValidationFixture()) {
    return null;
  }

  try {
    return await signedCmsRequestWithRetry<T>({ path, ...options });
  } catch (error) {
    if (SHOULD_LOG_CMS_ERRORS) {
      // Log only sanitized category info; the transport errors carry no body
      // or secret material.
      console.error("[cms-client] signed request failed", error);
    }
    throw error;
  }
}

async function getNavigationImpl(): Promise<ApiNavigationResponse> {
  // Validation fixture: render chrome with empty menus so prerender completes.
  if (shouldEmitValidationFixture()) {
    return { header: [], footer: [] };
  }

  // Navigation is layout-critical and a REQUIRED resource. Failures (401,
  // 429, 5xx, transport) must propagate so the layout throws and ISR retains
  // the prior successful page (or the error boundary renders on first miss).
  // The previous `catch { return empty menus }` collapsed every backend
  // failure into a silent empty chrome — see plan required-resource policy.
  return signedCmsRequestWithRetry<ApiNavigationResponse>({ path: "navigation" });
}

async function getHomepageImpl(): Promise<ApiHomepageResponse | null> {
  // Validation fixture: no live backend during validation CI.
  if (shouldEmitValidationFixture()) {
    return null;
  }

  // Homepage is a REQUIRED resource. A 404 here is a contract/deployment
  // failure (not a user-resource 404), so the transport throws
  // ApiContractError. `allow404` is intentionally gone.
  return signedCmsRequestWithRetry<ApiHomepageResponse>({ path: "homepage" });
}

export const getNavigation = cachedPublicRead(() => ["navigation"], getNavigationImpl);
export const getHomepage = cachedPublicRead(() => ["homepage"], getHomepageImpl);

export type ChromePayload = {
  settings: ApiHomepageResponse["settings"];
  navigation: ApiNavigationResponse;
  visitor_stats: ApiHomepageResponse["visitor_stats"];
};

async function getChromeImpl(): Promise<ChromePayload> {
  if (shouldEmitValidationFixture()) {
    return {
      settings: {},
      navigation: { header: [], footer: [] },
      visitor_stats: { total: 0, today: 0, week: 0, month: 0, year: 0 },
    };
  }

  return signedCmsRequestWithRetry<ChromePayload>({ path: "chrome" });
}

export const getChrome = cachedPublicRead(() => ["chrome"], getChromeImpl);

/** Listing query record: the cache key and the request are built from it. */
const postsQuery = (category?: string, page?: number) => ({ category, page });

// Match SetCacheHeaders. A stale listing may still render as a listing, but
// must not republish a withdrawn post when a detail request times out.
const EDGE_TTL_SECONDS = 300;

export const getPosts = cachedPublicRead(
  (category?: string, page?: number) => ["posts", rawQueryFromRecord(postsQuery(category, page))],
  async (category?: string, page?: number) => {
    let detailFreshUntil = 0;
    const listing = await readCms<ApiPaginatedResponse<ApiPost>>("posts", {
      query: postsQuery(category, page),
      onCacheInfo(status, age) {
        if (status === "STALE" || status === "UPDATING") return;
        if (status === "HIT" && age === undefined) return;
        if (age !== undefined && !/^\d+$/.test(age)) return;
        const ttl = Math.min(PUBLIC_READ_REVALIDATE_SECONDS, EDGE_TTL_SECONDS - Number(age ?? 0));
        if (ttl > 0) detailFreshUntil = Date.now() + ttl * 1000;
      },
    });
    // Store the deadline with the cached result, never renew it on a cache hit.
    return {
      ...(listing ?? { data: [], current_page: 1, last_page: 1, total: 0 }),
      detailFreshUntil,
    };
  },
);

// Cached: generateMetadata and the page body share one data-cache entry.
export const getPost = cachedPublicRead((slug: string) => ["post", slug], async (slug: string) => {
  // Detail fetcher: a 404 is a missing user-addressed resource → null, so the
  // caller invokes notFound(). Other failures throw.
  if (shouldEmitValidationFixture()) return null;
  return signedCmsRequestWithRetry<ApiPostDetailResponse>({
    path: `posts/${slug}`,
    allowUserResource404: true,
  });
});

export async function getPreviewPost(id: string, signature: string, expires: string) {
  if (shouldEmitValidationFixture()) return null;
  return signedCmsRequestWithRetry<ApiPostDetailResponse>({
    path: `previews/posts/${id}`,
    query: { signature, expires },
    allowUserResource404: true,
  });
}

export const getPage = cachedPublicRead((slug: string) => ["page", slug], async (slug: string) => {
  if (shouldEmitValidationFixture()) return null;
  return signedCmsRequestWithRetry<ApiPageDetailResponse>({
    path: `pages/${slug}`,
    allowUserResource404: true,
  });
});

export async function getPreviewPage(id: string, signature: string, expires: string) {
  if (shouldEmitValidationFixture()) return null;
  return signedCmsRequestWithRetry<ApiPageDetailResponse>({
    path: `previews/pages/${id}`,
    query: { signature, expires },
    allowUserResource404: true,
  });
}

export async function getApplications(location?: string): Promise<ApiApplication[]> {
  const response = await readCms<{ data: ApiApplication[] }>("applications", {
    // `v` versions the shared-cache key past the bare-array wire shape
    // (edge TTL 300 seconds): a pre-deploy cached array must never be unwrapped
    // as {data}.
    query: { location, v: 2 },
  });

  // Validation-CI fixture mode yields a null payload (no backend); a
  // response whose envelope lacks `data` is wire drift and must fail
  // downstream, not masquerade as an empty list.
  return response === null ? [] : response.data;
}

// Only three first-page keys. Arbitrary page numbers must not grow the data cache.
const getFirstGalleryPage = cachedPublicRead(
  (type: GalleryType) => ["gallery", type],
  (type: GalleryType) => readGallery(1, type),
);

export async function getGallery(page?: number, type?: GalleryType) {
  const tab = type === "photo" || type === "video" ? type : "all";
  return page === undefined || page === 1 ? getFirstGalleryPage(tab) : readGallery(page, tab);
}

async function readGallery(page: number, type: GalleryType) {
  return (
    (await readCms<ApiGalleryResponse>("gallery", {
      query: { page, type: type === "all" ? undefined : type },
    })) ?? {
      data: [],
      current_page: 1,
      last_page: 1,
      total: 0,
      counts: { all: 0, photo: 0, video: 0 },
    }
  );
}

export async function getJadwalSidang(params?: { date?: string; keyword?: string; page?: number; per_page?: number }) {
  return (
    (await readCms<ApiScheduleResponse>("jadwal-sidang", {
      query: params,
    })) ?? { data: [], current_page: 1, last_page: 1, per_page: 20, total: 0 }
  );
}

export async function getCaseStatistics(period?: string, caseType?: string) {
  const response = await readCms<{ data: ApiCaseStatistic[] }>("case-statistics", {
    // `v` versions the shared-cache key past the bare-array wire shape
    // (edge TTL 300 seconds): a pre-deploy cached array must never be unwrapped
    // as {data}.
    query: { period, case_type: caseType, v: 2 },
  });

  // See getApplications: fixture-mode null falls back to [], wire drift
  // must fail downstream.
  return response === null ? [] : response.data;
}

export async function getLatestSurveys(): Promise<Record<string, ApiSurvey>> {
  return (
    (await readCms<Record<string, ApiSurvey>>("surveys/latest")) ?? {}
  );
}

export async function searchPublicContent(query: string): Promise<ApiSearchResponse> {
  if (!query.trim()) {
    return { query: "", results: [] };
  }

  return (
    (await readCms<ApiSearchResponse>("search", {
      query: { q: query.trim() },
    })) ?? { query, results: [] }
  );
}

export async function trackVisitor(
  path: string,
  referer?: string,
  identity?: { clientIp?: string | null; userAgent?: string | null },
) {
  // Visitor POST uses the same transport mechanics with the runtime
  // credential. It is never cached (no fetch-cache entries) and is always
  // dynamic — the Node HTTP transport has no Next cache integration.
  if (shouldEmitValidationFixture()) {
    return { status: "skipped" };
  }

  const headers: Record<string, string> = {};
  if (identity?.clientIp) headers["X-Visitor-IP"] = identity.clientIp;
  if (identity?.userAgent) headers["X-Visitor-UA"] = identity.userAgent;

  try {
    return await signedCmsRequestWithRetry<{ status: string }>({
      path: "visitors",
      method: "POST",
      body: JSON.stringify({ path, referer }),
      headers,
    });
  } catch (error) {
    if (SHOULD_LOG_CMS_ERRORS) {
      console.error("[cms-client] visitor track failed", error);
    }
    throw error;
  }
}

export async function getRssFeed(params?: { source?: string; page?: number; per_page?: number }): Promise<ApiRssFeedResponse> {
  return (
    (await readCms<ApiRssFeedResponse>("rss", {
      query: params,
    })) ?? {
      data: [],
      meta: { total: 0, per_page: 10, current_page: 1, last_page: 1, has_more: false },
    }
  );
}

export async function getLatestMaklumatPosts(limit: number = 2) {
  const posts = await getPosts("maklumat");
  return posts.data.slice(0, limit);
}
