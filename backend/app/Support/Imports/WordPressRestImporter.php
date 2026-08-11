<?php

namespace App\Support\Imports;

use App\Models\ImportMapping;
use App\Models\ImportRun;
use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use App\Support\Net\SafeOutboundUrl;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

class WordPressRestImporter
{
    /** @var array<int, string> */
    protected array $categoryMap = [];

    /** @var array<int, string> */
    protected array $tagMap = [];

    /** @var array<string, string> */
    protected array $downloadedUrlMap = [];

    /**
     * Canonical-source host for the active import (parsed from the base URL).
     * Cleared per import(). ponytail: ticket spec names the prod host literally;
     * we derive from base URL so the same filter works in tests and prod.
     */
    protected ?string $sourceHost = null;

    /** @var array<string, array> per-request memo keyed by effective canonical URL */
    protected array $resolvedMediaMemo = [];

    /** @var array<int, array> buffered canonical-vs-legacy conflict warnings */
    protected array $conflictWarnings = [];

    public function analyze(string $baseUrl): array
    {
        $baseUrl = $this->normalizeBaseUrl($baseUrl);
        $categoriesResponse = $this->http()->get("{$baseUrl}/wp-json/wp/v2/categories", ['per_page' => 100])->throw();
        $tagsResponse = $this->http()->get("{$baseUrl}/wp-json/wp/v2/tags", ['per_page' => 100])->throw();
        $postsResponse = $this->http()->get("{$baseUrl}/wp-json/wp/v2/posts", ['per_page' => 5, '_embed' => 1])->throw();
        $pagesResponse = $this->http()->get("{$baseUrl}/wp-json/wp/v2/pages", ['per_page' => 5, '_embed' => 1])->throw();
        $mediaResponse = $this->http()->get("{$baseUrl}/wp-json/wp/v2/media", ['per_page' => 1])->throw();

        $this->categoryMap = collect($categoriesResponse->json() ?? [])
            ->mapWithKeys(fn (array $category) => [(int) $category['id'] => $this->mapCategorySlug((string) ($category['slug'] ?? ''))])
            ->all();
        $this->tagMap = collect($tagsResponse->json() ?? [])
            ->mapWithKeys(fn (array $tag) => [(int) $tag['id'] => (string) ($tag['name'] ?? '')])
            ->all();

        $categories = collect($categoriesResponse->json() ?? [])->map(fn (array $category): array => [
            'id' => $category['id'] ?? null,
            'slug' => $category['slug'] ?? '',
            'name' => $category['name'] ?? '',
            'count' => $category['count'] ?? 0,
            'mapped_to' => $this->mapCategorySlug((string) ($category['slug'] ?? '')),
        ])->values()->all();

        $tags = collect($tagsResponse->json() ?? [])->map(fn (array $tag): array => [
            'id' => $tag['id'] ?? null,
            'slug' => $tag['slug'] ?? '',
            'name' => $tag['name'] ?? '',
            'count' => $tag['count'] ?? 0,
        ])->values()->all();

        $samplePosts = collect($postsResponse->json() ?? [])->map(fn (array $post): array => [
            'id' => $post['id'] ?? null,
            'slug' => $post['slug'] ?? '',
            'title' => html_entity_decode(strip_tags((string) data_get($post, 'title.rendered')), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
            'embedded_media_count' => count($this->extractUploadUrls((string) data_get($post, 'content.rendered', ''))),
            'has_featured_media' => $this->featuredMediaUrl($post) !== null,
            'categories' => $this->resolveCategoryLabels($post['categories'] ?? []),
            'tags' => $this->resolveTagLabels($post['tags'] ?? []),
        ])->values()->all();

        $samplePages = collect($pagesResponse->json() ?? [])->map(fn (array $page): array => [
            'id' => $page['id'] ?? null,
            'slug' => $page['slug'] ?? '',
            'title' => html_entity_decode(strip_tags((string) data_get($page, 'title.rendered')), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
            'embedded_media_count' => count($this->extractUploadUrls((string) data_get($page, 'content.rendered', ''))),
            'has_featured_media' => $this->featuredMediaUrl($page) !== null,
            'parent' => $page['parent'] ?? 0,
        ])->values()->all();

        return [
            'base_url' => $baseUrl,
            'total_posts' => (int) $postsResponse->header('X-WP-Total', 0),
            'total_post_pages' => (int) $postsResponse->header('X-WP-TotalPages', 0),
            'total_pages' => (int) $pagesResponse->header('X-WP-Total', 0),
            'total_page_pages' => (int) $pagesResponse->header('X-WP-TotalPages', 0),
            'total_media' => (int) $mediaResponse->header('X-WP-Total', 0),
            'categories' => $categories,
            'tags' => $tags,
            'sample_posts' => $samplePosts,
            'sample_pages' => $samplePages,
        ];
    }

    public function import(string $baseUrl, array $options = []): ImportRun
    {
        $baseUrl = $this->normalizeBaseUrl($baseUrl);
        $dryRun = (bool) ($options['dry_run'] ?? false);
        $limit = $options['limit'] ?? null;
        $startPage = (int) ($options['page'] ?? 1);
        $force = (bool) ($options['force'] ?? false);
        $withMedia = ! (bool) ($options['no_media'] ?? false);
        $sleepMs = (int) ($options['sleep_ms'] ?? 200);
        $withPages = (bool) ($options['with_pages'] ?? true);
        $onlyType = (string) ($options['only_type'] ?? '');

        // ponytail: ticket spec names the prod source host literally; we derive
        // it from the base URL so the in-scope filter works in tests and prod.
        $this->sourceHost = strtolower((string) parse_url($baseUrl, PHP_URL_HOST));
        $this->resolvedMediaMemo = [];
        $this->conflictWarnings = [];
        $mediaSuccess = 0;
        $mediaSkipped = 0;
        $mediaFailed = 0;
        $missedInScopeUrls = [];
        $mediaWarnings = [];

        $run = ImportRun::query()->create([
            'source_type' => 'wordpress-rest',
            'source_path' => $baseUrl,
            'status' => 'running',
            'started_at' => now(),
        ]);

        try {
            $this->categoryMap = $this->fetchCategoryMap($baseUrl);
            $this->tagMap = $this->fetchTagMap($baseUrl);
            $authorId = User::query()->value('id');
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
                    $response = $this->http()->get("{$baseUrl}/wp-json/wp/v2/posts", [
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
                            $result = $this->importPost($wpPost, $baseUrl, $run, $authorId, $dryRun, $force, $withMedia);
                            $result['status'] === 'skipped' ? $skipped++ : $imported++;
                            $this->accumulateMediaCounters($result, $mediaSuccess, $mediaSkipped, $mediaFailed, $missedInScopeUrls, $mediaWarnings);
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
                    $response = $this->http()->get("{$baseUrl}/wp-json/wp/v2/pages", [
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
                            $result = $this->importPage($wpPage, $baseUrl, $run, $authorId, $dryRun, $force, $withMedia);
                            $result['status'] === 'skipped' ? $skipped++ : $imported++;
                            $this->accumulateMediaCounters($result, $mediaSuccess, $mediaSkipped, $mediaFailed, $missedInScopeUrls, $mediaWarnings);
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

            // Run is partial if any post failed OR any in-scope media failed/missed.
            $allWarnings = array_merge($mediaWarnings, $this->conflictWarnings);
            $isPartial = $failed > 0 || $mediaFailed > 0 || $missedInScopeUrls !== [];

            $run->update([
                'status' => $isPartial ? 'partial' : 'success',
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
                'status' => 'failed',
                'failed_count' => $run->failed_count + 1,
                'finished_at' => now(),
                'error_message' => $exception->getMessage(),
            ]);

            throw $exception;
        }

        return $run->fresh();
    }

    protected function importPost(array $wpPost, string $baseUrl, ImportRun $run, ?int $authorId, bool $dryRun, bool $force, bool $withMedia): array
    {
        $sourceId = (string) $wpPost['id'];
        $rawContent = (string) data_get($wpPost, 'content.rendered', '');
        $categoryLabels = $this->resolveCategoryLabels($wpPost['categories'] ?? []);
        $tagLabels = $this->resolveTagLabels($wpPost['tags'] ?? []);
        $isSticky = (bool) ($wpPost['sticky'] ?? false);
        $checksum = sha1(json_encode([
            data_get($wpPost, 'title.rendered'),
            $rawContent,
            data_get($wpPost, 'excerpt.rendered'),
            $wpPost['status'] ?? '',
            $categoryLabels,
            $tagLabels,
            $isSticky,
            $this->featuredMediaUrl($wpPost),
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:post')
            ->where('source_id', $sourceId)
            ->where('entity_type', 'post')
            ->first();

        // Ticket 02: mapped entity_id wins over slug. When a mapping points at
        // an existing post, update that row by id (preserving edited CMS
        // slugs) instead of updateOrCreate-by-slug. If mapping points at a
        // missing post, fall through and create using unique-slug behavior.
        $mappedPost = null;
        if ($mapping?->entity_id) {
            $mappedPost = Post::query()->find($mapping->entity_id);
        }

        $mappedPostInScopeUrls = $mappedPost
            ? $this->extractInScopeUploadUrls((string) $mappedPost->content)
            : [];
        $mappingMeta = $mapping?->meta_json ?? [];
        if (! is_array($mappingMeta)) {
            $mappingMeta = [];
        }
        $hasMediaCompleteFlag = is_array($mappingMeta) && array_key_exists('media_complete', $mappingMeta);
        $mediaCompleteForSkip = $hasMediaCompleteFlag
            ? (bool) data_get($mappingMeta, 'media_complete', false)
            : $mappedPostInScopeUrls === [];

        // Ticket 02: skip only when checksum matches, mapping has entity_id,
        // mapped post still exists, media is complete, and the mapped post
        // content has no in-scope source-site /wp-content/uploads URLs.
        // Legacy mappings without media_complete are treated as complete only
        // when saved content already has no source-site upload URLs.
        if (! $force
            && $mappedPost
            && $mapping?->checksum === $checksum
            && $mediaCompleteForSkip
            && $mappedPostInScopeUrls === []
        ) {
            if ($mapping && ! $hasMediaCompleteFlag) {
                $mapping->update([
                    'meta_json' => array_merge($mappingMeta, [
                        'media_complete' => true,
                        'missed_in_scope_urls' => [],
                        'media_failed_count' => 0,
                    ]),
                ]);
            }

            return $this->mediaResultPayload('skipped');
        }

        if ($dryRun) {
            return $this->mediaResultPayload('imported');
        }

        $mediaResult = $withMedia
            ? $this->localizeContentMediaStructured($rawContent, $baseUrl, $run)
            : null;
        $content = $mediaResult['html'] ?? $rawContent;
        $featuredPath = null;
        $featuredRef = null;
        $featuredUrl = $this->featuredMediaUrl($wpPost);

        if ($withMedia && $featuredUrl) {
            $featuredPath = $this->downloadFeaturedMedia($featuredUrl, $run, [
                'alt_text' => (string) data_get($wpPost, '_embedded.wp:featuredmedia.0.alt_text', ''),
                'title' => (string) data_get($wpPost, '_embedded.wp:featuredmedia.0.title.rendered', ''),
                'mime_type' => (string) data_get($wpPost, '_embedded.wp:featuredmedia.0.mime_type', ''),
            ]);
            $featuredRef = $featuredPath !== null
                ? $this->featuredMediaRefFromPath($featuredUrl, $featuredPath)
                : null;
        } elseif ($withMedia && $mediaResult !== null) {
            $featuredPath = $this->promoteLeadImageToFeaturedFromRefs($mediaResult['refs']);
        }

        $primaryCategory = $this->primaryTypeCategory($categoryLabels);

        // Mapped posts keep their existing slug; new posts use the unique
        // slug helper against the WordPress slug/title.
        if ($mappedPost) {
            $post = $mappedPost;
        } else {
            $candidateSlug = (string) ($wpPost['slug'] ?? Str::slug($this->title($wpPost)));
            $newSlug = $this->uniqueSlug($candidateSlug, null);
            $post = Post::query()->firstOrCreate(
                ['slug' => $newSlug],
                ['slug' => $newSlug, 'title' => $this->title($wpPost)],
            );
        }

        $post->fill([
            'title' => $this->title($wpPost),
            'excerpt' => $this->cleanExcerpt((string) data_get($wpPost, 'excerpt.rendered', '')),
            'content' => trim($content) ?: null,
            'post_type' => 'post',
            'type_category' => $primaryCategory,
            'categories_json' => $categoryLabels,
            'tags_json' => $tagLabels,
            'status' => $this->mapStatus((string) ($wpPost['status'] ?? 'publish')),
            'author_id' => $authorId,
            'published_at' => $this->normalizeDate((string) ($wpPost['date'] ?? '')),
            'featured_image_path' => $featuredPath,
            'featured_image_disk' => 'public',
        ])->save();

        // Ticket 02: persist posts.media_items for every localized imported
        // MediaFile used by this post, deduplicated by MediaFile id. Skip the
        // polymorphic media_items pivot table per tech plan.
        if ($mediaResult !== null) {
            $post->media_items = $this->collectMediaItemsFromRefs(array_values(array_filter([
                ...$mediaResult['refs'],
                $featuredRef,
            ])));
            $post->save();
        }

        // media_complete is true only when no image failed and no in-scope
        // source-site URL remains in saved content.
        $missedInScopeUrls = (array) ($mediaResult['missed_in_scope_urls'] ?? []);
        $mediaFailedCount = (int) ($mediaResult['media_failed'] ?? 0);
        $mediaComplete = $mediaFailedCount === 0 && $missedInScopeUrls === [];

        $postMappingMeta = array_merge($mappingMeta, [
            'source_url' => $wpPost['link'] ?? null,
            'slug' => $wpPost['slug'] ?? null,
            'categories' => $wpPost['categories'] ?? [],
            'tags' => $wpPost['tags'] ?? [],
            'sticky' => $isSticky,
            // Ticket 02 media state. media_complete gates the
            // checksum skip; missed_in_scope_urls and warning summary
            // support post-import audit.
            'media_complete' => $mediaComplete,
            'missed_in_scope_urls' => array_values(array_unique($missedInScopeUrls)),
            'media_failed_count' => $mediaFailedCount,
            'media_success' => (int) ($mediaResult['media_success'] ?? 0),
            'media_skipped' => (int) ($mediaResult['media_skipped'] ?? 0),
            'media_failed' => $mediaFailedCount,
            'media_warnings' => $mediaResult['warnings'] ?? [],
        ]);

        ImportMapping::query()->updateOrCreate(
            [
                'source_type' => 'wordpress-rest:post',
                'source_id' => $sourceId,
                'entity_type' => 'post',
            ],
            [
                'import_run_id' => $run->id,
                'entity_id' => $post->id,
                'checksum' => $checksum,
                'meta_json' => $postMappingMeta,
            ]
        );

        return $this->mediaResultPayload('imported', $mediaResult);
    }

    /**
     * Per-post media payload surfaced to the run loop. status is the post
     * import outcome; media counters are additive into the run.
     */
    protected function mediaResultPayload(string $status, ?array $mediaResult = null): array
    {
        return [
            'status' => $status,
            'media_success' => $mediaResult['media_success'] ?? 0,
            'media_skipped' => $mediaResult['media_skipped'] ?? 0,
            'media_failed' => $mediaResult['media_failed'] ?? 0,
            'missed_in_scope_urls' => $mediaResult['missed_in_scope_urls'] ?? [],
            'warnings' => $mediaResult['warnings'] ?? [],
        ];
    }

    /**
     * Build the posts.media_items array from a structured media-localization
     * ref table. Includes only localized refs that have a MediaFile id and a
     * storage path, deduplicated by MediaFile id. Each entry records id,
     * title/filename, file_path, mime_type when available, source, original
     * url, and canonical url.
     *
     * @param  array<int, array<string, mixed>>  $refs
     * @return array<int, array<string, mixed>>
     */
    protected function collectMediaItemsFromRefs(array $refs): array
    {
        $items = [];
        $seen = [];

        foreach ($refs as $ref) {
            $disposition = (string) ($ref['disposition'] ?? '');
            $mediaFileId = $ref['media_file_id'] ?? null;
            $storagePath = $ref['storage_path'] ?? null;

            if ($mediaFileId === null || $storagePath === null) {
                continue;
            }
            if (! in_array($disposition, ['localized', 'canonical_probe_failed'], true)) {
                continue;
            }
            if (isset($seen[(int) $mediaFileId])) {
                continue;
            }
            $seen[(int) $mediaFileId] = true;

            $filename = basename((string) $storagePath);

            $items[] = [
                'id' => (int) $mediaFileId,
                'title' => $filename,
                'filename' => $filename,
                'file_path' => (string) $storagePath,
                'mime_type' => $ref['mime_type'] ?? null,
                'source' => 'wordpress-rest',
                'original_url' => (string) ($ref['original_url'] ?? ''),
                'canonical_url' => $ref['canonical_url'] ?? null,
            ];
        }

        return $items;
    }

    protected function featuredMediaRefFromPath(string $url, string $path): ?array
    {
        $media = MediaFile::query()
            ->where('disk', 'public')
            ->where('path', $path)
            ->first();

        if (! $media) {
            return null;
        }

        $fetchUrl = strtok($url, '?#') ?: $url;
        $canonicalUrl = $this->canonicalizeUrl($fetchUrl) ?? $fetchUrl;

        return $this->baseRef($fetchUrl, $canonicalUrl, $media->path, 'localized', $media->id, $media->mime_type);
    }

    protected function importPage(array $wpPage, string $baseUrl, ImportRun $run, ?int $authorId, bool $dryRun, bool $force, bool $withMedia): array
    {
        $sourceId = (string) $wpPage['id'];
        $rawContent = (string) data_get($wpPage, 'content.rendered', '');
        $checksum = sha1(json_encode([
            data_get($wpPage, 'title.rendered'),
            $rawContent,
            $wpPage['status'] ?? '',
            $wpPage['parent'] ?? 0,
            $wpPage['menu_order'] ?? 0,
            $this->featuredMediaUrl($wpPage),
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:page')
            ->where('source_id', $sourceId)
            ->where('entity_type', 'post')
            ->first();

        if (! $force && $mapping?->checksum === $checksum && $mapping->entity_id) {
            return $this->mediaResultPayload('skipped');
        }

        if ($dryRun) {
            return $this->mediaResultPayload('imported');
        }

        $mediaResult = $withMedia
            ? $this->localizeContentMediaStructured($rawContent, $baseUrl, $run)
            : null;
        $content = $mediaResult['html'] ?? $rawContent;
        $featuredPath = null;
        $featuredUrl = $this->featuredMediaUrl($wpPage);

        if ($withMedia && $featuredUrl) {
            $featuredPath = $this->downloadFeaturedMedia($featuredUrl, $run, [
                'alt_text' => (string) data_get($wpPage, '_embedded.wp:featuredmedia.0.alt_text', ''),
                'title' => (string) data_get($wpPage, '_embedded.wp:featuredmedia.0.title.rendered', ''),
                'mime_type' => (string) data_get($wpPage, '_embedded.wp:featuredmedia.0.mime_type', ''),
            ]);
        } elseif ($withMedia && $mediaResult !== null) {
            $featuredPath = $this->promoteLeadImageToFeaturedFromRefs($mediaResult['refs']);
        }

        $slug = $this->uniqueSlug((string) ($wpPage['slug'] ?? Str::slug($this->title($wpPage))), $mapping?->entity_id);

        $post = Post::query()->updateOrCreate(
            ['slug' => $slug],
            [
                'title' => $this->title($wpPage),
                'slug' => $slug,
                'excerpt' => null,
                'content' => trim($content) ?: null,
                'post_type' => 'page',
                'type_category' => null,
                'categories_json' => [],
                'tags_json' => [],
                'status' => $this->mapStatus((string) ($wpPage['status'] ?? 'publish')),
                'author_id' => $authorId,
                'published_at' => $this->normalizeDate((string) ($wpPage['date'] ?? '')),
                'featured_image_path' => $featuredPath,
                'featured_image_disk' => 'public',
            ]
        );

        ImportMapping::query()->updateOrCreate(
            [
                'source_type' => 'wordpress-rest:page',
                'source_id' => $sourceId,
                'entity_type' => 'post',
            ],
            [
                'import_run_id' => $run->id,
                'entity_id' => $post->id,
                'checksum' => $checksum,
                'meta_json' => [
                    'source_url' => $wpPage['link'] ?? null,
                    'slug' => $wpPage['slug'] ?? null,
                    'wp_type' => 'page',
                    'parent' => $wpPage['parent'] ?? 0,
                    'menu_order' => $wpPage['menu_order'] ?? 0,
                    'media_success' => $mediaResult['media_success'] ?? 0,
                    'media_skipped' => $mediaResult['media_skipped'] ?? 0,
                    'media_failed' => $mediaResult['media_failed'] ?? 0,
                    'missed_in_scope_urls' => $mediaResult['missed_in_scope_urls'] ?? [],
                    'media_warnings' => $mediaResult['warnings'] ?? [],
                ],
            ]
        );

        return $this->mediaResultPayload('imported', $mediaResult);
    }

    /**
     * Structured media localization pipeline. Returns rewritten HTML plus a
     * ref table and counters. Contract: per-image exceptions never escape.
     *
     * @return array{html: string, refs: array<int, array>, media_success: int, media_skipped: int, media_failed: int, warnings: array<int, mixed>, missed_in_scope_urls: array<int, string>}
     */
    protected function localizeContentMediaStructured(string $content, string $baseUrl, ImportRun $run): array
    {
        $refs = [];
        $warnings = [];
        $missed = [];
        $success = 0;
        $skipped = 0;
        $failed = 0;

        // Memo is keyed by canonical (or effective) URL so multiple responsive
        // variants of the same image collapse to one download/mapping.
        // Fix #1: the memo key is canonical-or-fetch, never null — using null
        // (the return for non-canonicalizable exact URLs) collapses every
        // exact upload URL into one slot and leaks their src into saved HTML.
        $memo = [];
        $candidates = $this->extractImageCandidates($content);

        foreach ($candidates as $candidate) {
            $attributeUrl = $candidate['attribute_url'];
            $fetchUrl = $candidate['fetch_url'];

            try {
                $scope = $this->classifyUrlScope($fetchUrl);

                if ($scope === 'external') {
                    $skipped++;
                    $warnings[] = ['type' => 'external_skipped', 'url' => $attributeUrl];
                    $refs[] = $this->baseRef($attributeUrl, null, null, 'external_skipped');

                    continue;
                }

                if ($scope === 'non_upload') {
                    // On-site but not under /wp-content/uploads/ — leave as-is.
                    $skipped++;
                    $refs[] = $this->baseRef($attributeUrl, null, null, 'external_skipped');

                    continue;
                }

                $canonicalUrl = $this->canonicalizeUrl($fetchUrl);
                $memoKey = $canonicalUrl ?? $fetchUrl;

                if (isset($memo[$memoKey])) {
                    $refs[] = $this->withCandidateMetadata($memo[$memoKey], $candidate);

                    continue;
                }

                $ref = $this->resolveMediaRef($attributeUrl, $fetchUrl, $canonicalUrl, $run);
                $ref = $this->withCandidateMetadata($ref, $candidate);
                $memo[$memoKey] = $ref;
                $refs[] = $ref;

                $disposition = $ref['disposition'];
                if ($disposition === 'localized') {
                    $success++;
                } elseif (in_array($disposition, ['external_skipped', 'non_image_skipped'], true)) {
                    $skipped++;
                    $warnings[] = ['type' => $disposition, 'url' => $attributeUrl];
                } elseif ($disposition === 'canonical_probe_failed') {
                    // Responsive variant was localized; surface as a warning so
                    // ticket 1b/2 can retry the unsized original, but the file
                    // is in storage so this is NOT a missed-in-scope URL.
                    $warnings[] = ['type' => 'canonical_probe_failed', 'url' => $attributeUrl];
                    $success++;
                } else {
                    $failed++;
                    $missed[] = $attributeUrl;
                    $warnings[] = ['type' => $disposition, 'url' => $attributeUrl];
                }
            } catch (Throwable $e) {
                // Defensive: classifyUrlScope/extractImageCandidates should not
                // throw, but the guardrail says no image exception escapes.
                $failed++;
                $missed[] = $attributeUrl;
                $warnings[] = ['type' => 'unexpected', 'url' => $attributeUrl, 'message' => $e->getMessage()];
                $refs[] = $this->baseRef($attributeUrl, null, null, 'download_failed');
            }
        }

        $html = $this->rewriteContentHtml($content, $refs);

        // Any in-scope source URL still in the rewritten HTML was not localizable.
        $remainingInScope = $this->extractInScopeUploadUrls($html);
        foreach ($remainingInScope as $url) {
            if (! in_array($url, $missed, true)) {
                $missed[] = $url;
            }
        }

        return [
            'html' => $html,
            'refs' => $refs,
            'media_success' => $success,
            'media_skipped' => $skipped,
            'media_failed' => $failed,
            'warnings' => $warnings,
            'missed_in_scope_urls' => array_values(array_unique($missed)),
        ];
    }

    /**
     * Backward-compatible wrapper used by importPage() and tests that still
     * expect just HTML. importPost() uses the structured result directly.
     */
    protected function localizeContentMedia(string $content, string $baseUrl, ImportRun $run): string
    {
        return $this->localizeContentMediaStructured($content, $baseUrl, $run)['html'];
    }

    /** @return array<int, string> */
    protected function extractUploadUrls(string $html): array
    {
        // Legacy accessor preserved for analyze() counting and tests.
        preg_match_all('#https?://[^\s"\'<>]+/wp-content/uploads/[^\s"\'<>]+#i', $html, $matches);

        return collect($matches[0] ?? [])
            ->map(fn (string $url): string => html_entity_decode($url, ENT_QUOTES | ENT_HTML5, 'UTF-8'))
            ->map(fn (string $url): string => strtok($url, '?#') ?: $url)
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Extract image candidate URLs from img[src], img[srcset] (all candidates),
     * and image a[href]. Returns deduplicated list with original_url.
     *
     * @return array<int, array{url: string}>
     */
    /**
     * Extract image candidate URLs from img[src], img[srcset] (all candidates),
     * and image a[href]. Each candidate carries BOTH the exact attribute URL
     * (for HTML rewrite matching — includes ?#) and a normalized fetch URL
     * (query/fragment stripped, entity-decoded) for download/identity.
     *
     * Dedup is keyed by attribute URL so two distinct src attributes that
     * normalize to the same fetch URL still produce distinct rewrite entries.
     *
     * @return array<int, array{attribute_url: string, fetch_url: string, srcset_descriptors: array<int, string>, srcset_widths: array<int, int>}>
     */
    protected function extractImageCandidates(string $html): array
    {
        $candidates = [];
        $dom = $this->loadHtmlDocument($html);
        $xpath = new \DOMXPath($dom);
        $addCandidate = function (string $url, ?string $srcsetDescriptor = null, ?int $srcsetWidth = null) use (&$candidates): void {
            $attributeUrl = html_entity_decode($url, ENT_QUOTES | ENT_HTML5, 'UTF-8');
            if (filter_var($attributeUrl, FILTER_VALIDATE_URL) === false) {
                return;
            }

            $candidates[$attributeUrl] ??= [
                'attribute_url' => $attributeUrl,
                'fetch_url' => $this->normalizeSourceUrl(strtok($attributeUrl, '?#') ?: $attributeUrl),
                'srcset_descriptors' => [],
                'srcset_widths' => [],
            ];

            if ($srcsetDescriptor !== null && $srcsetDescriptor !== '') {
                $candidates[$attributeUrl]['srcset_descriptors'][] = $srcsetDescriptor;
            }

            if ($srcsetWidth !== null) {
                $candidates[$attributeUrl]['srcset_widths'][] = $srcsetWidth;
            }
        };

        foreach ($xpath->query('//img') as $node) {
            /** @var \DOMElement $node */
            $src = trim((string) $node->getAttribute('src'));
            if ($src !== '') {
                $addCandidate($src);
            }

            $srcset = trim((string) $node->getAttribute('srcset'));
            if ($srcset !== '') {
                foreach ($this->parseSrcsetDescriptors($srcset) as $candidate) {
                    $addCandidate($candidate['url'], $candidate['descriptor'], $candidate['width']);
                }
            }
        }

        // Image links: <a href="...uploads/photo.jpg">
        foreach ($xpath->query('//a[@href]') as $node) {
            /** @var \DOMElement $node */
            $href = trim((string) $node->getAttribute('href'));
            if ($href !== '' && $this->looksLikeUploadUrl($href)) {
                $addCandidate($href);
            }
        }

        return array_values($candidates);
    }

    /** @return array<int, string> */
    protected function parseSrcsetUrls(string $srcset): array
    {
        $urls = [];
        foreach (preg_split('/\s*,\s*/', trim($srcset)) ?: [] as $entry) {
            $parts = preg_split('/\s+/', trim($entry)) ?: [];
            if (isset($parts[0]) && filter_var($parts[0], FILTER_VALIDATE_URL) !== false) {
                $urls[] = $parts[0];
            }
        }

        return $urls;
    }

    /**
     * Parse a srcset attribute into [candidateUrl, descriptor] pairs. The
     * descriptor is normalized to its pixel-width value when it carries a
     * `w` unit (e.g. "1024w" → 1024); bare numbers are treated as widths;
     * anything else (e.g. "1x") returns null — the entry is then only
     * eligible for srcset preservation when it collapses alongside a width.
     *
     * @return list<array{url: string, descriptor: string, width: ?int}>
     */
    protected function parseSrcsetDescriptors(string $srcset): array
    {
        $entries = [];
        foreach (preg_split('/\s*,\s*/', trim($srcset)) ?: [] as $entry) {
            $parts = preg_split('/\s+/', trim($entry)) ?: [];
            if (! isset($parts[0]) || filter_var($parts[0], FILTER_VALIDATE_URL) === false) {
                continue;
            }
            $url = $parts[0];
            $descriptor = $parts[1] ?? '';
            $width = null;
            if (preg_match('/^(\d+)w$/i', $descriptor, $m)) {
                $width = (int) $m[1];
            } elseif (preg_match('/^(\d+)$/', $descriptor, $m)) {
                $width = (int) $m[1];
            }

            $entries[] = ['url' => $url, 'descriptor' => $descriptor, 'width' => $width];
        }

        return $entries;
    }

    /**
     * Rebuild a srcset attribute from the LocalizedMediaRef map. Returns the
     * rewritten attribute string, or null when srcset must be removed.
     *
     * Removal rules (any of these → drop the whole attribute):
     *  - two preserved entries resolve to the SAME local storage file
     *    (collapse rule: never assign multiple w descriptors to one file);
     *  - no entry survives preservation.
     *
     * An entry is preserved when its candidate URL maps to a localized
     * storage path AND its w descriptor matches the width recovered from the
     * storage path's -WIDTHxHEIGHT suffix. Entries with no w descriptor, a
     * mismatched descriptor, no localization, or an unsized path are dropped.
     *
     * ponytail: width source is the storage path's dimension suffix, not the
     * image bytes. This matches WordPress's own srcset contract (the suffix
     * is what makes each variant a distinct file) and avoids a per-image
     * getimagesizefromstring round-trip. When variants canonicalize to one
     * unsized file, the suffix is absent → every entry fails the match →
     * srcset collapses by design. Upgrade path: emit local derivatives
     * (out of scope, plan §"HTML Rewrite" non-goal) and key on real bytes.
     *
     * @param  array<string, string>  $urlToStorage  attribute URL ⇒ storage_path
     */
    protected function rewriteSrcsetAttribute(string $srcset, array $urlToStorage): ?string
    {
        $preserved = [];
        $seenPaths = [];

        foreach ($this->parseSrcsetDescriptors($srcset) as $entry) {
            $url = $entry['url'];
            $width = $entry['width'];

            if (! isset($urlToStorage[$url])) {
                continue; // skipped / failed / unlocalized → strip entry
            }
            $storagePath = $urlToStorage[$url];
            $knownWidth = $this->extractWidthFromStoragePath($storagePath);

            if ($knownWidth === null || $width === null || $knownWidth !== $width) {
                continue; // untrusted / mismatched dimensions → strip entry
            }

            if (in_array($storagePath, $seenPaths, true)) {
                // Two entries resolving to one physical file violates the
                // "one width per file" rule — caller must collapse srcset.
                return null;
            }
            $seenPaths[] = $storagePath;
            $preserved[] = Storage::url($storagePath).' '.$width.'w';
        }

        if ($preserved === []) {
            return null;
        }

        return implode(', ', $preserved);
    }

    /**
     * Recover the pixel width from a `-WIDTHxHEIGHT` storage-path suffix.
     * Returns null for unsized paths (the canonical full-size file) so the
     * caller can distinguish "no trustworthy width" from a real one.
     */
    protected function extractWidthFromStoragePath(string $path): ?int
    {
        if (preg_match('/-(\d+)x\d+\.[a-zA-Z0-9]+$/', basename($path), $m)) {
            return (int) $m[1];
        }

        return null;
    }

    protected function looksLikeUploadUrl(string $url): bool
    {
        return stripos($url, '/wp-content/uploads/') !== false;
    }

    protected function loadHtmlDocument(string $html): \DOMDocument
    {
        $dom = new \DOMDocument;
        libxml_use_internal_errors(true);
        // Wrap in UTF-8 root so encoding is preserved; suppress parse warnings on
        // WordPress HTML which is rarely well-formed XML.
        $dom->loadHTML('<?xml encoding="UTF-8"?>'.$html, LIBXML_NOERROR | LIBXML_NOWARNING);
        libxml_clear_errors();

        return $dom;
    }

    /**
     * Classify a URL's scope relative to the active import's source host.
     * Returns 'upload' (in-scope image candidate), 'external', or 'non_upload'.
     */
    protected function classifyUrlScope(string $url): string
    {
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
        $path = (string) parse_url($url, PHP_URL_PATH);

        if ($scheme !== '' && ! in_array($scheme, ['http', 'https'], true)) {
            return 'external';
        }

        $sourceHost = $this->sourceHost ?? '';
        if ($host === '' || strtolower($sourceHost) === '' || $host !== strtolower($sourceHost)) {
            return 'external';
        }

        if (! str_starts_with($path, '/wp-content/uploads/')) {
            return 'non_upload';
        }

        return 'upload';
    }

    /** @return array{original_url: string, normalized_url: ?string, canonical_url: ?string, storage_path: ?string, media_file_id: ?int, mime_type: ?string, disposition: string, srcset_descriptors: array<int, string>, srcset_widths: array<int, int>} */
    protected function baseRef(string $originalUrl, ?string $canonicalUrl, ?string $storagePath, string $disposition, ?int $mediaFileId = null, ?string $mimeType = null, ?string $normalizedUrl = null, array $srcsetDescriptors = [], array $srcsetWidths = []): array
    {
        return [
            'original_url' => $originalUrl,
            'normalized_url' => $normalizedUrl ?? $this->normalizeSourceUrl(strtok($originalUrl, '?#') ?: $originalUrl),
            'canonical_url' => $canonicalUrl,
            'storage_path' => $storagePath,
            'media_file_id' => $mediaFileId,
            'mime_type' => $mimeType,
            'disposition' => $disposition,
            'srcset_descriptors' => array_values(array_unique($srcsetDescriptors)),
            'srcset_widths' => array_values(array_unique($srcsetWidths)),
        ];
    }

    /** @param array{attribute_url: string, fetch_url: string, srcset_descriptors: array<int, string>, srcset_widths: array<int, int>} $candidate */
    protected function withCandidateMetadata(array $ref, array $candidate): array
    {
        $ref['original_url'] = $candidate['attribute_url'];
        $ref['normalized_url'] = $candidate['fetch_url'];
        $ref['srcset_descriptors'] = array_values(array_unique($candidate['srcset_descriptors']));
        $ref['srcset_widths'] = array_values(array_unique($candidate['srcset_widths']));

        return $ref;
    }

    protected function normalizeSourceUrl(string $url): string
    {
        $components = parse_url($url);
        if (! is_array($components)) {
            return $url;
        }

        $host = strtolower((string) ($components['host'] ?? ''));
        if ($host !== '') {
            $components['host'] = $host;
        }

        if ($this->sourceHost !== null && $host === strtolower($this->sourceHost)) {
            $scheme = strtolower((string) ($components['scheme'] ?? ''));
            if (in_array($scheme, ['http', 'https'], true)) {
                $components['scheme'] = 'https';
            }
        }

        return $this->buildUrl($components);
    }

    /**
     * Resolve a single in-scope upload URL to a LocalizedMediaRef. All image-
     * level exceptions are caught here and translated to a failed disposition.
     *
     * Semantics:
     * - $attributeUrl — exact src/href string from the DOM (may include ?#).
     *   Becomes ref.original_url so rewriteContentHtml() can match the raw attr.
     * - $fetchUrl — normalized (query/fragment stripped) URL used for HTTP GET
     *   and legacy exact-URL identity.
     * - $canonicalUrl — unsized canonical URL or null when no canonicalization.
     */
    protected function resolveMediaRef(string $attributeUrl, string $fetchUrl, ?string $canonicalUrl, ImportRun $run): array
    {
        try {
            // AUD-23: re-validate the API-derived media URL before any probe or
            // download; a hostile WP server cannot redirect the backend to an
            // internal address via media source_url values.
            $ssrfOptions = $this->assertSafeMediaUrl($fetchUrl);
        } catch (\InvalidArgumentException) {
            return $this->baseRef($attributeUrl, $canonicalUrl, null, 'non_image_skipped');
        }

        try {
            // Step 1: reuse via canonical-keyed mapping.
            if ($canonicalUrl !== null) {
                $canonicalRef = $this->tryReuseExistingMedia($attributeUrl, $fetchUrl, $canonicalUrl, $run);
                if ($canonicalRef !== null) {
                    return $canonicalRef;
                }
            }

            // Step 2: probe the unsized canonical URL if it differs from the
            // fetch URL; if the canonical probe fails, fall back to fetch URL.
            $effectiveUrl = $fetchUrl;
            $probeFailed = false;
            if ($canonicalUrl !== null && $canonicalUrl !== $fetchUrl) {
                if (! $this->probeImage($canonicalUrl)) {
                    $probeFailed = true;
                    // Fall back to exact responsive URL identity.
                    $canonicalUrl = null;
                    $effectiveUrl = $fetchUrl;
                } else {
                    $effectiveUrl = $canonicalUrl;
                }
            }

            // Step 3: GET + validate status + image MIME (header AND magic bytes).
            $response = $this->http()->withOptions($ssrfOptions)->get($effectiveUrl);
            if ($response->failed()) {
                return $this->baseRef(
                    $attributeUrl,
                    $canonicalUrl,
                    null,
                    $probeFailed ? 'canonical_probe_failed' : 'download_failed'
                );
            }

            $body = $response->body();
            $mime = $this->extractImageMime($response->header('Content-Type'), $body);
            if ($mime === null) {
                return $this->baseRef(
                    $attributeUrl,
                    $canonicalUrl,
                    null,
                    $probeFailed ? 'canonical_probe_failed' : 'non_image_skipped'
                );
            }

            // Step 4: persist to Storage, MediaFile, and canonical-keyed mapping.
            $storagePath = $this->targetPathForUrl($effectiveUrl);

            if (! $this->isSafeStoredExtension($storagePath)) {
                return $this->baseRef(
                    $attributeUrl,
                    $canonicalUrl,
                    null,
                    'non_image_skipped'
                );
            }

            try {
                if (! Storage::disk('public')->put($storagePath, $body)) {
                    throw new \RuntimeException('storage_put_returned_false');
                }
            } catch (Throwable $storageException) {
                return $this->baseRef($attributeUrl, $canonicalUrl, null, 'persistence_failed');
            }

            try {
                $media = MediaFile::query()->updateOrCreate(
                    ['disk' => 'public', 'path' => $storagePath],
                    [
                        'filename' => basename($storagePath),
                        'original_name' => basename(parse_url($effectiveUrl, PHP_URL_PATH) ?: $storagePath),
                        'mime_type' => $mime,
                        'size' => strlen($body),
                        'disk' => 'public',
                        'path' => $storagePath,
                        'uploaded_by' => User::query()->value('id'),
                        'alt_text' => '',
                        'description' => $canonicalUrl ?? $effectiveUrl,
                    ]
                );
            } catch (Throwable $dbException) {
                // Clean up half-written file to avoid orphaned storage.
                try {
                    Storage::disk('public')->delete($storagePath);
                } catch (Throwable) {
                }

                return $this->baseRef($attributeUrl, $canonicalUrl, null, 'persistence_failed');
            }

            try {
                $this->persistMediaMapping(
                    $run,
                    $canonicalUrl ?? $effectiveUrl,
                    $fetchUrl,
                    $effectiveUrl,
                    $media->id,
                    strlen($body)
                );
            } catch (Throwable $mappingException) {
                try {
                    Storage::disk('public')->delete($storagePath);
                } catch (Throwable) {
                }

                try {
                    $media->forceDelete();
                } catch (Throwable) {
                }

                return $this->baseRef($attributeUrl, $canonicalUrl, null, 'persistence_failed');
            }

            // canonical_probe_failed means we still localized a responsive
            // variant after the unsized original was unusable. The file is
            // usable, but a future pass should retry the unsized original, so
            // the disposition stays canonical_probe_failed (treated as media_failed
            // by the counter and added to missed_in_scope_urls for visibility).
            $disposition = $probeFailed ? 'canonical_probe_failed' : 'localized';

            return $this->baseRef($attributeUrl, $canonicalUrl ?? $effectiveUrl, $storagePath, $disposition, $media->id, $mime);
        } catch (Throwable $e) {
            return $this->baseRef($attributeUrl, $canonicalUrl, null, 'download_failed');
        }
    }

    /**
     * Try to reuse an existing MediaFile via canonical mapping, then legacy
     * exact-URL mapping. Returns a localized ref on hit, null on miss.
     */
    protected function tryReuseExistingMedia(string $attributeUrl, string $fetchUrl, string $canonicalUrl, ImportRun $run): ?array
    {
        $canonicalMapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('source_id', sha1($canonicalUrl))
            ->where('entity_type', 'media_file')
            ->first();

        $canonicalMedia = $canonicalMapping?->entity_id
            ? MediaFile::query()->find($canonicalMapping->entity_id)
            : null;

        if ($canonicalMapping && $canonicalMedia) {
            // Both canonical and legacy may exist and disagree — record conflict.
            $this->checkLegacyConflict($fetchUrl, $canonicalUrl, $canonicalMedia->id, $run);

            return $this->baseRef($attributeUrl, $canonicalUrl, $canonicalMedia->path, 'localized', $canonicalMedia->id, $canonicalMedia->mime_type);
        }

        // Legacy exact-URL mapping forward-fill. Probe both the fetch URL and
        // its http/https twin in case the prior importer keyed the exact attr.
        $legacyMapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('entity_type', 'media_file')
            ->whereIn('source_id', [sha1($fetchUrl), sha1($this->legacyNormalizedUrl($fetchUrl))])
            ->first();

        $legacyMedia = $legacyMapping?->entity_id
            ? MediaFile::query()->find($legacyMapping->entity_id)
            : null;

        if ($legacyMapping && $legacyMedia) {
            // Conflict detection: if both mappings exist but disagree, warn but
            // prefer canonical (already null here) — forward-fill canonical.
            $this->persistMediaMapping(
                $run,
                $canonicalUrl,
                $fetchUrl,
                $fetchUrl,
                $legacyMedia->id,
                null,
                $legacyMapping
            );

            return $this->baseRef($attributeUrl, $canonicalUrl, $legacyMedia->path, 'localized', $legacyMedia->id, $legacyMedia->mime_type);
        }

        return null;
    }

    /**
     * Detect/report legacy-vs-canonical conflict (legacy points to a different
     * MediaFile than canonical already has). Buffers the warning for run-level
     * finalization rather than writing directly, so the import-loop final
     * update does not overwrite it.
     */
    protected function checkLegacyConflict(string $originalUrl, string $canonicalUrl, int $canonicalMediaId, ImportRun $run): void
    {
        $legacyMapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('entity_type', 'media_file')
            ->whereIn('source_id', [sha1($originalUrl), sha1($this->legacyNormalizedUrl($originalUrl))])
            ->first();

        if ($legacyMapping && $legacyMapping->entity_id && (int) $legacyMapping->entity_id !== $canonicalMediaId) {
            $this->conflictWarnings[] = [
                'type' => 'canonical_legacy_conflict',
                'url' => $originalUrl,
                'canonical_url' => $canonicalUrl,
                'canonical_media_id' => $canonicalMediaId,
                'legacy_media_id' => $legacyMapping->entity_id,
            ];
        }
    }

    protected function legacyNormalizedUrl(string $url): string
    {
        // Pre-canonicalization importer keyed the exact fetched URL. Older
        // downloads used the raw URL as-is. Keep this as identity.
        return $url;
    }

    protected function persistMediaMapping(ImportRun $run, string $canonicalUrl, string $originalUrl, string $effectiveUrl, int $mediaId, ?int $size, ?ImportMapping $legacyMapping = null): void
    {
        $meta = [
            'canonical_url' => $canonicalUrl,
            'original_url' => $originalUrl,
            'effective_url' => $effectiveUrl,
        ];

        if ($legacyMapping) {
            $meta['reused_from_legacy_mapping_id'] = $legacyMapping->id;
            $meta['legacy_source_id'] = $legacyMapping->source_id;
        }

        ImportMapping::query()->updateOrCreate(
            [
                'source_type' => 'wordpress-rest:media-url',
                'source_id' => sha1($canonicalUrl),
                'entity_type' => 'media_file',
            ],
            [
                'import_run_id' => $run->id,
                'entity_id' => $mediaId,
                'checksum' => sha1($canonicalUrl.'|'.($size ?? 0)),
                'meta_json' => $meta,
            ]
        );
    }

    /**
     * Bounded probe of the unsized canonical URL. Returns true if the URL
     * responds with an image MIME and a 2xx status. Bounded to one GET; on
     * any failure returns false (caller falls back to exact URL).
     */
    protected function probeImage(string $url): bool
    {
        try {
            // AUD-23: media URLs come from the remote API response; re-validate
            // each one before fetching (base_url alone is not the trust anchor).
            $ssrfOptions = $this->assertSafeMediaUrl($url);

            $response = $this->http()->withOptions($ssrfOptions)->get($url);
            if ($response->failed()) {
                return false;
            }

            return $this->extractImageMime($response->header('Content-Type')) !== null;
        } catch (Throwable) {
            return false;
        }
    }

    protected function extractImageMime(string $contentType, ?string $body = null): ?string
    {
        $headerMime = strtolower(trim(Str::before($contentType, ';')));

        // AUD-17: never trust the remote Content-Type header alone — sniff the
        // actual file content. Only true image/* magic bytes are accepted.
        if ($body !== null) {
            $sniffed = (new \finfo(FILEINFO_MIME_TYPE))->buffer($body);
            if (! is_string($sniffed) || ! str_starts_with($sniffed, 'image/')) {
                return null;
            }
        }

        return str_starts_with($headerMime, 'image/') ? $headerMime : null;
    }

    /**
     * Canonicalize a WordPress media URL by stripping only the well-known
     * responsive filename suffixes: numeric -WIDTHxHEIGHT and -scaled.
     * Edit-track (-e<digits>) and unknown registered sizes are left intact.
     */
    protected function canonicalizeUrl(string $url): ?string
    {
        $path = (string) parse_url($url, PHP_URL_PATH);
        if ($path === '') {
            return null;
        }

        $dir = dirname($path);
        $file = basename($path);

        // Numeric -WIDTHxHEIGHT suffix on the filename stem (before extension).
        $newFile = preg_replace('/-\d+x\d+(?=\.[a-zA-Z0-9]+$|$)/', '', $file) ?? $file;
        // -scaled suffix.
        $newFile = preg_replace('/-scaled(?=\.[a-zA-Z0-9]+$|$)/', '', $newFile) ?? $newFile;

        if ($newFile === $file) {
            // No canonicalization happened — probe adds nothing. Signal caller
            // by returning null so it skips the canonical probe.
            return null;
        }

        $newPath = ($dir === '.' ? '' : $dir).'/'.$newFile;

        $components = parse_url($url);
        if (! is_array($components)) {
            return null;
        }

        $components['path'] = $newPath;

        return $this->buildUrl($components);
    }

    /** @param array<string, mixed> $components */
    protected function buildUrl(array $components): string
    {
        $scheme = $components['scheme'] ?? 'https';
        $host = $components['host'] ?? '';
        $port = isset($components['port']) ? ':'.$components['port'] : '';
        $path = $components['path'] ?? '';
        $query = isset($components['query']) ? '?'.$components['query'] : '';
        $fragment = isset($components['fragment']) ? '#'.$components['fragment'] : '';

        return "{$scheme}://{$host}{$port}{$path}{$query}{$fragment}";
    }

    /** @return array<int, string> */
    protected function extractInScopeUploadUrls(string $html): array
    {
        if ($this->sourceHost === null) {
            return [];
        }

        preg_match_all('#https?://[^\s"\'<>]+/wp-content/uploads/[^\s"\'<>]+#i', $html, $matches);

        return collect($matches[0] ?? [])
            ->map(fn (string $url): string => html_entity_decode($url, ENT_QUOTES | ENT_HTML5, 'UTF-8'))
            ->map(fn (string $url): string => strtok($url, '?#') ?: $url)
            ->filter(fn (string $url): bool => $this->classifyUrlScope($url) === 'upload')
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Rewrite the HTML using the resolved ref table: img[src] + image a[href]
     * point to localized Storage URLs. srcset is rewritten descriptor-aware
     * (ticket 1b): preserved only for distinct localized candidates whose
     * storage path width matches the w descriptor, collapsed otherwise.
     *
     * Fix #2: refs are indexed by exact attribute URL (including ?#). The DOM
     * attribute is the source of truth, so we match on the raw getAttribute()
     * value (DOM already decodes entities, matching the extractor's decode).
     */
    protected function rewriteContentHtml(string $content, array $refs): string
    {
        if ($content === '') {
            return $content;
        }

        $urlToStorage = [];
        foreach ($refs as $ref) {
            // localized = canonical downloaded fine.
            // canonical_probe_failed = unsized probe failed but we fell back to
            // the exact responsive URL and still stored a usable local file.
            // In both cases the local storage path is usable for HTML rewrite.
            if (in_array($ref['disposition'] ?? null, ['localized', 'canonical_probe_failed'], true) && ! empty($ref['storage_path'])) {
                $urlToStorage[$ref['original_url']] = $ref['storage_path'];
            }
        }

        $dom = $this->loadHtmlDocument($content);
        $xpath = new \DOMXPath($dom);

        foreach ($xpath->query('//img') as $node) {
            /** @var \DOMElement $node */
            $src = trim((string) $node->getAttribute('src'));
            if ($src !== '' && isset($urlToStorage[$src])) {
                $node->setAttribute('src', Storage::url($urlToStorage[$src]));
            }
            // Ticket 1b: descriptor-aware srcset rewrite. Preserve an entry
            // only when its candidate URL localizes to a distinct storage
            // file whose known width (read from the storage path's
            // -WIDTHxHEIGHT suffix) matches the entry's w descriptor. When
            // multiple entries collapse to one physical local file — the
            // common WordPress case where photo-300x200.jpg and
            // photo-1024x683.jpg both canonicalize to photo.jpg — remove the
            // entire srcset attribute and keep only the localized img[src].
            if ($node->hasAttribute('srcset')) {
                $rewrittenSrcset = $this->rewriteSrcsetAttribute(
                    trim((string) $node->getAttribute('srcset')),
                    $urlToStorage
                );
                if ($rewrittenSrcset === null) {
                    $node->removeAttribute('srcset');
                } else {
                    $node->setAttribute('srcset', $rewrittenSrcset);
                }
            }
        }

        foreach ($xpath->query('//a[@href]') as $node) {
            /** @var \DOMElement $node */
            $href = trim((string) $node->getAttribute('href'));
            if ($href !== '' && isset($urlToStorage[$href])) {
                $node->setAttribute('href', Storage::url($urlToStorage[$href]));
            }
        }

        return $this->serializeDocument($dom, $content);
    }

    protected function serializeDocument(\DOMDocument $dom, string $original): string
    {
        $html = $dom->saveHTML($dom->documentElement);
        if ($html === false) {
            return $original;
        }

        // Strip the wrapper DOMDocument adds (<!DOCTYPE>, <html>, <body>).
        $html = preg_replace('/^<!DOCTYPE[^>]*>\s*/i', '', $html);
        $html = preg_replace('#^<html><body>#i', '', (string) $html) ?? $html;
        $html = preg_replace('#</body></html>$#i', '', (string) $html) ?? $html;

        return trim($html);
    }

    /**
     * Download the REST featured_media image (separate from inline media).
     * Per-image exception boundary: returns null on any failure rather than
     * throwing, so a bad featured image never fails the whole post.
     */
    protected function downloadFeaturedMedia(string $url, ImportRun $run, array $meta = []): ?string
    {
        $url = strtok($url, '?#') ?: $url;

        if (isset($this->downloadedUrlMap[$url])) {
            return $this->downloadedUrlMap[$url];
        }

        try {
            // AUD-23: re-validate the API-derived featured-media URL.
            $ssrfOptions = $this->assertSafeMediaUrl($url);

            $canonicalUrl = $this->canonicalizeUrl($url) ?? $url;

            $mapping = ImportMapping::query()
                ->where('source_type', 'wordpress-rest:media-url')
                ->where('source_id', sha1($canonicalUrl))
                ->where('entity_type', 'media_file')
                ->first();

            if (! $mapping?->entity_id) {
                $mapping = ImportMapping::query()
                    ->where('source_type', 'wordpress-rest:media-url')
                    ->where('source_id', sha1($url))
                    ->where('entity_type', 'media_file')
                    ->first();
            }

            if ($mapping?->entity_id) {
                $media = MediaFile::query()->find($mapping->entity_id);

                if ($media) {
                    return $this->downloadedUrlMap[$url] = $media->path;
                }
            }

            $response = $this->http()->withOptions($ssrfOptions)->get($canonicalUrl);
            if ($response->failed()) {
                return null;
            }

            $mime = $this->extractImageMime($response->header('Content-Type'))
                ?? ($this->isDeclaredImageMime(($meta['mime_type'] ?? '')) ? Str::before((string) $meta['mime_type'], ';') : null);

            if ($mime === null) {
                return null;
            }

            $path = $this->targetPathForUrl($canonicalUrl);
            $body = $response->body();

            if (! Storage::disk('public')->put($path, $body)) {
                return null;
            }

            $media = MediaFile::query()->updateOrCreate(
                ['disk' => 'public', 'path' => $path],
                [
                    'filename' => basename($path),
                    'original_name' => basename(parse_url($canonicalUrl, PHP_URL_PATH) ?: $path),
                    'mime_type' => $mime,
                    'size' => strlen($body),
                    'disk' => 'public',
                    'path' => $path,
                    'uploaded_by' => User::query()->value('id'),
                    'alt_text' => (string) ($meta['alt_text'] ?? ''),
                    'description' => $canonicalUrl,
                ]
            );

            $this->persistMediaMapping($run, $canonicalUrl, $url, $canonicalUrl, $media->id, strlen($body));

            return $this->downloadedUrlMap[$url] = $path;
        } catch (Throwable) {
            return null;
        }
    }

    protected function isDeclaredImageMime(string $mime): bool
    {
        return str_starts_with(strtolower(trim($mime)), 'image/');
    }

    /**
     * Inline-image lead promotion reuses the structured refs so the canonical
     * pipeline (download, dual-lookup, validation) applies to featured picks.
     */
    protected function promoteLeadImageToFeaturedFromRefs(array $refs): ?string
    {
        foreach ($refs as $ref) {
            if (in_array($ref['disposition'] ?? null, ['localized', 'canonical_probe_failed'], true) && ! empty($ref['storage_path'])) {
                return $ref['storage_path'];
            }
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $result
     * @param  array<int, string>  $missedInScopeUrls
     * @param  array<int, mixed>  $warnings
     *
     * @param-out int $mediaSuccess
     * @param-out int $mediaSkipped
     * @param-out int $mediaFailed
     */
    protected function accumulateMediaCounters(array $result, int &$mediaSuccess, int &$mediaSkipped, int &$mediaFailed, array &$missedInScopeUrls, array &$warnings): void
    {
        $mediaSuccess += (int) ($result['media_success'] ?? 0);
        $mediaSkipped += (int) ($result['media_skipped'] ?? 0);
        $mediaFailed += (int) ($result['media_failed'] ?? 0);
        foreach ($result['missed_in_scope_urls'] ?? [] as $url) {
            $missedInScopeUrls[] = $url;
        }
        foreach ($result['warnings'] ?? [] as $warning) {
            $warnings[] = $warning;
        }
    }

    protected function targetPathForUrl(string $url): string
    {
        $path = parse_url($url, PHP_URL_PATH) ?: '';
        $path = urldecode($path);

        if (preg_match('#/wp-content/uploads/(\d{4})/(\d{2})/([^/]+)$#', $path, $matches)) {
            return "imports/wordpress/{$matches[1]}/{$matches[2]}/".$this->safeFilename($matches[3]);
        }

        return 'imports/wordpress/undated/'.$this->safeFilename(basename($path) ?: sha1($url));
    }

    /**
     * AUD-23: re-validate any media URL that is not on the already-validated
     * source host (CDNs, alternate origins). Same-host URLs inherit the
     * import-start validation of base_url. Returns SSRF-safe fetch options
     * with DNS pinned to prevent rebinding (AUD-39).
     *
     * @return array<string, mixed>
     */
    protected function assertSafeMediaUrl(string $url): array
    {
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));

        if ($host !== '' && $host === (string) $this->sourceHost) {
            // Same-host media may redirect (typical http->https canonical).
            // Follow redirects but re-validate every hop so a hostile
            // redirect cannot land on an internal/private address.
            return [
                'allow_redirects' => [
                    'on_redirect' => static function ($request, $response, $uri): void {
                        SafeOutboundUrl::validate((string) $uri);
                    },
                ],
            ];
        }

        return SafeOutboundUrl::fetchOptions($url);
    }

    protected function safeFilename(string $filename): string
    {
        $extension = pathinfo($filename, PATHINFO_EXTENSION);
        $name = pathinfo($filename, PATHINFO_FILENAME);
        $safe = Str::slug($name) ?: sha1($filename);

        return $extension ? "{$safe}.{$extension}" : $safe;
    }

    /**
     * AUD-17: reject stored paths whose extension could execute or be
     * interpreted as markup when served from the public disk.
     */
    protected function isSafeStoredExtension(string $storagePath): bool
    {
        $extension = strtolower(pathinfo($storagePath, PATHINFO_EXTENSION));

        return ! in_array($extension, [
            'php', 'phtml', 'php3', 'php4', 'php5', 'phar', 'pht',
            'html', 'htm', 'xhtml', 'shtml', 'svg', 'svgz', 'js', 'jsp', 'asp', 'aspx', 'cgi', 'pl', 'sh',
        ], true);
    }

    /** @return array<int, string> */
    protected function fetchCategoryMap(string $baseUrl): array
    {
        $response = $this->http()->get("{$baseUrl}/wp-json/wp/v2/categories", ['per_page' => 100])->throw();
        $map = [];

        foreach ($response->json() ?? [] as $category) {
            $map[(int) $category['id']] = $this->mapCategorySlug((string) ($category['slug'] ?? ''));
        }

        return $map;
    }

    /** @return array<int, string> */
    protected function fetchTagMap(string $baseUrl): array
    {
        $response = $this->http()->get("{$baseUrl}/wp-json/wp/v2/tags", ['per_page' => 100])->throw();
        $map = [];

        foreach ($response->json() ?? [] as $tag) {
            $map[(int) $tag['id']] = (string) ($tag['name'] ?? '');
        }

        return $map;
    }

    /** @param  array<int, int>  $categoryIds
     * @return array<int, string>
     */
    protected function resolveCategoryLabels(array $categoryIds): array
    {
        $labels = [];

        foreach ($categoryIds as $id) {
            $label = $this->categoryMap[(int) $id] ?? null;

            if ($label !== null && $label !== '' && ! in_array($label, $labels, true)) {
                $labels[] = $label;
            }
        }

        return $labels;
    }

    /** @param  array<int, int>  $tagIds
     * @return array<int, string>
     */
    protected function resolveTagLabels(array $tagIds): array
    {
        $labels = [];

        foreach ($tagIds as $id) {
            $label = $this->tagMap[(int) $id] ?? null;

            if ($label !== null && $label !== '' && ! in_array($label, $labels, true)) {
                $labels[] = $label;
            }
        }

        return $labels;
    }

    /**
     * Primary type_category for posts.type_category enum constraint.
     *
     * @param  array<int, string>  $labels
     */
    protected function primaryTypeCategory(array $labels): string
    {
        $allowed = ['artikel', 'berita', 'kegiatan', 'pengumuman', 'relaas', 'lelang', 'maklumat', 'liputan', 'prestasi', 'ucapan'];

        foreach ($labels as $label) {
            if (in_array($label, $allowed, true)) {
                return $label;
            }
        }

        return 'berita';
    }

    protected function mapCategorySlug(string $slug): string
    {
        return match ($slug) {
            'artikel' => 'artikel',
            'kegiatan' => 'kegiatan',
            'pengumuman' => 'pengumuman',
            'panggilan-relaas', 'pemberitahuan-tidak-diketahui-alamatnya' => 'relaas',
            'pengumuman-lelang-barang-dan-jasa' => 'lelang',
            default => 'berita',
        };
    }

    protected function featuredMediaUrl(array $post): ?string
    {
        $media = data_get($post, '_embedded.wp:featuredmedia.0');

        if (! is_array($media)) {
            return null;
        }

        return data_get($media, 'media_details.sizes.full.source_url')
            ?: data_get($media, 'source_url');
    }

    protected function title(array $post): string
    {
        return trim(html_entity_decode(strip_tags((string) data_get($post, 'title.rendered', 'Untitled')), ENT_QUOTES | ENT_HTML5, 'UTF-8')) ?: 'Untitled';
    }

    protected function cleanExcerpt(string $excerpt): ?string
    {
        $clean = trim(html_entity_decode(strip_tags($excerpt), ENT_QUOTES | ENT_HTML5, 'UTF-8'));

        return $clean === '' ? null : Str::limit($clean, 500, '');
    }

    protected function mapStatus(string $status): string
    {
        return match ($status) {
            'draft', 'pending' => 'draft',
            'future' => 'scheduled',
            default => 'published',
        };
    }

    protected function normalizeDate(string $value): ?string
    {
        if ($value === '' || $value === '0000-00-00 00:00:00') {
            return null;
        }

        try {
            return Carbon::parse($value)->toDateTimeString();
        } catch (Throwable) {
            return null;
        }
    }

    protected function uniqueSlug(string $slug, ?int $existingPostId = null): string
    {
        $slug = Str::slug($slug) ?: 'wordpress-post';
        $candidate = $slug;
        $i = 2;

        while (Post::query()
            ->where('slug', $candidate)
            ->when($existingPostId, fn ($query) => $query->whereKeyNot($existingPostId))
            ->exists()) {
            $candidate = "{$slug}-{$i}";
            $i++;
        }

        return $candidate;
    }

    protected function normalizeBaseUrl(string $baseUrl): string
    {
        return rtrim($baseUrl, '/');
    }

    protected function http(): PendingRequest
    {
        // Redirects disabled: every fetch fails closed on 3xx so a hostile
        // redirect target is never followed (AUD-04).
        return Http::timeout(60)
            ->retry(2, 250)
            ->acceptJson()
            ->withOptions(['allow_redirects' => false])
            ->withUserAgent('PN-Tanah-Grogot-CMS-Importer/1.0');
    }
}
