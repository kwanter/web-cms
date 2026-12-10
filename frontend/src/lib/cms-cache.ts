import "server-only";

import { unstable_cache } from "next/cache";
import { cache } from "react";

/**
 * Seconds a public CMS read may be served from the Next data cache.
 *
 * React's `cache()` only dedupes within one render; this spans renders, so a
 * rebuild of a listing page reuses the JSON instead of dialling the API again.
 * Kept well under the edge TTL of 300 seconds so a publish purge is not masked
 * by this layer for long.
 */
export const PUBLIC_READ_REVALIDATE_SECONDS = 30;

/** Tag shared by every cached public read, for a targeted revalidate later. */
export const PUBLIC_READ_TAG = "cms-public";

/**
 * Cache a public (unsigned-content) read in the Next data cache, keyed by the
 * caller's arguments.
 *
 * Never wrap a preview read: those URLs carry a short-lived signature and must
 * reflect the draft immediately.
 */
export function cachedPublicRead<TArgs extends unknown[], TResult>(
  buildKey: (...args: TArgs) => string[],
  load: (...args: TArgs) => Promise<TResult>,
): (...args: TArgs) => Promise<TResult> {
  // React's cache() joins an in-flight load, so generateMetadata and the page
  // body share one fetch on a cold entry; unstable_cache only hits once the
  // entry has been written.
  return cache((...args: TArgs) =>
    unstable_cache(() => load(...args), buildKey(...args), {
      revalidate: PUBLIC_READ_REVALIDATE_SECONDS,
      tags: [PUBLIC_READ_TAG],
    })(),
  );
}
