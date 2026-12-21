# Public post detail timeouts

On 2026-12-21 a cold article request returned HTTP 500 after 12.47 seconds.
Next.js exhausted its signed detail request budget. An independent API read
returned Cloudflare 522 after about 20 seconds. The category listing still
contained the published post, including its body, media and SEO fields.
The host-side reason for the connection loss remains unknown.

## Acceptance criteria

- Keep a successful detail response authoritative. Respect missing posts,
  authentication errors, invalid payloads and other non-timeout failures.
- On a transport timeout or HTTP 522, use the existing signed category feed
  for both metadata and content. Require the exact slug and category, a
  published post within its publication window, no deletion and a usable body.
  Propagate the error when the first page has no safe match.
- Preserve the existing retry budget, preview isolation and cache keys.
  Never store a listing row in the detail data cache or scan archive pages.
- Bound recovery by both the 30-second Next data TTL and the remaining
  300-second edge TTL. Reject stale or updating responses and cache hits
  without valid age information. Leave normal listing rendering unchanged.

## Implementation and checks

1. Reproduce the failed article render and metadata in the shared page tests.
   Verify the transport exposes timeouts independently of error text.
2. Classify timeouts at the transport and recover at the public detail page.
   Derive up to three related posts from the same category feed.
3. Test rejected matches, cache expiry, 404, auth and detail precedence.
   Run the suites, type checks, lint and a production-mode cold render with
   controlled API failures.

## Verification

A local standalone server used a signed loopback API with the published
listing row for post 977. With the detail endpoint silent, the previous
build returned 500 and the fixed build returned 200 with the article title
and body. Both made two detail attempts and one category listing request.
The first request can still take the full 12 seconds.

The standalone checks also covered a fast 522, expired and updating cache
entries, missing age on a cache hit, 401, 404, 500 and successful recovery
after invalidation. The focused regression tests run from `frontend/`.

```bash
npm run test -- create-post-detail-page.test.tsx cms-client.test.ts cms-transport.test.ts
```

## Rollback

Revert the fix commit and rebuild the frontend. The previous frontend was
`e65cb0e7`. No database, public API or hosting change is required.
