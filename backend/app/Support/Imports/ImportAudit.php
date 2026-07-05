<?php

declare(strict_types=1);

namespace App\Support\Imports;

use App\Models\ImportMapping;
use App\Models\MediaFile;
use App\Models\Post;
use Illuminate\Support\Collection;

/**
 * Read-only audit of imported WordPress REST posts.
 *
 * Scans CMS posts that have a wordpress-rest:post ImportMapping for any
 * remaining in-scope source-site /wp-content/uploads/ image URLs in saved
 * HTML. Classifies each URL as:
 *
 *  - in_scope_unresolved   in-scope source-site image URL still present (FAILURE)
 *  - external_host         different host, not in-scope, not failure
 *  - non_image_upload      same host/uploads path but non-image extension
 *  - manual_followup       URL listed via --manual-followup-urls (or repeat option)
 *
 * Also verifies that each localized image referenced by a post's
 * posts.media_items has both a live MediaFile row and a matching
 * wordpress-rest:media-url ImportMapping. Missing references are
 * reported as audit issues but do not fail the audit on their own.
 *
 * The class never mutates posts, media, or mappings.
 */
class ImportAudit
{
    /** @var list<string> */
    private array $manualFollowupUrls;

    private string $sourceHost;

    /**
     * @param  list<string>  $manualFollowupUrls  normalized URLs to treat as manual follow-up
     */
    public function __construct(string $sourceBaseUrl, array $manualFollowupUrls = [])
    {
        $this->sourceHost = strtolower((string) parse_url($this->normalizeBaseUrl($sourceBaseUrl), PHP_URL_HOST));
        $this->manualFollowupUrls = array_values(array_unique(array_filter(array_map(
            fn (string $url): string => strtok($url, '?#') ?: $url,
            $manualFollowupUrls
        ))));
    }

    /**
     * Run the audit. Returns a structured report. The caller is responsible
     * for translating $report['has_unresolved'] into an exit code.
     *
     * @return array{
     *   source_host: string,
     *   base_url: string,
     *   posts_scanned: int,
     *   posts_with_unresolved: int,
     *   has_unresolved: bool,
     *   missing_media_files: list<array{post_id:int,slug:?string,title:?string,media_id:int,file_path:?string}>,
     *   missing_media_url_mappings: list<array{post_id:int,slug:?string,title:?string,media_id:int,canonical_url:?string,original_url:?string}>,
     *   unresolved: list<array{post_id:int,slug:?string,title:?string,url:string,classification:string}>,
     *   external_host: list<array{post_id:int,slug:?string,title:?string,url:string}>,
     *   non_image_uploads: list<array{post_id:int,slug:?string,title:?string,url:string}>,
     *   manual_followup: list<array{post_id:int,slug:?string,title:?string,url:string}>,
     *   manual_followup_config: list<string>
     * }
     */
    public function run(): array
    {
        $posts = $this->loadImportedPosts();

        $report = [
            'source_host' => $this->sourceHost,
            'base_url' => $this->normalizeBaseUrl("https://{$this->sourceHost}"),
            'posts_scanned' => $posts->count(),
            'posts_with_unresolved' => 0,
            'has_unresolved' => false,
            'missing_media_files' => [],
            'missing_media_url_mappings' => [],
            'unresolved' => [],
            'external_host' => [],
            'non_image_uploads' => [],
            'manual_followup' => [],
            'manual_followup_config' => $this->manualFollowupUrls,
        ];

        foreach ($posts as $post) {
            $html = (string) ($post->content ?? '');
            $urls = $this->extractUploadUrls($html);

            foreach ($urls as $url) {
                $classification = $this->classify($url);

                $entry = [
                    'post_id' => (int) $post->id,
                    'slug' => $post->slug,
                    'title' => $post->title,
                    'url' => $url,
                ];

                if ($classification === 'manual_followup') {
                    $report['manual_followup'][] = $entry;

                    continue;
                }

                if ($classification === 'in_scope_unresolved') {
                    $report['unresolved'][] = $entry + ['classification' => 'in_scope_unresolved'];

                    continue;
                }

                if ($classification === 'external_host') {
                    $report['external_host'][] = $entry;

                    continue;
                }

                if ($classification === 'non_image_upload') {
                    $report['non_image_uploads'][] = $entry;

                    continue;
                }
            }

            $mediaIssues = $this->verifyLocalizedMedia($post);
            $report['missing_media_files'] = array_merge($report['missing_media_files'], $mediaIssues['missing_media_files']);
            $report['missing_media_url_mappings'] = array_merge($report['missing_media_url_mappings'], $mediaIssues['missing_media_url_mappings']);
        }

        $postIdsWithUnresolved = array_unique(array_map(
            fn (array $row): int => (int) $row['post_id'],
            $report['unresolved']
        ));

        $report['posts_with_unresolved'] = count($postIdsWithUnresolved);
        $report['has_unresolved'] = $report['unresolved'] !== [];

        return $report;
    }

    /**
     * Posts are considered imported when they have at least one
     * wordpress-rest:post ImportMapping that points at them. Manual posts
     * with no such mapping are deliberately excluded.
     *
     * @return Collection<int, Post>
     */
    private function loadImportedPosts(): Collection
    {
        $mappedIds = ImportMapping::query()
            ->where('source_type', 'wordpress-rest:post')
            ->where('entity_type', 'post')
            ->whereNotNull('entity_id')
            ->pluck('entity_id')
            ->unique()
            ->all();

        if ($mappedIds === []) {
            return collect();
        }

        return Post::query()->whereIn('id', $mappedIds)->get();
    }

    /**
     * @return array{
     *   missing_media_files: list<array{post_id:int,slug:?string,title:?string,media_id:int,file_path:?string}>,
     *   missing_media_url_mappings: list<array{post_id:int,slug:?string,title:?string,media_id:int,canonical_url:?string,original_url:?string}>
     * }
     */
    private function verifyLocalizedMedia(Post $post): array
    {
        $items = $post->media_items;
        if (! is_array($items) || $items === []) {
            return ['missing_media_files' => [], 'missing_media_url_mappings' => []];
        }

        $missingFiles = [];
        $missingMappings = [];

        foreach ($items as $item) {
            if (! is_array($item)) {
                continue;
            }

            $mediaId = isset($item['id']) ? (int) $item['id'] : 0;
            if ($mediaId <= 0) {
                continue;
            }

            $media = MediaFile::query()->find($mediaId);
            if (! $media) {
                $missingFiles[] = [
                    'post_id' => (int) $post->id,
                    'slug' => $post->slug,
                    'title' => $post->title,
                    'media_id' => $mediaId,
                    'file_path' => is_string($item['file_path'] ?? null) ? $item['file_path'] : null,
                ];

                continue;
            }

            $canonicalUrl = is_string($item['canonical_url'] ?? null) ? $item['canonical_url'] : null;
            $originalUrl = is_string($item['original_url'] ?? null) ? $item['original_url'] : null;

            $hasMapping = false;
            if ($canonicalUrl !== null && $canonicalUrl !== '') {
                $hasMapping = ImportMapping::query()
                    ->where('source_type', 'wordpress-rest:media-url')
                    ->where('source_id', sha1($canonicalUrl))
                    ->where('entity_type', 'media_file')
                    ->where('entity_id', $mediaId)
                    ->exists();
            }

            if (! $hasMapping && $originalUrl !== null && $originalUrl !== '') {
                $hasMapping = ImportMapping::query()
                    ->where('source_type', 'wordpress-rest:media-url')
                    ->where('source_id', sha1(strtok($originalUrl, '?#') ?: $originalUrl))
                    ->where('entity_type', 'media_file')
                    ->where('entity_id', $mediaId)
                    ->exists();
            }

            if (! $hasMapping) {
                $missingMappings[] = [
                    'post_id' => (int) $post->id,
                    'slug' => $post->slug,
                    'title' => $post->title,
                    'media_id' => $mediaId,
                    'canonical_url' => $canonicalUrl,
                    'original_url' => $originalUrl,
                ];
            }
        }

        return [
            'missing_media_files' => $missingFiles,
            'missing_media_url_mappings' => $missingMappings,
        ];
    }

    /**
     * @return list<string>
     */
    private function extractUploadUrls(string $html): array
    {
        if ($html === '') {
            return [];
        }

        preg_match_all('#https?://[^\s"\'<>]+/wp-content/uploads/[^\s"\'<>]+#i', $html, $matches);

        $urls = collect($matches[0] ?? [])
            ->map(function (string $url): string {
                $url = html_entity_decode($url, ENT_QUOTES | ENT_HTML5, 'UTF-8');

                return strtok($url, '?#') ?: $url;
            })
            ->filter(fn (string $url): bool => filter_var($url, FILTER_VALIDATE_URL) !== false)
            ->unique()
            ->values()
            ->all();

        return $urls;
    }

    private function classify(string $url): string
    {
        if (in_array($url, $this->manualFollowupUrls, true)) {
            return 'manual_followup';
        }

        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        $path = (string) parse_url($url, PHP_URL_PATH);

        if ($host === '' || ! str_contains($path, '/wp-content/uploads/')) {
            return 'external_host';
        }

        if ($this->sourceHost !== '' && $host !== $this->sourceHost) {
            return 'external_host';
        }

        if ($this->sourceHost !== '' && $host === $this->sourceHost && ! str_contains($path, '/wp-content/uploads/')) {
            return 'external_host';
        }

        if (! $this->isLikelyImageUrl($url)) {
            return 'non_image_upload';
        }

        return 'in_scope_unresolved';
    }

    private function isLikelyImageUrl(string $url): bool
    {
        $path = (string) parse_url($url, PHP_URL_PATH);

        return (bool) preg_match('/\.(avif|bmp|gif|jpe?g|png|svg|webp|ico)(\?|#|$)/i', $path);
    }

    private function normalizeBaseUrl(string $baseUrl): string
    {
        $baseUrl = trim($baseUrl);
        if ($baseUrl === '') {
            return '';
        }
        if (! preg_match('#^https?://#i', $baseUrl)) {
            $baseUrl = 'https://'.$baseUrl;
        }

        return rtrim($baseUrl, '/');
    }
}
