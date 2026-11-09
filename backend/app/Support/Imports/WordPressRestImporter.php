<?php

namespace App\Support\Imports;

use App\Enums\ImportRunStatus;
use App\Models\ImportMapping;
use App\Models\ImportRun;
use App\Support\Imports\WordPress\WordPressImportContext;
use App\Support\Imports\WordPress\WordPressMediaImporter;
use App\Support\Imports\WordPress\WordPressPostImporter;
use App\Support\Imports\WordPress\WordPressUserResolver;
use Throwable;

/**
 * Facade for the WordPress REST import pipeline. Delegates to four specialised
 * collaborators:
 *
 *   WordPressImportContext  — shared mutable state + pure utilities
 *   WordPressPostImporter   — analyze, importPost, importPage, taxonomy
 *   WordPressMediaImporter  — image download/localization/rewrite pipeline
 *   WordPressUserResolver   — WP author → local User mapping
 *
 * Public API (analyze, import) is identical to the pre-decomposition class.
 * Protected compatibility shims preserve test-subclass access to sourceHost,
 * localizeContentMediaStructured, extractImageMime, isSafeStoredExtension,
 * and persistMediaMapping.
 */
class WordPressRestImporter
{
    /**
     * Canonical-source host for the active import. Synced to the context
     * before delegation so test subclasses that set it directly still work.
     *
     * ponytail: ticket spec names the prod host literally; we derive from
     * base URL so the same filter works in tests and prod.
     */
    protected ?string $sourceHost = null;

    protected ?WordPressImportContext $context = null;

    protected ?WordPressMediaImporter $mediaImporter = null;

    protected ?WordPressPostImporter $postImporter = null;

    protected ?WordPressUserResolver $userResolver = null;

    // ── Lazy collaborators ──────────────────────────────────────────────

    protected function context(): WordPressImportContext
    {
        $this->context ??= new WordPressImportContext;

        return $this->context;
    }

    protected function mediaImporter(): WordPressMediaImporter
    {
        $this->mediaImporter ??= new WordPressMediaImporter(
            $this->context(),
            // Late-bound closure: $this->persistMediaMapping() resolves to
            // the most-derived override, so test subclasses that replace it
            // are called instead of the delegation below.
            fn (ImportRun $run, string $canonicalUrl, string $originalUrl, string $effectiveUrl, int $mediaId, ?int $size, ?ImportMapping $legacyMapping = null) => $this->persistMediaMapping($run, $canonicalUrl, $originalUrl, $effectiveUrl, $mediaId, $size, $legacyMapping),
        );

        return $this->mediaImporter;
    }

    protected function postImporter(): WordPressPostImporter
    {
        $this->postImporter ??= new WordPressPostImporter(
            $this->context(),
            $this->mediaImporter(),
        );

        return $this->postImporter;
    }

    protected function userResolver(): WordPressUserResolver
    {
        $this->userResolver ??= new WordPressUserResolver;

        return $this->userResolver;
    }

    // ── Public API ──────────────────────────────────────────────────────

    public function analyze(string $baseUrl): array
    {
        $this->syncSourceHostToContext();

        return $this->postImporter()->analyze($baseUrl);
    }

    public function import(string $baseUrl, array $options = []): ImportRun
    {
        $ctx = $this->context();
        $baseUrl = $ctx->normalizeBaseUrl($baseUrl);
        $dryRun = (bool) ($options['dry_run'] ?? false);
        $limit = $options['limit'] ?? null;
        $startPage = (int) ($options['page'] ?? 1);
        $force = (bool) ($options['force'] ?? false);
        $withMedia = ! (bool) ($options['no_media'] ?? false);
        $sleepMs = (int) ($options['sleep_ms'] ?? 200);
        $withPages = (bool) ($options['with_pages'] ?? true);
        $onlyType = (string) ($options['only_type'] ?? '');

        $ctx->sourceHost = strtolower((string) parse_url($baseUrl, PHP_URL_HOST));
        $this->sourceHost = $ctx->sourceHost;
        $ctx->resolvedMediaMemo = [];
        $ctx->conflictWarnings = [];
        $ctx->downloadedUrlMap = [];
        $mediaSuccess = 0;
        $mediaSkipped = 0;
        $mediaFailed = 0;
        $missedInScopeUrls = [];
        $mediaWarnings = [];

        $run = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_path' => $baseUrl,
            'status' => ImportRunStatus::Running,
            'started_at' => now(),
        ]);

        try {
            $ctx->categoryMap = $this->postImporter()->fetchCategoryMap($baseUrl);
            $ctx->tagMap = $this->postImporter()->fetchTagMap($baseUrl);
            $authorId = $this->userResolver()->resolveAuthorId();
            $imported = 0;
            $skipped = 0;
            $failed = 0;
            $processed = 0;
            $totalPost = null;
            $totalPage = null;

            $wantsPosts = $onlyType !== 'page';
            $wantsPages = $withPages && $onlyType !== 'post';

            if ($wantsPosts) {
                $page = $startPage;
                $totalPages = null;

                do {
                    $response = $ctx->http()->get("{$baseUrl}/wp-json/wp/v2/posts", [
                        'per_page' => 100,
                        'page' => $page,
                        '_embed' => 1,
                    ]);

                    if ($response->status() === 400 && $page > 1) {
                        break;
                    }

                    $response->throw();
                    $totalPages ??= (int) $response->header('X-WP-TotalPages', 1);
                    $totalPost ??= (int) $response->header('X-WP-Total', 0);
                    $posts = $response->json() ?? [];

                    foreach ($posts as $wpPost) {
                        if ($limit !== null && $processed >= (int) $limit) {
                            break 2;
                        }

                        $processed++;

                        try {
                            $result = $this->postImporter()->importPost($wpPost, $baseUrl, $run, $authorId, $dryRun, $force, $withMedia);
                            $result['status'] === 'skipped' ? $skipped++ : $imported++;
                            $this->postImporter()->accumulateMediaCounters($result, $mediaSuccess, $mediaSkipped, $mediaFailed, $missedInScopeUrls, $mediaWarnings);
                        } catch (Throwable $exception) {
                            $failed++;
                            report($exception);
                        }
                    }

                    if ($sleepMs > 0) {
                        usleep($sleepMs * 1000);
                    }

                    $page++;
                } while ($page <= (int) $totalPages);
            }

            if ($wantsPages) {
                $page = 1;
                $totalPages = null;

                do {
                    $response = $ctx->http()->get("{$baseUrl}/wp-json/wp/v2/pages", [
                        'per_page' => 100,
                        'page' => $page,
                        '_embed' => 1,
                    ]);

                    if ($response->status() === 400 && $page > 1) {
                        break;
                    }

                    $response->throw();
                    $totalPages ??= (int) $response->header('X-WP-TotalPages', 1);
                    $totalPage ??= (int) $response->header('X-WP-Total', 0);
                    $pages = $response->json() ?? [];

                    foreach ($pages as $wpPage) {
                        if ($limit !== null && $processed >= (int) $limit) {
                            break 2;
                        }

                        $processed++;

                        try {
                            $result = $this->postImporter()->importPage($wpPage, $baseUrl, $run, $authorId, $dryRun, $force, $withMedia);
                            $result['status'] === 'skipped' ? $skipped++ : $imported++;
                            $this->postImporter()->accumulateMediaCounters($result, $mediaSuccess, $mediaSkipped, $mediaFailed, $missedInScopeUrls, $mediaWarnings);
                        } catch (Throwable $exception) {
                            $failed++;
                            report($exception);
                        }
                    }

                    if ($sleepMs > 0) {
                        usleep($sleepMs * 1000);
                    }

                    $page++;
                } while ($page <= (int) $totalPages);
            }

            $allWarnings = array_merge($mediaWarnings, $ctx->conflictWarnings);
            $isPartial = $failed > 0 || $mediaFailed > 0 || $missedInScopeUrls !== [];

            $run->update([
                'status' => $isPartial ? ImportRunStatus::Partial : ImportRunStatus::Success,
                'imported_count' => $imported,
                'skipped_count' => $skipped,
                'failed_count' => $failed,
                'finished_at' => now(),
                'meta_json' => [
                    'dry_run' => $dryRun,
                    'processed' => $processed,
                    'page' => $startPage,
                    'limit' => $limit !== null ? (int) $limit : null,
                    'total_posts' => $totalPost,
                    'total_pages' => $totalPage,
                    'with_pages' => $withPages,
                    'only_type' => $onlyType ?: null,
                    'media_success' => $mediaSuccess,
                    'media_skipped' => $mediaSkipped,
                    'media_failed' => $mediaFailed,
                    'warning_count' => count($allWarnings),
                    'missed_in_scope_url_count' => count($missedInScopeUrls),
                    'missed_in_scope_urls' => array_values(array_unique($missedInScopeUrls)),
                    'media_warnings' => $allWarnings,
                ],
            ]);
        } catch (Throwable $exception) {
            $run->update([
                'status' => ImportRunStatus::Failed,
                'failed_count' => $run->failed_count + 1,
                'finished_at' => now(),
                'error_message' => $exception->getMessage(),
            ]);

            throw $exception;
        }

        return $run->fresh();
    }

    // ── Protected compatibility shims (test-subclass access) ────────────

    /**
     * Sync the facade's $sourceHost to the context before media delegation.
     * Test subclasses set $this->sourceHost directly; the context is the
     * single source of truth for sub-importers.
     */
    protected function syncSourceHostToContext(): void
    {
        if ($this->sourceHost !== null) {
            $this->context()->sourceHost = $this->sourceHost;
        }
    }

    /**
     * Structured media localization — delegates to media importer.
     * Preserved as protected for test-subclass access.
     *
     * @return array{html: string, refs: array<int, array>, media_success: int, media_skipped: int, media_failed: int, warnings: array<int, mixed>, missed_in_scope_urls: array<int, string>}
     */
    protected function localizeContentMediaStructured(string $content, string $baseUrl, ImportRun $run): array
    {
        $this->syncSourceHostToContext();

        return $this->mediaImporter()->localizeContentMediaStructured($content, $baseUrl, $run);
    }

    protected function extractImageMime(string $contentType, ?string $body = null): ?string
    {
        return $this->context()->extractImageMime($contentType, $body);
    }

    protected function isSafeStoredExtension(string $storagePath): bool
    {
        return $this->context()->isSafeStoredExtension($storagePath);
    }

    /**
     * Media-mapping persistence hook. Delegates to the media importer's actual
     * implementation. When a test subclass overrides this method, the media
     * importer's injected callback resolves to the override (not this method),
     * because the closure calls $this->persistMediaMapping() with late binding.
     */
    protected function persistMediaMapping(ImportRun $run, string $canonicalUrl, string $originalUrl, string $effectiveUrl, int $mediaId, ?int $size, ?ImportMapping $legacyMapping = null): void
    {
        $this->mediaImporter()->persistMediaMapping($run, $canonicalUrl, $originalUrl, $effectiveUrl, $mediaId, $size, $legacyMapping);
    }
}
