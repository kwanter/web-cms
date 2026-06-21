<?php

namespace App\Support\Imports;

use App\Models\ImportMapping;
use App\Models\ImportRun;
use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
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
                            $result === 'skipped' ? $skipped++ : $imported++;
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
                            $result === 'skipped' ? $skipped++ : $imported++;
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

            $run->update([
                'status' => $failed > 0 ? 'partial' : 'success',
                'imported_count' => $imported,
                'skipped_count' => $skipped,
                'failed_count' => $failed,
                'finished_at' => now(),
                'meta_json' => [
                    'dry_run' => $dryRun,
                    'processed' => $processed,
                    'total_posts' => $totalPost,
                    'total_pages' => $totalPage,
                    'with_pages' => $withPages,
                    'only_type' => $onlyType ?: null,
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

    protected function importPost(array $wpPost, string $baseUrl, ImportRun $run, ?int $authorId, bool $dryRun, bool $force, bool $withMedia): string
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

        if (! $force && $mapping?->checksum === $checksum && $mapping->entity_id) {
            return 'skipped';
        }

        if ($dryRun) {
            return 'imported';
        }

        $content = $withMedia ? $this->localizeContentMedia($rawContent, $baseUrl, $run) : $rawContent;
        $featuredPath = null;
        $featuredUrl = $this->featuredMediaUrl($wpPost);

        if ($withMedia && $featuredUrl) {
            $featuredPath = $this->downloadMedia($featuredUrl, $run, [
                'alt_text' => (string) data_get($wpPost, '_embedded.wp:featuredmedia.0.alt_text', ''),
                'title' => (string) data_get($wpPost, '_embedded.wp:featuredmedia.0.title.rendered', ''),
                'mime_type' => (string) data_get($wpPost, '_embedded.wp:featuredmedia.0.mime_type', ''),
            ]);
        } elseif ($withMedia) {
            $featuredPath = $this->promoteLeadImageToFeatured($rawContent, $baseUrl, $run);
        }

        $slug = $this->uniqueSlug((string) ($wpPost['slug'] ?? Str::slug($this->title($wpPost))), $mapping?->entity_id);
        $primaryCategory = $this->primaryTypeCategory($categoryLabels);

        $post = Post::query()->updateOrCreate(
            ['slug' => $slug],
            [
                'title' => $this->title($wpPost),
                'slug' => $slug,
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
            ]
        );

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
                'meta_json' => [
                    'source_url' => $wpPost['link'] ?? null,
                    'slug' => $wpPost['slug'] ?? null,
                    'categories' => $wpPost['categories'] ?? [],
                    'tags' => $wpPost['tags'] ?? [],
                    'sticky' => $isSticky,
                ],
            ]
        );

        return 'imported';
    }

    protected function importPage(array $wpPage, string $baseUrl, ImportRun $run, ?int $authorId, bool $dryRun, bool $force, bool $withMedia): string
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
            return 'skipped';
        }

        if ($dryRun) {
            return 'imported';
        }

        $content = $withMedia ? $this->localizeContentMedia($rawContent, $baseUrl, $run) : $rawContent;
        $featuredPath = null;
        $featuredUrl = $this->featuredMediaUrl($wpPage);

        if ($withMedia && $featuredUrl) {
            $featuredPath = $this->downloadMedia($featuredUrl, $run, [
                'alt_text' => (string) data_get($wpPage, '_embedded.wp:featuredmedia.0.alt_text', ''),
                'title' => (string) data_get($wpPage, '_embedded.wp:featuredmedia.0.title.rendered', ''),
                'mime_type' => (string) data_get($wpPage, '_embedded.wp:featuredmedia.0.mime_type', ''),
            ]);
        } elseif ($withMedia) {
            $featuredPath = $this->promoteLeadImageToFeatured($rawContent, $baseUrl, $run);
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
                ],
            ]
        );

        return 'imported';
    }

    protected function localizeContentMedia(string $content, string $baseUrl, ImportRun $run): string
    {
        foreach ($this->extractUploadUrls($content) as $url) {
            $path = $this->downloadMedia($url, $run);

            if ($path) {
                $content = str_replace($url, Storage::url($path), $content);
            }
        }

        return $content;
    }

    /** @return array<int, string> */
    protected function extractUploadUrls(string $html): array
    {
        preg_match_all('#https?://[^\s"\'<>]+/wp-content/uploads/[^\s"\'<>]+#i', $html, $matches);

        return collect($matches[0] ?? [])
            ->map(fn (string $url): string => html_entity_decode($url, ENT_QUOTES | ENT_HTML5, 'UTF-8'))
            ->map(fn (string $url): string => strtok($url, '?#') ?: $url)
            ->unique()
            ->values()
            ->all();
    }

    /**
     * When WP has no featured_media, take the first inline /wp-content/uploads/ image
     * from the content as the featured image. Returns the storage path or null.
     */
    protected function promoteLeadImageToFeatured(string $content, string $baseUrl, ImportRun $run): ?string
    {
        $urls = $this->extractUploadUrls($content);

        foreach ($urls as $url) {
            return $this->downloadMedia($url, $run);
        }

        return null;
    }

    protected function downloadMedia(string $url, ImportRun $run, array $meta = []): ?string
    {
        $url = strtok($url, '?#') ?: $url;

        if (isset($this->downloadedUrlMap[$url])) {
            return $this->downloadedUrlMap[$url];
        }

        $mapping = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:media-url')
            ->where('source_id', sha1($url))
            ->where('entity_type', 'media_file')
            ->first();

        if ($mapping?->entity_id) {
            $media = MediaFile::query()->find($mapping->entity_id);

            if ($media) {
                return $this->downloadedUrlMap[$url] = $media->path;
            }
        }

        $path = $this->targetPathForUrl($url);
        $response = $this->http()->get($url)->throw();
        Storage::disk('public')->put($path, $response->body());

        $mimeType = ($meta['mime_type'] ?? null) ?: $response->header('Content-Type') ?: 'application/octet-stream';
        $media = MediaFile::query()->updateOrCreate(
            ['disk' => 'public', 'path' => $path],
            [
                'filename' => basename($path),
                'original_name' => basename(parse_url($url, PHP_URL_PATH) ?: $path),
                'mime_type' => Str::before($mimeType, ';'),
                'size' => strlen($response->body()),
                'disk' => 'public',
                'path' => $path,
                'uploaded_by' => User::query()->value('id'),
                'alt_text' => (string) ($meta['alt_text'] ?? ''),
                'description' => $url,
            ]
        );

        ImportMapping::query()->updateOrCreate(
            [
                'source_type' => 'wordpress-rest:media-url',
                'source_id' => sha1($url),
                'entity_type' => 'media_file',
            ],
            [
                'import_run_id' => $run->id,
                'entity_id' => $media->id,
                'checksum' => sha1($url.'|'.strlen($response->body())),
                'meta_json' => ['url' => $url],
            ]
        );

        return $this->downloadedUrlMap[$url] = $path;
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

    protected function safeFilename(string $filename): string
    {
        $extension = pathinfo($filename, PATHINFO_EXTENSION);
        $name = pathinfo($filename, PATHINFO_FILENAME);
        $safe = Str::slug($name) ?: sha1($filename);

        return $extension ? "{$safe}.{$extension}" : $safe;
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
        return Http::timeout(60)->retry(2, 250)->acceptJson()->withUserAgent('PN-Tanah-Grogot-CMS-Importer/1.0');
    }
}
