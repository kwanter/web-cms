<?php

namespace App\Support\Imports\WordPress;

use App\Models\ImportMapping;
use App\Models\ImportRun;
use App\Models\Post;
use Illuminate\Support\Str;

/**
 * Post/page import logic: analyze endpoint, per-post and per-page import
 * (idempotency check, media delegation, Eloquent persistence, mapping
 * bookkeeping), and category/tag resolution.
 */
class WordPressPostImporter
{
    public function __construct(
        protected WordPressImportContext $ctx,
        protected WordPressMediaImporter $media,
    ) {}

    // ── Analyze ──────────────────────────────────────────────────────────

    public function analyze(string $baseUrl): array
    {
        $baseUrl = $this->ctx->normalizeBaseUrl($baseUrl);
        $categoriesResponse = $this->ctx->http()->get("{$baseUrl}/wp-json/wp/v2/categories", ['per_page' => 100])->throw();
        $tagsResponse = $this->ctx->http()->get("{$baseUrl}/wp-json/wp/v2/tags", ['per_page' => 100])->throw();
        $postsResponse = $this->ctx->http()->get("{$baseUrl}/wp-json/wp/v2/posts", ['per_page' => 5, '_embed' => 1])->throw();
        $pagesResponse = $this->ctx->http()->get("{$baseUrl}/wp-json/wp/v2/pages", ['per_page' => 5, '_embed' => 1])->throw();
        $mediaResponse = $this->ctx->http()->get("{$baseUrl}/wp-json/wp/v2/media", ['per_page' => 1])->throw();

        $this->ctx->categoryMap = collect($categoriesResponse->json() ?? [])
            ->mapWithKeys(fn (array $category) => [(int) $category['id'] => $this->mapCategorySlug((string) ($category['slug'] ?? ''))])
            ->all();
        $this->ctx->tagMap = collect($tagsResponse->json() ?? [])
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
            'embedded_media_count' => count($this->ctx->extractUploadUrls((string) data_get($post, 'content.rendered', ''))),
            'has_featured_media' => $this->ctx->featuredMediaUrl($post) !== null,
            'categories' => $this->resolveCategoryLabels($post['categories'] ?? []),
            'tags' => $this->resolveTagLabels($post['tags'] ?? []),
        ])->values()->all();

        $samplePages = collect($pagesResponse->json() ?? [])->map(fn (array $page): array => [
            'id' => $page['id'] ?? null,
            'slug' => $page['slug'] ?? '',
            'title' => html_entity_decode(strip_tags((string) data_get($page, 'title.rendered')), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
            'embedded_media_count' => count($this->ctx->extractUploadUrls((string) data_get($page, 'content.rendered', ''))),
            'has_featured_media' => $this->ctx->featuredMediaUrl($page) !== null,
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

    // ── Import post / page ──────────────────────────────────────────────

    public function importPost(array $wpPost, string $baseUrl, ImportRun $run, ?int $authorId, bool $dryRun, bool $force, bool $withMedia): array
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
            $this->ctx->featuredMediaUrl($wpPost),
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:post')
            ->where('source_id', $sourceId)
            ->where('entity_type', 'post')
            ->first();

        $mappedPost = null;
        if ($mapping?->entity_id) {
            $mappedPost = Post::query()->find($mapping->entity_id);
        }

        $mappedPostInScopeUrls = $mappedPost
            ? $this->ctx->extractInScopeUploadUrls((string) $mappedPost->content)
            : [];
        $mappingMeta = $mapping?->meta_json ?? [];
        if (! is_array($mappingMeta)) {
            $mappingMeta = [];
        }
        $hasMediaCompleteFlag = is_array($mappingMeta) && array_key_exists('media_complete', $mappingMeta);
        $mediaCompleteForSkip = $hasMediaCompleteFlag
            ? (bool) data_get($mappingMeta, 'media_complete', false)
            : $mappedPostInScopeUrls === [];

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
            ? $this->media->localizeContentMediaStructured($rawContent, $baseUrl, $run)
            : null;
        $content = $mediaResult['html'] ?? $rawContent;
        $featuredPath = null;
        $featuredRef = null;
        $featuredUrl = $this->ctx->featuredMediaUrl($wpPost);

        if ($withMedia && $featuredUrl) {
            $featuredPath = $this->media->downloadFeaturedMedia($featuredUrl, $run, [
                'alt_text' => (string) data_get($wpPost, '_embedded.wp:featuredmedia.0.alt_text', ''),
                'title' => (string) data_get($wpPost, '_embedded.wp:featuredmedia.0.title.rendered', ''),
                'mime_type' => (string) data_get($wpPost, '_embedded.wp:featuredmedia.0.mime_type', ''),
            ]);
            $featuredRef = $featuredPath !== null
                ? $this->media->featuredMediaRefFromPath($featuredUrl, $featuredPath)
                : null;
        } elseif ($withMedia && $mediaResult !== null) {
            $featuredPath = $this->media->promoteLeadImageToFeaturedFromRefs($mediaResult['refs']);
        }

        $primaryCategory = $this->primaryTypeCategory($categoryLabels);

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
            'published_at' => $this->ctx->normalizeDate((string) ($wpPost['date'] ?? '')),
            'featured_image_path' => $featuredPath,
            'featured_image_disk' => 'public',
        ])->save();

        // Mirror JSON taxonomy into relational tables (C1); JSON stays until
        // the drop migration.
        $post->syncTaxonomy($categoryLabels, $tagLabels);

        if ($mediaResult !== null) {
            $post->media_items = $this->collectMediaItemsFromRefs(array_values(array_filter([
                ...$mediaResult['refs'],
                $featuredRef,
            ])));
            $post->save();
        }

        $missedInScopeUrls = (array) ($mediaResult['missed_in_scope_urls'] ?? []);
        $mediaFailedCount = (int) ($mediaResult['media_failed'] ?? 0);
        $mediaComplete = $mediaFailedCount === 0 && $missedInScopeUrls === [];

        $postMappingMeta = array_merge($mappingMeta, [
            'source_url' => $wpPost['link'] ?? null,
            'slug' => $wpPost['slug'] ?? null,
            'categories' => $wpPost['categories'] ?? [],
            'tags' => $wpPost['tags'] ?? [],
            'sticky' => $isSticky,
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

    public function importPage(array $wpPage, string $baseUrl, ImportRun $run, ?int $authorId, bool $dryRun, bool $force, bool $withMedia): array
    {
        $sourceId = (string) $wpPage['id'];
        $rawContent = (string) data_get($wpPage, 'content.rendered', '');
        $checksum = sha1(json_encode([
            data_get($wpPage, 'title.rendered'),
            $rawContent,
            $wpPage['status'] ?? '',
            $wpPage['parent'] ?? 0,
            $wpPage['menu_order'] ?? 0,
            $this->ctx->featuredMediaUrl($wpPage),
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
            ? $this->media->localizeContentMediaStructured($rawContent, $baseUrl, $run)
            : null;
        $content = $mediaResult['html'] ?? $rawContent;
        $featuredPath = null;
        $featuredUrl = $this->ctx->featuredMediaUrl($wpPage);

        if ($withMedia && $featuredUrl) {
            $featuredPath = $this->media->downloadFeaturedMedia($featuredUrl, $run, [
                'alt_text' => (string) data_get($wpPage, '_embedded.wp:featuredmedia.0.alt_text', ''),
                'title' => (string) data_get($wpPage, '_embedded.wp:featuredmedia.0.title.rendered', ''),
                'mime_type' => (string) data_get($wpPage, '_embedded.wp:featuredmedia.0.mime_type', ''),
            ]);
        } elseif ($withMedia && $mediaResult !== null) {
            $featuredPath = $this->media->promoteLeadImageToFeaturedFromRefs($mediaResult['refs']);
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
                'published_at' => $this->ctx->normalizeDate((string) ($wpPage['date'] ?? '')),
                'featured_image_path' => $featuredPath,
                'featured_image_disk' => 'public',
            ]
        );

        // Pages carry no taxonomy; sync([]) clears any stale relational rows.
        $post->syncTaxonomy([], []);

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

    // ── Result helpers ──────────────────────────────────────────────────

    public function mediaResultPayload(string $status, ?array $mediaResult = null): array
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
     * ref table.
     *
     * @param  array<int, array<string, mixed>>  $refs
     * @return array<int, array<string, mixed>>
     */
    public function collectMediaItemsFromRefs(array $refs): array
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

    /**
     * @param  array<string, mixed>  $result
     * @param  array<int, string>  $missedInScopeUrls
     * @param  array<int, mixed>  $warnings
     */
    public function accumulateMediaCounters(array $result, int &$mediaSuccess, int &$mediaSkipped, int &$mediaFailed, array &$missedInScopeUrls, array &$warnings): void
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

    // ── Category / tag map ──────────────────────────────────────────────

    /** @return array<int, string> */
    public function fetchCategoryMap(string $baseUrl): array
    {
        $response = $this->ctx->http()->get("{$baseUrl}/wp-json/wp/v2/categories", ['per_page' => 100])->throw();
        $map = [];

        foreach ($response->json() ?? [] as $category) {
            $map[(int) $category['id']] = $this->mapCategorySlug((string) ($category['slug'] ?? ''));
        }

        return $map;
    }

    /** @return array<int, string> */
    public function fetchTagMap(string $baseUrl): array
    {
        $response = $this->ctx->http()->get("{$baseUrl}/wp-json/wp/v2/tags", ['per_page' => 100])->throw();
        $map = [];

        foreach ($response->json() ?? [] as $tag) {
            $map[(int) $tag['id']] = (string) ($tag['name'] ?? '');
        }

        return $map;
    }

    /** @param  array<int, int>  $categoryIds */
    public function resolveCategoryLabels(array $categoryIds): array
    {
        $labels = [];

        foreach ($categoryIds as $id) {
            $label = $this->ctx->categoryMap[(int) $id] ?? null;
            if ($label !== null && $label !== '' && ! in_array($label, $labels, true)) {
                $labels[] = $label;
            }
        }

        return $labels;
    }

    /** @param  array<int, int>  $tagIds */
    public function resolveTagLabels(array $tagIds): array
    {
        $labels = [];

        foreach ($tagIds as $id) {
            $label = $this->ctx->tagMap[(int) $id] ?? null;
            if ($label !== null && $label !== '' && ! in_array($label, $labels, true)) {
                $labels[] = $label;
            }
        }

        return $labels;
    }

    /** @param  array<int, string>  $labels */
    public function primaryTypeCategory(array $labels): string
    {
        $allowed = ['artikel', 'berita', 'kegiatan', 'pengumuman', 'relaas', 'lelang', 'maklumat', 'liputan', 'prestasi', 'ucapan'];

        foreach ($labels as $label) {
            if (in_array($label, $allowed, true)) {
                return $label;
            }
        }

        return 'berita';
    }

    public function mapCategorySlug(string $slug): string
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

    // ── Post field helpers ──────────────────────────────────────────────

    public function title(array $post): string
    {
        return trim(html_entity_decode(strip_tags((string) data_get($post, 'title.rendered', 'Untitled')), ENT_QUOTES | ENT_HTML5, 'UTF-8')) ?: 'Untitled';
    }

    public function cleanExcerpt(string $excerpt): ?string
    {
        $clean = trim(html_entity_decode(strip_tags($excerpt), ENT_QUOTES | ENT_HTML5, 'UTF-8'));

        return $clean === '' ? null : Str::limit($clean, 500, '');
    }

    public function mapStatus(string $status): string
    {
        return match ($status) {
            'draft', 'pending' => 'draft',
            'future' => 'scheduled',
            default => 'published',
        };
    }

    public function uniqueSlug(string $slug, ?int $existingPostId = null): string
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
}
