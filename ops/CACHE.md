# Cache and freshness runbook

How a content edit reaches a visitor on `new.pn-tanahgrogot.go.id`, which caches
stand in the way, how to verify them, and how to roll them back.

Related runbooks: `CPANEL_DEPLOYMENT.md` (deploy steps), `DEPLOYMENT.md` (host matrix).

## The freshness chain

A save in the admin SPA triggers two calls after the database commit:

1. `App\Services\Cache\CloudflareEdgeCache::purge()` sends `purge_everything` for the zone.
   Saves within 15 seconds share one purge.
2. `App\Services\Cache\FrontendRevalidator::flush()` posts to the frontend
   `/api/revalidate` route with the `x-revalidate-secret` header.

| Layer         | Holds                          | TTL  | Cleared by                       | If the clear fails          |
| ------------- | ------------------------------ | ---- | -------------------------------- | --------------------------- |
| Cloudflare    | `GET /api/v1/public/*` JSON    | 300s | `purge_everything`               | expires within 5 minutes    |
| Next data     | reads tagged `cms-public`      | 30s  | `revalidateTag`                  | expires within 30 seconds   |
| Next pages    | rendered public pages (ISR)    | 60s  | `revalidatePath("/", "layout")`  | expires within 60 seconds   |
| Browser       | JSON read by `cms-browser-client` | 60s | nothing: a purge cannot reach a browser | expires within 60 seconds |

Preview and signed draft URLs are never cached at any layer.

Both calls are fail-open. A failure is logged in `storage/logs/laravel.log` as
`cloudflare purge ...` or `frontend revalidate ...`, and the save still succeeds.

## Edge headers

`App\Http\Middleware\SetCacheHeaders` sets two headers on successful public GET reads:

```text
Cache-Control: public, max-age=60
Cloudflare-CDN-Cache-Control: public, max-age=300, stale-while-revalidate=300, stale-if-error=86400
```

- `Cache-Control` is for browsers. Cloudflare ignores it when the CDN header is present.
- `Cloudflare-CDN-Cache-Control` is read by Cloudflare only and is not forwarded to browsers.
- Never add `s-maxage`, `must-revalidate`, `proxy-revalidate` or `no-cache` to the CDN
  header. Each one switches off `stale-while-revalidate` and `stale-if-error`.
- `stale-while-revalidate=300`: after 300 seconds the first request gets the stale copy with
  status `UPDATING` while Cloudflare refetches in the background.
- `stale-if-error=86400`: if the origin answers `500`, `502`, `503` or `504`, Cloudflare keeps
  serving the stale copy for up to 24 hours. A `404` is not an error: it replaces the copy.

Source: Cloudflare docs, `cache/concepts/cache-control`, `cache/concepts/revalidation` and
`cache/concepts/cdn-cache-control`.

## Cloudflare Cache Rule

| Field     | Value                                              |
| --------- | -------------------------------------------------- |
| Zone      | `pn-tanahgrogot.go.id`, id `6d1b3653ed449a7d062cfe4dbd13b160`, Free plan |
| Ruleset   | `http_request_cache_settings`, id `630007ed5d4e41b6bc970ec1d2205e5e` |
| Rule      | id `6bdf23708e9840f9b6f7ffdbd66d58b4`, the only enabled rule |
| Match     | host `api.pn-tanahgrogot.go.id`, method `GET`, path starts `/api/v1/public/`, path does not start `/api/v1/public/previews/` |
| Action    | `set_cache_settings`: cache on, edge TTL `respect_origin` |

Desired state: `ops/cloudflare/cache-rule.json`. The other rules in the ruleset are disabled
templates that predate this work. Leave them alone.

On the Free plan `respect_origin` gives the TTL from the CDN header. An explicit Edge Cache TTL
in override mode has a floor of 2 hours on Free, so do not use that mode here.

The API token needs `Cache Rules: Edit` and `Cache: Purge` for this one zone. Keep it out of
the repository: operator secret store locally, backend `.env` on the host.

## Environment variables

Backend `.env` on the host (`config/services.php`):

| Variable                   | Purpose                                                     |
| -------------------------- | ----------------------------------------------------------- |
| `CLOUDFLARE_ZONE_ID`       | Zone id above. Empty disables the purge.                    |
| `CLOUDFLARE_API_TOKEN`     | Token with the two cache permissions.                       |
| `CLOUDFLARE_PURGE_ENABLED` | Defaults to `true`. Set `false` to stop purging.            |
| `FRONTEND_REVALIDATE_URL`  | `https://new.pn-tanahgrogot.go.id/api/revalidate`. Empty disables the call. |
| `FRONTEND_REVALIDATE_SECRET` | Must equal the frontend secret below.                     |

Frontend, on the host's docroot `.htaccess` for `new.pn-tanahgrogot.go.id`:

```apache
SetEnv FRONTEND_REVALIDATE_SECRET <same value as the backend>
```

The revalidate route fails closed: with no secret configured it answers `401` to everyone.

After editing the backend `.env`, refresh the config cache. `config:cache` must run in-process
on this host (`exec` is disabled); `ops/scripts/restart-app.php` does that.

## Verify

Edge and origin headers, from a machine that holds the runtime secret:

```bash
API_SHARED_SECRET=... node ops/scripts/edge-probe.mjs /api/v1/public/chrome
```

Expected: `200`, `cf=HIT` on the second run, `age` under 300, and the two headers from the
section above. `MISS` on the first run is normal. `EXPIRED` means stale serving is off: check
the CDN header for a directive that disables it.

Purge on save:

1. Run the probe twice until it reports `HIT`.
2. Publish or edit any content in the admin SPA.
3. Wait 20 seconds and run the probe again. It must report `MISS` or `age=0`.

Revalidate route:

```bash
curl -sS -o /dev/null -w "%{http_code}\n" -X POST https://new.pn-tanahgrogot.go.id/api/revalidate
curl -sS -o /dev/null -w "%{http_code}\n" -X POST \
  -H "x-revalidate-secret: $FRONTEND_REVALIDATE_SECRET" \
  https://new.pn-tanahgrogot.go.id/api/revalidate
```

Expected: `401`, then `200`.

Warm crawl after a frontend deploy or during a backend stall:

```bash
node ops/scripts/warm-crawl.mjs
```

Expected exit `0`: every public page returns `200`. It prints the slowest page in
milliseconds and up to 20 failures.

## Rollback

Frontend or backend code: redeploy the previous release zip with the usual deploy helper.
Both invalidation services return early when their variables are empty, and an old frontend
without the revalidate route only causes a logged warning.

Edge rule, disable first and delete only if needed. A single-rule PATCH needs the
full rule body: a partial body such as `{"enabled": false}` is rejected with `400`.

```bash
export CF_API_TOKEN=...
ZONE=6d1b3653ed449a7d062cfe4dbd13b160
RULESET=630007ed5d4e41b6bc970ec1d2205e5e
RULE=6bdf23708e9840f9b6f7ffdbd66d58b4
BODY="$(jq -c '.rules[0] | {action, action_parameters, description, expression, enabled}' ops/cloudflare/cache-rule.json)"

curl -sS -X PATCH "https://api.cloudflare.com/client/v4/zones/$ZONE/rulesets/$RULESET/rules/$RULE" \
  -H "Authorization: Bearer $CF_API_TOKEN" -H "Content-Type: application/json" \
  --data "$(echo "$BODY" | jq -c '.enabled = false')"
```

With the rule disabled every public read goes to the origin. Listing pages were measured at
11 to 18 seconds during a backend stall without the edge cache.

Restore the rule from the desired state file:

```bash
curl -sS -X PATCH "https://api.cloudflare.com/client/v4/zones/$ZONE/rulesets/$RULESET/rules/$RULE" \
  -H "Authorization: Bearer $CF_API_TOKEN" -H "Content-Type: application/json" \
  --data "$BODY"
```

## Known gaps

- `stale-if-error` has not been drilled on production. A drill needs a real origin `5xx`.
  Until then it rests on the Cloudflare documentation.
- Public data is public: Cloudflare answers unsigned requests under `/api/v1/public/*` with
  `200` for up to 5 minutes. Accepted on 2026-12-10 because the same data is on the public pages.
- A purge removes every stale copy at the edge. Right after a publish there is nothing to
  fall back on if the origin fails in that moment.
- The MySQL stall that motivated this work has no root cause yet. It needs the slow query log
  from the host, which is off and not readable with the current database user.
