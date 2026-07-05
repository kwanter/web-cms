# WordPress REST Import — Production Runbook

Operational guide for migrating a WordPress site into this CMS via the
`wordpress:import-rest` command. Hardened by the ticket-1a–6 series on
branch `traycer/traycer-bright-wombat`.

**Canonical source (this migration):** `https://www.pn-tanahgrogot.go.id`
**Scope:** posts only (no pages, no menus)

---

## Preflight (mandatory)

1. **Backup database and storage before any bulk run.**
   ```bash
   # SQLite (local/rehearsal)
   cp backend/database/database.sqlite backup-$(date +%Y%m%d-%H%M).sqlite

   # MySQL (production)
   mysqldump -u <user> -p <db> > backup-$(date +%Y%m%d-%H%M).sql

   # Media storage
   tar czf storage-imports-$(date +%Y%m%d-%H%M).tgz backend/storage/app/public/imports
   ```

2. **Confirm PHP memory limit ≥ 512M.** The default 128M exhausts during
   media streaming around ~50 posts. Override per-invocation:
   ```bash
   php -d memory_limit=512M artisan ...
   ```
   For production web/runtime, set this in `php.ini` or the FPM pool, not
   only on the CLI.

3. **Confirm the source is reachable and REST is enabled:**
   ```bash
   curl -sI "https://www.pn-tanahgrogot.go.id/wp-json/wp/v2/posts?per_page=1" | head -1
   ```
   Expect `HTTP/2 200`. If 401/403/404, REST is disabled or the host is wrong.

---

## Rehearsal sequence (run before every full import)

The `wordpress:audit-rest-import` command's description defines the canonical
rehearsal order. Run all four steps against a staging copy of the DB first.

### Step 1 — Analyze

Reads totals, categories, tags, and a sample of posts/pages without writing.

```bash
php artisan wordpress:analyze-rest https://www.pn-tanahgrogot.go.id
```

Verify:
- `Posts:` count matches expectations (~854 for this source).
- Every category row has a `Mapped To` value. Unmapped categories need a
  mapping added before import.
- No fatal error in `Sample posts` table.

### Step 2 — Dry-run

Fetches and parses posts/media but writes nothing. Validates that the source
contracts hold across the full set without mutating the DB.

```bash
php -d memory_limit=512M artisan wordpress:import-rest \
  https://www.pn-tanahgrogot.go.id \
  --only-type=post --no-pages --limit=10 --dry-run
```

Expect `status success` with 0 skipped / 0 failed.

### Step 3 — Small live import

Imports a handful of posts with media to a staging DB.

```bash
php -d memory_limit=512M artisan wordpress:import-rest \
  https://www.pn-tanahgrogot.go.id \
  --only-type=post --no-pages --limit=10 --sleep-ms=300
```

`--sleep-ms=300` throttles requests so the source server is not hammered.

### Step 4 — Audit

Read-only integrity check on imported posts.

```bash
php artisan wordpress:audit-rest-import https://www.pn-tanahgrogot.go.id
```

Expected on a clean rehearsal: `Audit passed: no unresolved in-scope
source-site image URLs remain in imported posts.`

---

## Full production import

Run from the project root. Always with raised memory limit and throttle.

```bash
php -d memory_limit=512M artisan wordpress:import-rest \
  https://www.pn-tanahgrogot.go.id \
  --only-type=post --no-pages --sleep-ms=300 \
  2>&1 | tee import-$(date +%Y%m%d-%H%M).log
```

**Duration:** for ~854 posts with media, expect 30–60 minutes wall-clock
depending on source latency and media sizes.

### Resumability

The command is idempotent via `ImportMapping`. If the run dies (OOM, network,
Ctrl-C):

1. Re-run the **exact same command**. Already-mapped posts skip; the run
   continues from where it stopped.
2. Do not pass `--force` unless you want to bypass the skip guard. Broad
   `--force` re-downloads every media file.

### Status interpretation

The command's final line reports aggregate status:

| Status | Meaning | Action |
|---|---|---|
| `success` | Every post imported or skipped cleanly, no media failures | None |
| `partial` | One or more media downloads failed, or in-scope URLs remained | Inspect `missed_in_scope_urls` and `media_warnings` in the run's `meta_json` |
| `failed` | Import aborted before completing the batch | Re-run; check log |

A `partial` run is **expected for any site with broken or external media**
and is not itself a blocker — the audit step tells you which specific URLs
need attention.

---

## Post-import audit

```bash
php artisan wordpress:audit-rest-import https://www.pn-tanahgrogot.go.id
```

The audit reports, per category:

- **Unresolved in-scope source-site image URLs** — blocker. These are images
  that should have been downloaded but weren't. Investigate each.
- **External-host image URLs (not failure)** — third-party hosts (e.g.
  `igj.or.id`, `test.pn-tanahgrogot.go.id`). Intentionally skipped; left as
  source links. Review for content policy if needed.
- **Non-image source-site uploads (not failure)** — `.pdf`, `.heic`, etc.
  Intentionally skipped; the importer only localizes image MIME types.
- **Localized images with missing `MediaFile` row** — blocker. Indicates a
  persistence integrity issue.
- **Localized images with missing `wordpress-rest:media-url` mapping** —
  blocker. Indicates a mapping write failure.

### Inspecting a specific failure

```bash
php artisan tinker --execute='
use App\Models\ImportRun;
$run = ImportRun::latest()->first();
$meta = $run->meta_json ?? [];
echo "missed_in_scope_urls=" . count($meta["missed_in_scope_urls"] ?? []) . "\n";
$counts = array_count_values(array_map(fn($w) => $w["type"] ?? "?", $meta["media_warnings"] ?? []));
echo "warnings=" . json_encode($counts) . "\n";
'
```

Warning types and their meaning:

| Type | Cause |
|---|---|
| `non_image_skipped` | Source URL is a PDF/document — intentionally skipped |
| `external_skipped` | URL on a third-party host — intentionally skipped |
| `canonical_probe_failed` | Responsive variant localized but unsized-original retry failed — file is on disk, retry later |
| `download_failed` | HTTP error or unreachable — often a 404 on the source itself |
| `persistence_failed` | Local `MediaFile` or mapping write failed — check disk/permissions |

### Re-running failed media only

There is no dedicated "retry failed media" subcommand. Re-running the same
import command will retry `media_complete=false` posts on normal reruns
(ticket 2 behavior) without needing `--force`. For posts where the source
itself returns 404, no retry will help — the file is gone from the origin.

---

## Spot-check (manual QA)

After a green audit:

1. **Public listing page** — verify post titles, excerpts, and featured
   images render.
2. **Public detail page** — verify inline images render from local
   `/storage/imports/wordpress/...` paths (no `pn-tanahgrogot.go.id`
   URLs in `img[src]`).
3. **CMS admin → Posts** — verify the post list, featured thumbnails, and
   that editing a migrated post preserves its slug and body.
4. **CMS admin → Files** — verify imported media appears and is marked as
   in-use (delete protection from ticket 4 should prevent removal while a
   post references it).

---

## Rollback

If a production import must be reversed:

1. Restore the DB backup from preflight step 1.
2. Restore `backend/storage/app/public/imports/` from the storage backup
   (or delete the directory entirely — the importer recreates it).
3. Clear caches: `php artisan optimize:clear`.

Do not attempt row-by-row deletion of imported posts as a rollback path —
the DB restore is authoritative.

---

## Known operational constraints

- **Memory limit:** default 128M is insufficient. Always override to ≥ 512M.
- **`--sleep-ms`:** keep at 300+ for production to avoid source-side rate
  limits or WAF blocks.
- **No local responsive derivatives:** the importer does not generate new
  image sizes; it localizes what the source serves and collapses srcset
  when variants canonicalize to one stored file (ticket 1b).
- **No pages by default:** `--no-pages` is required for posts-only scope.
  Pages can be migrated in a separate, deliberate pass.
- **Lost source media is unrecoverable:** if the origin returns 404 for an
  image, the audit will permanently list it as unresolved. Manual re-upload
  via CMS admin is the only remedy.
